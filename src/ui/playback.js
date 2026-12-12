// 事件流播放器与战斗日志（P2-02：复用控制栏 DOM 节点不丢失焦点；倍速/暂停绝不影响战斗结果）

function formatEventLog(ev) {
  switch (ev.type) {
    case "battle_start":
      return { cls: "log-system", text: `【开战】2v2 自动战斗开始（随机种子 #${ev.seed}）` };
    case "passive_apply":
      return {
        cls: "log-passive",
        text: `[开战被动] ${ev.unitName} 触发【${ev.skillName}】（源自${ev.sourceHeroName}）：${ev.detail}`
      };
    case "round_start":
      return { cls: "log-round", text: `—— 第 ${ev.round} 回合 ——` };
    case "stun_skip":
      return { cls: "log-control", text: `[R${ev.round}] ${ev.unitName} 处于眩晕状态，跳过本次行动` };
    case "skill_trigger":
      if (ev.skillType === "control") {
        const timingLabel = ev.timing === "before" ? "普攻前" : "普攻后";
        return {
          cls: "log-control",
          text: `[R${ev.round}] ${ev.actorName} ${timingLabel}触发控场技【${ev.skillName}】`
        };
      }
      if (ev.skillType === "attack") {
        return {
          cls: "log-attack",
          text: `[R${ev.round}] ${ev.actorName} 触发攻击技【${ev.skillName}】（替代普攻）`
        };
      }
      if (ev.skillType === "counter") {
        return {
          cls: "log-counter",
          text: `[R${ev.round}] ${ev.actorName} 受普攻触发卖血技【${ev.skillName}】`
        };
      }
      return null;
    case "status_apply":
      return {
        cls: "log-control",
        text: `[R${ev.round}] ${ev.targetName} ${ev.alreadyActive ? "已处于眩晕（不叠加）" : "陷入眩晕（跳过下次行动）"}`
      };
    case "damage": {
      const sourceText =
        ev.source === "attack"
          ? `发动攻击技【${ev.skillName}】`
          : ev.source === "counter"
            ? `发动卖血反击【${ev.skillName}】`
            : "发起普攻";
      const powerTag = ev.powerLabel ? `【${ev.powerLabel}结算】` : "";
      return {
        cls: ev.source === "attack" ? "log-attack" : ev.source === "counter" ? "log-counter" : "log-normal",
        text: `[R${ev.round}] ${ev.actorName}${powerTag}${sourceText}命中 ${ev.targetName}，原始伤害 ${ev.rawDamage}，统率减伤 ${ev.reduction}，实际伤害 ${ev.amount}（剩余兵力 ${ev.hp}/${ev.maxHp}）`
      };
    }
    case "heal":
      return {
        cls: "log-heal",
        text: `[R${ev.round}] ${ev.targetName} 触发【${ev.skillName}】回复 ${ev.amount} 点兵力（当前兵力 ${ev.hp}/${ev.maxHp}）`
      };
    case "unit_defeated":
      return {
        cls: "log-defeat",
        text: `[R${ev.round}] ★ ${ev.unitName} 被 ${ev.byName} 击败阵亡！`
      };
    case "battle_end": {
      const resultText =
        ev.winner === "player"
          ? "我方胜利"
          : ev.winner === "enemy"
            ? "敌方胜利"
            : `达到 ${ev.round} 回合上限，双方平局`;
      return {
        cls: "log-result",
        text: `【战报结算】共 ${ev.round} 回合 — ${resultText}`
      };
    }
    default:
      return null;
  }
}

export function createPlaybackController({ controlsEl, logEl, battlefieldView, onBackToFormation }) {
  let battleResult = null;
  let cursor = 0;
  let speed = 1;
  let status = "idle"; // idle | playing | paused | finished
  let timerId = null;

  // 仅初始化挂载一次控制栏 DOM，避免每个事件销毁重建丢失焦点或点击
  controlsEl.innerHTML = `
    <div class="battle-controls-bar">
      <div class="battle-status-group">
        <span class="battle-status-badge badge-neutral" id="battle-status-badge">待开始</span>
        <span class="battle-meta-text" id="battle-meta-text">种子 #- · 事件 0/0</span>
      </div>

      <div class="battle-buttons-group">
        <button type="button" class="btn-primary" id="btn-play" data-pb="play" hidden>开始</button>
        <button type="button" class="btn-secondary" id="btn-pause" data-pb="pause" hidden>暂停</button>
        <button type="button" class="btn-primary" id="btn-resume" data-pb="resume" hidden>继续</button>
        <div class="speed-group" role="group" aria-label="倍速切换">
          <button type="button" class="btn-speed is-active" data-pb="speed" data-speed="1">1×</button>
          <button type="button" class="btn-speed" data-pb="speed" data-speed="2">2×</button>
          <button type="button" class="btn-speed" data-pb="speed" data-speed="4">4×</button>
        </div>
        <button type="button" class="btn-secondary" id="btn-replay" data-pb="replay">重播</button>
        <button type="button" class="btn-secondary" id="btn-back-formation" data-pb="back">返回编队</button>
      </div>
    </div>
  `;

  const badgeEl = controlsEl.querySelector("#battle-status-badge");
  const metaEl = controlsEl.querySelector("#battle-meta-text");
  const btnPlay = controlsEl.querySelector("#btn-play");
  const btnPause = controlsEl.querySelector("#btn-pause");
  const btnResume = controlsEl.querySelector("#btn-resume");
  const speedBtns = [...controlsEl.querySelectorAll("[data-pb='speed']")];

  function clearTimer() {
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
  }

  function getStepDelay(ev) {
    let base = 360;
    if (ev.type === "round_start") base = 300;
    else if (ev.type === "round_end") base = 120;
    else if (ev.type === "attack_action") base = 260;
    else if (ev.type === "damage" || ev.type === "heal") base = 420;
    else if (ev.type === "skill_trigger") base = 320;
    else if (ev.type === "unit_defeated") base = 520;
    else if (ev.type === "battle_start" || ev.type === "passive_apply") base = 260;
    return Math.max(45, Math.round(base / speed));
  }

  function appendLog(ev) {
    const formatted = formatEventLog(ev);
    if (!formatted) return;
    const item = document.createElement("div");
    item.className = `log-entry ${formatted.cls}`;
    item.textContent = formatted.text;
    logEl.appendChild(item);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function syncControls() {
    const winnerLabel =
      status === "finished" && battleResult
        ? battleResult.winner === "player"
          ? "我方胜利"
          : battleResult.winner === "enemy"
            ? "敌方胜利"
            : "平局"
        : status === "playing"
          ? "自动战斗中"
          : status === "paused"
            ? "已暂停"
            : "待开始";

    const statusBadgeClass =
      status === "finished" && battleResult
        ? `badge-${battleResult.winner}`
        : "badge-neutral";

    badgeEl.textContent = winnerLabel;
    badgeEl.className = `battle-status-badge ${statusBadgeClass}`;
    metaEl.textContent = `种子 #${battleResult ? battleResult.seed : "-"} · 事件 ${cursor}/${battleResult ? battleResult.events.length : 0}`;

    btnPlay.hidden = status !== "idle";
    btnPause.hidden = status !== "playing";
    btnResume.hidden = status !== "paused";

    for (const btn of speedBtns) {
      btn.classList.toggle("is-active", Number(btn.dataset.speed) === speed);
    }
  }

  function stepNext() {
    if (!battleResult || status !== "playing") return;
    if (cursor >= battleResult.events.length) {
      status = "finished";
      syncControls();
      return;
    }

    const ev = battleResult.events[cursor];
    cursor += 1;
    battlefieldView.applyEvent(ev, speed);
    appendLog(ev);

    if (cursor >= battleResult.events.length) {
      status = "finished";
      syncControls();
      return;
    }

    syncControls();
    timerId = window.setTimeout(stepNext, getStepDelay(ev));
  }

  function loadBattle(result, autoStart = true) {
    clearTimer();
    battlefieldView.clearEffects?.();
    battlefieldView.setPaused?.(false);
    battleResult = result;
    cursor = 0;
    logEl.innerHTML = "";
    status = "idle";
    if (result?.events?.[0]?.type === "battle_start") {
      battlefieldView.applyEvent(result.events[0], speed);
      appendLog(result.events[0]);
      cursor = 1;
    }
    syncControls();
    if (autoStart) {
      play();
    }
  }

  function play() {
    if (!battleResult) return;
    if (status === "finished") {
      replay();
      return;
    }
    clearTimer();
    battlefieldView.setPaused?.(false);
    status = "playing";
    syncControls();
    timerId = window.setTimeout(stepNext, 120);
  }

  function pause() {
    if (status !== "playing") return;
    clearTimer();
    battlefieldView.setPaused?.(true);
    status = "paused";
    syncControls();
  }

  function resume() {
    if (status !== "paused") return;
    battlefieldView.setPaused?.(false);
    status = "playing";
    syncControls();
    timerId = window.setTimeout(stepNext, 80);
  }

  function replay() {
    if (!battleResult) return;
    loadBattle(battleResult, true);
  }

  function setSpeed(nextSpeed) {
    speed = nextSpeed;
    syncControls();
  }

  function stop() {
    clearTimer();
    battlefieldView.clearEffects?.();
    status = "idle";
    syncControls();
  }

  controlsEl.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-pb]");
    if (!btn || btn.hidden) return;
    const action = btn.dataset.pb;
    if (action === "play") play();
    else if (action === "pause") pause();
    else if (action === "resume") resume();
    else if (action === "replay") replay();
    else if (action === "speed") setSpeed(Number(btn.dataset.speed));
    else if (action === "back") {
      stop();
      onBackToFormation();
    }
  });

  syncControls();

  return {
    loadBattle,
    play,
    pause,
    resume,
    replay,
    setSpeed,
    stop,
    getState: () => ({ status, speed, cursor, battleResult })
  };
}

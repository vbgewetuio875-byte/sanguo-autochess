// 事件流播放器与战斗日志（倍速、暂停、继续、重播严禁改变战斗核心结果）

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
          ? `攻击技【${ev.skillName}】`
          : ev.source === "counter"
            ? `卖血反击【${ev.skillName}】`
            : "普攻";
      return {
        cls: ev.source === "attack" ? "log-attack" : ev.source === "counter" ? "log-counter" : "log-normal",
        text: `[R${ev.round}] ${ev.actorName} 使用${sourceText}对 ${ev.targetName} 造成 ${ev.amount} 点伤害（剩余生命 ${ev.hp}/${ev.maxHp}）`
      };
    }
    case "heal":
      return {
        cls: "log-heal",
        text: `[R${ev.round}] ${ev.targetName} 触发【${ev.skillName}】回复 ${ev.amount} 点生命（当前生命 ${ev.hp}/${ev.maxHp}）`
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
            : "达到回合上限，双方平局";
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

  function renderControls() {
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

    controlsEl.innerHTML = `
      <div class="battle-controls-bar">
        <div class="battle-status-group">
          <span class="battle-status-badge ${statusBadgeClass}" id="battle-status-badge">${winnerLabel}</span>
          <span class="battle-meta-text" id="battle-meta-text">
            种子 #${battleResult ? battleResult.seed : "-"} · 事件 ${cursor}/${battleResult ? battleResult.events.length : 0}
          </span>
        </div>

        <div class="battle-buttons-group">
          ${
            status === "playing"
              ? `<button type="button" class="btn-secondary" id="btn-pause" data-pb="pause">暂停</button>`
              : status === "paused"
                ? `<button type="button" class="btn-primary" id="btn-resume" data-pb="resume">继续</button>`
                : status === "idle"
                  ? `<button type="button" class="btn-primary" id="btn-play" data-pb="play">开始</button>`
                  : ""
          }
          <div class="speed-group" role="group" aria-label="倍速切换">
            ${[1, 2, 4]
              .map(
                (s) =>
                  `<button type="button" class="btn-speed ${speed === s ? "is-active" : ""}" data-pb="speed" data-speed="${s}">${s}×</button>`
              )
              .join("")}
          </div>
          <button type="button" class="btn-secondary" id="btn-replay" data-pb="replay">重播</button>
          <button type="button" class="btn-secondary" id="btn-back-formation" data-pb="back">返回编队</button>
        </div>
      </div>
    `;
  }

  function stepNext() {
    if (!battleResult || status !== "playing") return;
    if (cursor >= battleResult.events.length) {
      status = "finished";
      renderControls();
      return;
    }

    const ev = battleResult.events[cursor];
    cursor += 1;
    battlefieldView.applyEvent(ev, speed);
    appendLog(ev);

    if (cursor >= battleResult.events.length) {
      status = "finished";
      renderControls();
      return;
    }

    renderControls();
    timerId = window.setTimeout(stepNext, getStepDelay(ev));
  }

  function loadBattle(result, autoStart = true) {
    clearTimer();
    battleResult = result;
    cursor = 0;
    logEl.innerHTML = "";
    status = "idle";
    if (result?.events?.[0]?.type === "battle_start") {
      battlefieldView.applyEvent(result.events[0], speed);
      appendLog(result.events[0]);
      cursor = 1;
    }
    renderControls();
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
    status = "playing";
    renderControls();
    timerId = window.setTimeout(stepNext, 120);
  }

  function pause() {
    if (status !== "playing") return;
    clearTimer();
    status = "paused";
    renderControls();
  }

  function resume() {
    if (status !== "paused") return;
    status = "playing";
    renderControls();
    timerId = window.setTimeout(stepNext, 80);
  }

  function replay() {
    if (!battleResult) return;
    loadBattle(battleResult, true);
  }

  function setSpeed(nextSpeed) {
    speed = nextSpeed;
    renderControls();
  }

  function stop() {
    clearTimer();
    status = "idle";
  }

  controlsEl.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-pb]");
    if (!btn) return;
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

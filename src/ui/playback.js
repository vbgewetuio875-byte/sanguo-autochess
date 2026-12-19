// 事件流播放器、音效开关/音量浮层与战斗日志（复用控制栏 DOM；倍速/暂停/演出绝不影响战斗结果）

function formatEventLog(ev) {
  switch (ev.type) {
    case "battle_start": {
      const players = ev.units.filter(u => u.side === "player").length;
      const enemies = ev.units.filter(u => u.side === "enemy").length;
      const pRes = ev.reserves?.player?.length || 0;
      const eRes = ev.reserves?.enemy?.length || 0;
      return {
        cls: "log-system",
        text: `【开战】${players}v${enemies} 自动战斗开始（随机种子 #${ev.seed}，我方后备 ${pRes} 人 / 敌方后备 ${eRes} 人）`
      };
    }
    case "reserve_enter": {
      const sideLabel = ev.side === "player" ? "我方" : "敌方";
      return {
        cls: "log-reserve",
        text: `[R${ev.round}] 【后备补位】${ev.unit.name} 接替${sideLabel}第 ${ev.slotIndex + 1} 席上阵！（替代 ${ev.defeatedUnitName}）`
      };
    }
    case "passive_apply":
      return {
        cls: "log-passive",
        text: `[${ev.round > 0 ? `R${ev.round} 入场被动` : "开战被动"}] ${ev.unitName} 触发【${ev.skillName}】（源自${ev.sourceHeroName}）：${ev.detail}`
      };
    case "round_start":
      return { cls: "log-round", text: `—— 第 ${ev.round} 回合 ——` };
    case "self_cost":
      return {
        cls: "log-self-cost",
        text: `[R${ev.round}] ${ev.unitName} 发动【${ev.skillName}】${ev.triggerIndex > 1 ? `（第 ${ev.triggerIndex} 次连触）` : ""}自损 ${ev.amount} 兵力（剩余兵力 ${ev.hp}/${ev.maxHp}）`
      };
    case "skill_trigger":
      if (ev.skillType === "control") {
        const chainText = ev.isChain ? `（第 ${ev.triggerIndex} 次连续触发）` : "";
        return {
          cls: "log-control",
          text: `[R${ev.round}] ${ev.actorName} 攻击前触发控场技【${ev.skillName}】${chainText}`
        };
      }
      if (ev.skillType === "attack") {
        const extra = ev.bonusActive
          ? "（目标武力较低，触发强化！）"
          : ev.totalHits
            ? `（连续 ${ev.totalHits} 段）`
            : ev.isAoe
              ? "（敌方全体）"
              : "";
        return {
          cls: "log-attack",
          text: `[R${ev.round}] ${ev.actorName} 触发攻击技【${ev.skillName}】${extra}`
        };
      }
      if (ev.skillType === "counter") {
        const deathTag = ev.prevented ? "免伤反击" : ev.isDeathTrigger ? "阵亡必定触发" : "受伤触发";
        const noTargetTag = ev.noValidTarget ? "（无存活队友目标）" : "";
        return {
          cls: "log-counter",
          text: `[R${ev.round}] ${ev.actorName} ${deathTag}卖血技【${ev.skillName}】${noTargetTag}`
        };
      }
      return null;
    case "seal":
      return {cls:"log-control",text:`[R${ev.round}] ${ev.targetName} ${ev.skipped?"跳过行动":"受到国色影响"}，剩余 ${ev.remaining} 次`};
    case "fragrance":
      return {cls:"log-control",text:`[R${ev.round}] ${ev.targetName} ${ev.active?"下次受伤增加35%":"易伤消耗"}`};
    case "confusion":
      return { cls:"log-control", text:`[R${ev.round}] ${ev.targetName}${ev.active ? "陷入混乱" : "混乱结束"}` };
    case "status_apply": {
      const actual = typeof ev.applied === "number" ? ev.applied : ev.amount;
      const capText = ev.capped ? "，已达 300 封顶" : "";
      const label =
        ev.field === "nextDealBonus"
          ? `下一次输出增加（实际 +${actual}，当前 +${ev.value}${capText}）`
          : ev.field === "nextDealPenalty"
            ? `下一次输出降低（实际 -${actual}，当前 -${ev.value}${capText}）`
            : `下一次受击减免（实际 +${actual}，当前 ${ev.value}${capText}）`;
      return {
        cls: "log-control",
        text: `[R${ev.round}] ${ev.targetName} 因【${ev.skillName}】获得${label}`
      };
    }
    case "status_consume": {
      const parts = [];
      if (ev.consumed.nextDealBonus > 0) parts.push(`增伤+${ev.consumed.nextDealBonus}`);
      if (ev.consumed.nextDealPenalty > 0) parts.push(`降伤-${ev.consumed.nextDealPenalty}`);
      if (ev.consumed.nextTakenReduction > 0) parts.push(`受击减免${ev.consumed.nextTakenReduction}`);
      return {
        cls: "log-system",
        text: `[R${ev.round}] ${ev.unitName} 消耗一次性状态（${parts.join(" / ")}）`
      };
    }
    case "damage": {
      const sourceText =
        ev.source === "attack"
          ? `发动攻击技【${ev.skillName}】`
          : ev.source === "counter"
            ? `发动卖血反击【${ev.skillName}】`
            : ev.source === "control"
              ? `发动控场直伤【${ev.skillName}】`
              : ev.source === "gear"
                ? `触发装备【${ev.skillName}】`
                : "发起普攻";
      const hitText = ev.hitIndex ? `（第 ${ev.hitIndex}/${ev.totalHits} 段）` : "";
      const powerTag = ev.powerLabel ? `【${ev.powerLabel}结算】` : "";
      const modParts = [`原始 ${ev.rawDamage}`];
      if (ev.dealBonus > 0) modParts.push(`增伤 +${ev.dealBonus}`);
      if (ev.dealPenalty > 0) modParts.push(`降伤 -${ev.dealPenalty}`);
      modParts.push(`统率减伤 ${ev.reduction}`);
      if (ev.takenReduction > 0) modParts.push(`状态减免 ${ev.takenReduction}`);
      return {
        cls:
          ev.source === "attack"
            ? "log-attack"
            : ev.source === "counter"
              ? "log-counter"
              : ev.source === "control"
                ? "log-control"
                : "log-normal",
        text: `[R${ev.round}] ${ev.actorName}${powerTag}${sourceText}${hitText}命中 ${ev.targetName}（${modParts.join("，")}），实际伤害 ${ev.amount}（剩余兵力 ${ev.hp}/${ev.maxHp}）`
      };
    }
    case "gear_trigger":
      return {
        cls: ev.dodged ? "log-counter" : "log-control",
        text: `[R${ev.round}] ${ev.actorName} 触发装备【${ev.gearName}】：${ev.detail}${ev.targetName && ev.targetName !== ev.actorName ? "（" + ev.targetName + "）" : ""}`
      };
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

export function createPlaybackController({
  controlsEl,
  logEl,
  battlefieldView,
  presentation,
  sfx,
  onForfeit,
  onFinished,
  isPageHidden = () => Boolean(typeof document !== "undefined" && document.hidden),
  timers = null
}) {
  const scheduleTimer = timers?.setTimeout || ((fn, ms) => window.setTimeout(fn, ms));
  const cancelTimer = timers?.clearTimeout || ((id) => window.clearTimeout(id));
  const nowTimerMs = timers?.now || (() => Date.now());
  let battleResult = null;
  let cursor = 0;
  let speed = 1;
  let replaying = false;
  let status = "idle"; // idle | playing | paused | finished
  let timerId = null;
  let nextStepDueMs = null;
  let remainingDelayMs = null;
  // [P1-01 / R2] 统一追踪多来源暂停原因（"manual" | "inspect" | "hidden"），防止多暂停叠加误恢复
  const pauseReasons = new Set();
  if (isPageHidden()) {
    pauseReasons.add("hidden");
  }
  let wasPlayingBeforeTempPause = false;

  controlsEl.innerHTML = `
    <button class="arena-control" data-pb="settings" aria-label="战斗设置">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 2h4l.8 3 2 .9 2.8-1.3 2 3.5-2.3 2V14l2.3 2-2 3.5-2.8-1.3-2 .9L14 22h-4l-.8-3-2-.9-2.8 1.3-2-3.5 2.3-2v-4L2.4 8l2-3.5 2.8 1.3 2-.9Z"/><circle cx="12" cy="12" r="3.5"/></svg>
    </button>
    <button class="arena-control" data-pb="speed" aria-label="切换战斗倍速">x1</button>
    <dialog class="training court battle-settings" aria-label="战斗设置">
      <header><h2>战斗设置</h2><button data-pb="close" aria-label="继续战斗">×</button></header>
      <section class="settings-options">
        <label>音量 <strong id="audio-volume-pct"></strong>
          <input type="range" id="audio-volume-slider" min="0" max="100" step="1">
        </label>
        <button data-pb="exit">退出战斗</button>
      </section>
      <section class="confirm-exit" hidden>
        <p>确定退出战斗？本场将判为失败，无法获得奖励。</p>
        <button data-pb="close">继续战斗</button><button data-pb="confirm">确认退出</button>
      </section>
    </dialog>`;

  const settings = controlsEl.querySelector("dialog");
  const volumeSlider = controlsEl.querySelector("#audio-volume-slider");
  const volumePctEl = controlsEl.querySelector("#audio-volume-pct");
  const speedButton = controlsEl.querySelector('[data-pb="speed"]');

  function syncAudioUi() {
    const audio = sfx?.getState?.();
    const pct = audio?.muted ? 0 : Math.round((audio?.volume ?? 0.35) * 100);
    volumeSlider.value = String(pct);
    volumePctEl.textContent = pct + "%";
  }

  function closeSettings() {
    settings.close();
    resume("settings");
  }

  settings.oncancel = e => { e.preventDefault(); closeSettings(); };

  function clearTimer(preserveRemaining = false) {
    if (preserveRemaining && timerId !== null && nextStepDueMs !== null) {
      remainingDelayMs = Math.max(0, Math.round(nextStepDueMs - nowTimerMs()));
    } else if (!preserveRemaining) {
      remainingDelayMs = null;
    }
    if (timerId !== null) {
      cancelTimer(timerId);
      timerId = null;
    }
    nextStepDueMs = null;
  }

  function scheduleNextStep(delayMs) {
    const safeDelay = Math.max(0, Math.round(delayMs));
    nextStepDueMs = nowTimerMs() + safeDelay;
    timerId = scheduleTimer(() => {
      timerId = null;
      nextStepDueMs = null;
      remainingDelayMs = null;
      stepNext();
    }, safeDelay);
  }

  function getStepDelay(ev, eventIndex = null) {
    const customDelay = presentation?.getStepDelay?.(ev, speed, { eventIndex });
    if (typeof customDelay === "number" && Number.isFinite(customDelay)) {
      return customDelay;
    }
    let base = 360;
    if (ev.type === "round_start") base = 280;
    else if (ev.type === "round_end") base = 110;
    else if (ev.type === "attack_action") base = 280;
    else if (ev.type === "damage" || ev.type === "heal") base = 420;
    else if (ev.type === "skill_trigger") base = 440;
    else if (ev.type === "unit_defeated") base = 480;
    else if (ev.type === "reserve_enter") base = 560;
    else if (ev.type === "battle_start" || ev.type === "passive_apply") base = 300;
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
    speedButton.textContent = "x" + speed;
    syncAudioUi();
  }

  function stepNext() {
    if (!battleResult || status !== "playing") return;
    if (cursor >= battleResult.events.length) {
      status = "finished";
      syncControls();
      return;
    }

    const eventIndex = cursor;
    const ev = battleResult.events[cursor];
    cursor += 1;
    battlefieldView.applyEvent(ev, speed);
    presentation?.handleEvent?.(ev, speed, { eventIndex });
    appendLog(ev);
    if (ev.type === "battle_end") onFinished?.(battleResult);

    if (cursor >= battleResult.events.length) {
      status = "finished";
      syncControls();
      return;
    }

    syncControls();
    scheduleNextStep(getStepDelay(ev, eventIndex));
  }

  function loadBattle(result, autoStart = true, isReplay = false) {
    replaying = isReplay;
    if (settings.open) settings.close();
    if (result !== battleResult) speed = 1;
    clearTimer();
    // 新战斗清除旧战斗的手动暂停与已关闭浮层，但保留/重新检测当前页面后台状态
    const keepHidden = pauseReasons.has("hidden") || isPageHidden();
    pauseReasons.clear();
    if (keepHidden) {
      pauseReasons.add("hidden");
    }
    wasPlayingBeforeTempPause = false;
    battlefieldView.closeInspectModal?.(false);
    battlefieldView.clearEffects?.();
    battlefieldView.setPaused?.(keepHidden);
    presentation?.clear?.();
    presentation?.prepareBattle?.(result?.events || []);
    presentation?.setSpeed?.(speed);
    if (keepHidden) {
      presentation?.pause?.();
    } else {
      presentation?.resume?.();
    }
    battleResult = result;
    cursor = 0;
    logEl.innerHTML = "";
    status = "idle";
    if (result?.events?.[0]?.type === "battle_start") {
      battlefieldView.applyEvent(result.events[0], speed);
      if (!keepHidden) {
        presentation?.handleEvent?.(result.events[0], speed);
      }
      appendLog(result.events[0]);
      cursor = 1;
    }
    syncControls();
    if (autoStart) {
      play();
    }
  }

  function applyPausedState() {
    clearTimer(true);
    battlefieldView.setPaused?.(true);
    presentation?.pause?.();
    if (status === "playing") {
      status = "paused";
    }
    syncControls();
  }

  function startPlayingLoop(delayMs) {
    const resumeDelay =
      typeof remainingDelayMs === "number" && remainingDelayMs > 0 ? remainingDelayMs : delayMs;
    clearTimer(false);
    wasPlayingBeforeTempPause = false;
    battlefieldView.setPaused?.(false);
    presentation?.resume?.();
    status = "playing";
    syncControls();
    scheduleNextStep(resumeDelay);
  }

  function play() {
    if (!battleResult) return;
    if (status === "finished") {
      replay();
      return;
    }
    // 仅解除手动暂停；严禁无条件清除仍然有效的 hidden / inspect 暂停保护
    pauseReasons.delete("manual");
    if (isPageHidden()) {
      pauseReasons.add("hidden");
    }
    if (pauseReasons.size > 0) {
      wasPlayingBeforeTempPause = true;
      status = "paused";
      applyPausedState();
      return;
    }
    startPlayingLoop(120);
  }

  function pause(reason = "manual") {
    if (reason === "manual") {
      if (status !== "playing") return;
      pauseReasons.add("manual");
      wasPlayingBeforeTempPause = false;
      applyPausedState();
      return;
    }
    // 临时暂停（"inspect" | "hidden"）：已终局/待开始保持原状态不启动恢复意图，但仍暂停表现层
    if (status === "playing") {
      wasPlayingBeforeTempPause = true;
    }
    pauseReasons.add(reason);
    applyPausedState();
  }

  function resume(reason = "manual") {
    if (reason === "manual") {
      pauseReasons.delete("manual");
      if (status !== "paused") return;
      if (pauseReasons.size > 0) {
        // 手动解除但仍受 hidden/inspect 阻塞：记录待恢复意图，待全部原因解除后再恢复
        wasPlayingBeforeTempPause = true;
        return;
      }
      startPlayingLoop(80);
      return;
    }
    pauseReasons.delete(reason);
    // 仅当全部暂停原因均已清除、具备播放意图且当前为 paused（非 finished/idle）时恢复一次
    if (pauseReasons.size === 0 && wasPlayingBeforeTempPause && status === "paused") {
      startPlayingLoop(80);
    }
  }

  function pauseForInspect() {
    pause("inspect");
  }

  function resumeFromInspect() {
    resume("inspect");
  }

  function setHiddenPaused(isHidden) {
    if (isHidden) {
      pause("hidden");
    } else {
      resume("hidden");
    }
  }

  function replay() {
    if (!battleResult) return;
    sfx?.unlock?.();
    loadBattle(battleResult, true, true);
  }

  function setSpeed(nextSpeed) {
    speed = nextSpeed;
    presentation?.setSpeed?.(speed);
    syncControls();
  }

  function stop() {
    clearTimer();
    const keepHidden = pauseReasons.has("hidden") || isPageHidden();
    pauseReasons.clear();
    if (keepHidden) pauseReasons.add("hidden");
    wasPlayingBeforeTempPause = false;
    battlefieldView.closeInspectModal?.(false);
    battlefieldView.clearEffects?.();
    presentation?.clear?.();
    status = "idle";
    syncControls();
  }

  controlsEl.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-pb]");
    if (!btn || btn.hidden) return;
    sfx?.unlock?.();
    const action = btn.dataset.pb;
    if (action === "speed") setSpeed(speed === 4 ? 1 : speed * 2);
    if (action === "settings" && status === "playing") {
      pause("settings");
      settings.querySelector(".settings-options").hidden = false;
      settings.querySelector(".confirm-exit").hidden = true;
      settings.showModal();
    }
    if (!settings.open) return;
    if (action === "close") closeSettings();
    if (action === "exit") {
      settings.querySelector(".confirm-exit p").textContent = replaying
        ? "确定退出重播？已结算的战斗结果不变。"
        : "确定退出战斗？本场将判为失败，无法获得奖励。";
      settings.querySelector(".settings-options").hidden = true;
      settings.querySelector(".confirm-exit").hidden = false;
      settings.querySelector(".confirm-exit button").focus();
    }
    if (action === "confirm" && !settings.querySelector(".confirm-exit").hidden) {
      settings.close();
      stop();
      onForfeit?.(battleResult);
    }
  });

  volumeSlider?.addEventListener("input", () => {
    sfx?.unlock?.();
    const val = Number(volumeSlider.value) / 100;
    if (val > 0 && sfx?.getState?.().muted) {
      sfx.setMuted(false);
    }
    sfx?.setVolume?.(val);
    syncAudioUi();
  });

  syncControls();

  return {
    loadBattle,
    play,
    pause,
    resume,
    pauseForInspect,
    resumeFromInspect,
    setHiddenPaused,
    replay,
    setSpeed,
    stop,
    syncAudioUi,
    getState: () => ({ status, speed, cursor, battleResult, pauseReasons: [...pauseReasons] })
  };
}

// 2D 3v3 自动战斗舞台渲染：左上/右上角后备队列 + 左三右三固定席位 + 替补补位动效

import { SKILL_TYPE_META, SKILL_TYPE_ORDER } from "../core/heroes.js";
import { MAX_STARTERS, getEffectivePowerInfo } from "../core/rules.js";

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const ORDER_CIRCLES = ["①", "②", "③"];

export function createBattlefieldView(stageEl) {
  // seatKey ("player-0".."enemy-2") -> 当前占据该席位的单位对象（含已阵亡且未补位者）
  let seatUnits = new Map();
  // unitId -> 当前单位对象（供事件精准定位）
  let unitById = new Map();
  let reservesState = { player: [], enemy: [] };
  const activeTimers = new Set();

  function clearEffects() {
    for (const id of activeTimers) {
      window.clearTimeout(id);
    }
    activeTimers.clear();
    stageEl.querySelectorAll(".float-pop").forEach((n) => n.remove());
    stageEl
      .querySelectorAll(".anim-lunge-right, .anim-lunge-left, .anim-hit, .anim-enter, .is-triggered")
      .forEach((n) => {
        n.classList.remove("anim-lunge-right", "anim-lunge-left", "anim-hit", "anim-enter", "is-triggered");
      });
  }

  function scheduleEffect(fn, delayMs) {
    const id = window.setTimeout(() => {
      activeTimers.delete(id);
      fn();
    }, delayMs);
    activeTimers.add(id);
    return id;
  }

  function setPaused(paused) {
    stageEl.classList.toggle("is-paused", Boolean(paused));
    if (paused) {
      clearEffects();
    }
  }

  function cloneUnitState(u) {
    return {
      ...u,
      baseStats: { ...u.baseStats },
      deputyNames: [...u.deputyNames],
      skills: { ...u.skills },
      nextDealBonus: u.nextDealBonus || 0,
      nextDealPenalty: u.nextDealPenalty || 0,
      nextTakenReduction: u.nextTakenReduction || 0
    };
  }

  function initBattleState(units, reserves = { player: [], enemy: [] }) {
    clearEffects();
    stageEl.classList.remove("is-paused");
    seatUnits = new Map();
    unitById = new Map();
    reservesState = {
      player: Array.isArray(reserves?.player) ? reserves.player.map((r) => ({ ...r })) : [],
      enemy: Array.isArray(reserves?.enemy) ? reserves.enemy.map((r) => ({ ...r })) : []
    };

    for (const u of units) {
      const cloned = cloneUnitState(u);
      seatUnits.set(`${cloned.side}-${cloned.slotIndex}`, cloned);
      unitById.set(cloned.id, cloned);
    }
    renderStage();
  }

  function formatUnitMetrics(unit) {
    const info = getEffectivePowerInfo(unit);
    const mMark = info.powerType === "might" || info.powerType === "hybrid" ? "★" : "";
    const iMark = info.powerType === "intellect" || info.powerType === "hybrid" ? "★" : "";
    return `武${unit.might}${mMark} 智${unit.intellect}${iMark} 统${unit.command}`;
  }

  function renderStatusChips(unit) {
    const chips = [];
    if (unit.nextDealBonus > 0) {
      chips.push(`<span class="status-chip status-chip-bonus">↑增伤+${unit.nextDealBonus}</span>`);
    }
    if (unit.nextDealPenalty > 0) {
      chips.push(`<span class="status-chip status-chip-penalty">↓输出-${unit.nextDealPenalty}</span>`);
    }
    if (unit.nextTakenReduction > 0) {
      chips.push(`<span class="status-chip status-chip-shield">🛡减免${unit.nextTakenReduction}</span>`);
    }
    return chips.join("");
  }

  function renderReserveItems(side) {
    const list = reservesState[side] || [];
    if (list.length === 0) {
      return `<span class="reserve-empty-tag">无后备</span>`;
    }
    return list
      .map((item, idx) => {
        const orderIcon = ORDER_CIRCLES[idx] || `${idx + 1}.`;
        const deps = item.deputyNames?.length ? `副:${item.deputyNames.join("/")}` : "无副将";
        return `
          <button
            type="button"
            class="reserve-pill side-${side}"
            aria-expanded="false"
            title="${escapeHtml(item.name)}（${escapeHtml(deps)}）"
          >
            <span class="reserve-pill-chip">
              <span class="reserve-order">${orderIcon}</span>
              <span class="reserve-mini-emblem" style="background:${item.color}">${escapeHtml(item.emblem)}</span>
              <span class="reserve-pill-text">
                <strong>${escapeHtml(item.name)}</strong>
                <span class="reserve-deputies-text">${escapeHtml(deps)}</span>
              </span>
            </span>
          </button>
        `;
      })
      .join("");
  }

  function renderUnitCard(unit) {
    const hpPercent =
      unit.maxHp > 0 ? Math.max(0, Math.min(100, (unit.hp / unit.maxHp) * 100)) : 0;
    const skillBadges = SKILL_TYPE_ORDER.map((type) => {
      const s = unit.skills[type];
      const meta = SKILL_TYPE_META[type];
      return `
        <span
          class="unit-skill-chip type-${type} ${s ? "has-skill" : "no-skill"}"
          data-skill-type="${type}"
          title="${s ? `${meta.name}：${escapeHtml(s.name)}（${escapeHtml(s.heroName)}）` : `无${meta.name}`}"
        >
          ${meta.short}${s ? `·${escapeHtml(s.name)}` : ""}
        </span>
      `;
    }).join("");

    return `
      <div
        class="battle-unit side-${unit.side} ${unit.alive ? "" : "is-dead"}"
        data-unit-id="${unit.id}"
      >
        <div class="float-layer" data-float-layer="${unit.id}"></div>
        <div class="unit-card-top">
          <div class="unit-avatar" style="background:${unit.color}">
            <span class="unit-emblem">${escapeHtml(unit.emblem)}</span>
            <span class="unit-faction">${escapeHtml(unit.faction)}</span>
          </div>
          <div class="unit-identity">
            <div class="unit-name-row">
              <strong>${escapeHtml(unit.name)}</strong>
              <span class="seat-tag">${unit.side === "player" ? "我" : "敌"}${unit.slotIndex + 1}</span>
              ${unit.origin === "reserve" ? `<span class="sub-tag">替补</span>` : ""}
            </div>
            <div class="unit-deputies" title="副将：${unit.deputyNames.length > 0 ? escapeHtml(unit.deputyNames.join(" / ")) : "无"}">
              副：${unit.deputyNames.length > 0 ? escapeHtml(unit.deputyNames.join("/")) : "无"}
            </div>
            <div class="unit-metrics" data-metrics="${unit.id}">
              ${formatUnitMetrics(unit)}
            </div>
          </div>
        </div>

        <div class="unit-status-row" data-status-row="${unit.id}">${renderStatusChips(unit)}</div>

        <div class="hp-bar-wrap">
          <div class="hp-bar-track">
            <div class="hp-bar-fill" data-hp-fill="${unit.id}" style="width:${hpPercent}%"></div>
          </div>
          <span class="hp-text" data-hp-text="${unit.id}">${unit.hp}/${unit.maxHp}</span>
        </div>

        <div class="unit-skills-row">${skillBadges}</div>
        <div class="defeated-stamp">阵亡</div>
      </div>
    `;
  }

  function renderEmptySeat(side, slotIndex) {
    return `
      <div class="empty-seat-card side-${side}">
        <span>${side === "player" ? "我方" : "敌方"}第 ${slotIndex + 1} 席 · 空席</span>
      </div>
    `;
  }

  function renderSeatColumn(side) {
    return Array.from({ length: MAX_STARTERS }, (_, slotIndex) => {
      const seatKey = `${side}-${slotIndex}`;
      const unit = seatUnits.get(seatKey);
      return `
        <div class="arena-seat-slot" data-seat="${seatKey}">
          ${unit ? renderUnitCard(unit) : renderEmptySeat(side, slotIndex)}
        </div>
      `;
    }).join("");
  }

  function renderStage() {
    stageEl.innerHTML = `
      <div class="battle-stage-inner">
        <div class="battle-reserves-header">
          <div class="reserve-corner reserve-corner-player" aria-label="我方后备武将">
            <span class="reserve-corner-title">我方后备</span>
            <div class="reserve-queue-list" id="reserve-list-player">${renderReserveItems("player")}</div>
          </div>
          <div class="reserve-corner reserve-corner-enemy" aria-label="敌方后备武将">
            <span class="reserve-corner-title">敌方后备</span>
            <div class="reserve-queue-list" id="reserve-list-enemy">${renderReserveItems("enemy")}</div>
          </div>
        </div>

        <div class="battle-arena">
          <div class="arena-side arena-player">
            <div class="arena-column">${renderSeatColumn("player")}</div>
          </div>
          <div class="arena-center">
            <div class="round-banner" id="arena-round-banner">准备开战</div>
            <div class="versus-emblem">VS</div>
            <div class="arena-action-caption" id="arena-action-caption">按确定性事件流播放</div>
          </div>
          <div class="arena-side arena-enemy">
            <div class="arena-column">${renderSeatColumn("enemy")}</div>
          </div>
        </div>
      </div>
    `;
  }

  function updateReservesDom(side) {
    const el = stageEl.querySelector(`#reserve-list-${side}`);
    if (el) {
      el.innerHTML = renderReserveItems(side);
    }
  }

  function getUnitEl(unitId) {
    return stageEl.querySelector(`[data-unit-id="${unitId}"]`);
  }

  function updateUnitDom(unitId) {
    const u = unitById.get(unitId);
    const el = getUnitEl(unitId);
    if (!u || !el) return;

    const fill = el.querySelector(`[data-hp-fill="${unitId}"]`);
    const hpText = el.querySelector(`[data-hp-text="${unitId}"]`);
    const metrics = el.querySelector(`[data-metrics="${unitId}"]`);
    const statusRow = el.querySelector(`[data-status-row="${unitId}"]`);

    const pct = u.maxHp > 0 ? Math.max(0, Math.min(100, (u.hp / u.maxHp) * 100)) : 0;
    if (fill) fill.style.width = `${pct}%`;
    if (hpText) hpText.textContent = `${u.hp}/${u.maxHp}`;
    if (metrics) metrics.textContent = formatUnitMetrics(u);
    if (statusRow) statusRow.innerHTML = renderStatusChips(u);
    el.classList.toggle("is-dead", !u.alive);
  }

  function pulseClass(el, className, durationMs = 420) {
    if (!el) return;
    el.classList.remove(className);
    void el.offsetWidth;
    el.classList.add(className);
    scheduleEffect(() => el.classList.remove(className), durationMs);
  }

  function spawnFloat(unitId, text, variant) {
    const layer = stageEl.querySelector(`[data-float-layer="${unitId}"]`);
    if (!layer) return;
    const node = document.createElement("div");
    node.className = `float-pop float-${variant}`;
    node.textContent = text;
    layer.appendChild(node);
    scheduleEffect(() => node.remove(), 900);
  }

  function setCaption(roundText, actionText) {
    const rEl = stageEl.querySelector("#arena-round-banner");
    const cEl = stageEl.querySelector("#arena-action-caption");
    if (rEl && roundText !== undefined) rEl.textContent = roundText;
    if (cEl && actionText !== undefined) cEl.textContent = actionText;
  }

  function applyEvent(ev, speedMultiplier = 1) {
    const animScale = Math.max(180, Math.round(460 / speedMultiplier));

    switch (ev.type) {
      case "battle_start":
        initBattleState(ev.units, ev.reserves);
        setCaption("开战初始化", `随机种子 #${ev.seed}`);
        break;

      case "reserve_enter": {
        const seatKey = `${ev.side}-${ev.slotIndex}`;
        const entering = cloneUnitState(ev.unit);
        seatUnits.set(seatKey, entering);
        unitById.set(entering.id, entering);
        reservesState[ev.side] = Array.isArray(ev.remainingReserves)
          ? ev.remainingReserves.map((r) => ({ ...r }))
          : [];
        updateReservesDom(ev.side);

        const seatSlotEl = stageEl.querySelector(`[data-seat="${seatKey}"]`);
        if (seatSlotEl) {
          seatSlotEl.innerHTML = renderUnitCard(entering);
          const newEl = getUnitEl(entering.id);
          pulseClass(newEl, "anim-enter", animScale + 160);
          spawnFloat(entering.id, "替补上阵!", "enter");
        }
        setCaption(
          `第 ${ev.round} 回合`,
          `${entering.name} 接替第 ${ev.slotIndex + 1} 席上阵！`
        );
        break;
      }

      case "passive_apply": {
        const u = unitById.get(ev.unitId);
        if (u) {
          u.hp = ev.hp;
          u.maxHp = ev.maxHp;
          u.might = ev.might;
          u.intellect = ev.intellect;
          u.command = ev.command;
          updateUnitDom(ev.unitId);
          spawnFloat(ev.unitId, `被动·${ev.skillName}`, "passive");
        }
        setCaption(
          ev.round > 0 ? `第 ${ev.round} 回合` : "开战被动",
          `${ev.unitName} 激活【${ev.skillName}】`
        );
        break;
      }

      case "round_start":
        setCaption(`第 ${ev.round} 回合`, "按统率顺序行动");
        break;

      case "skill_trigger": {
        const el = getUnitEl(ev.actorId);
        const chip = el?.querySelector(`[data-skill-type="${ev.skillType}"]`);
        if (chip) pulseClass(chip, "is-triggered", animScale + 180);
        const suffix = ev.isDeathTrigger
          ? "·阵亡必发"
          : ev.isChain
            ? `×${ev.triggerIndex}`
            : ev.bonusActive
              ? "·破武"
              : "";
        spawnFloat(ev.actorId, `【${ev.skillName}${suffix}】`, ev.skillType);
        setCaption(`第 ${ev.round} 回合`, `${ev.actorName} 触发【${ev.skillName}${suffix}】`);
        break;
      }

      case "self_cost": {
        const u = unitById.get(ev.unitId);
        if (u) {
          u.hp = ev.hp;
          u.maxHp = ev.maxHp;
          updateUnitDom(ev.unitId);
          spawnFloat(ev.unitId, `自损-${ev.amount}`, "self-cost");
        }
        break;
      }

      case "status_apply": {
        const t = unitById.get(ev.targetId);
        if (t && ev.statuses) {
          t.nextDealBonus = ev.statuses.nextDealBonus;
          t.nextDealPenalty = ev.statuses.nextDealPenalty;
          t.nextTakenReduction = ev.statuses.nextTakenReduction;
          updateUnitDom(ev.targetId);
          const actual = typeof ev.applied === "number" ? ev.applied : ev.amount;
          const capMark = ev.capped ? "·封顶" : "";
          if (ev.field === "nextDealBonus") {
            spawnFloat(ev.targetId, actual > 0 ? `↑增伤+${actual}${capMark}` : "↑增伤已封顶", "buff");
          } else if (ev.field === "nextDealPenalty") {
            spawnFloat(ev.targetId, actual > 0 ? `↓输出-${actual}${capMark}` : "↓降伤已封顶", "debuff");
          } else if (ev.field === "nextTakenReduction") {
            spawnFloat(ev.targetId, actual > 0 ? `🛡减免+${actual}${capMark}` : "🛡减免已封顶", "shield");
          }
        }
        break;
      }

      case "status_consume": {
        const u = unitById.get(ev.unitId);
        if (u && ev.statuses) {
          u.nextDealBonus = ev.statuses.nextDealBonus;
          u.nextDealPenalty = ev.statuses.nextDealPenalty;
          u.nextTakenReduction = ev.statuses.nextTakenReduction;
          updateUnitDom(ev.unitId);
        }
        break;
      }

      case "attack_action": {
        const actor = unitById.get(ev.actorId);
        const actorEl = getUnitEl(ev.actorId);
        if (actor && actorEl) {
          const lungeClass = actor.side === "player" ? "anim-lunge-right" : "anim-lunge-left";
          pulseClass(actorEl, lungeClass, animScale);
        }
        setCaption(
          `第 ${ev.round} 回合`,
          `${ev.actorName} → ${ev.targetName}（${ev.actionName}）`
        );
        break;
      }

      case "damage": {
        const target = unitById.get(ev.targetId);
        if (target) {
          target.hp = ev.hp;
          target.maxHp = ev.maxHp;
          updateUnitDom(ev.targetId);
          pulseClass(getUnitEl(ev.targetId), "anim-hit", animScale);
          const hitPrefix = ev.hitIndex ? `第${ev.hitIndex}段 ` : "";
          const tag =
            ev.source === "attack"
              ? "技能"
              : ev.source === "counter"
                ? "反击"
                : ev.source === "control"
                  ? "直伤"
                  : "";
          spawnFloat(
            ev.targetId,
            `${hitPrefix}${tag}-${ev.amount}`,
            ev.source === "attack" ? "attack-dmg" : "damage"
          );
        }
        break;
      }

      case "heal": {
        const target = unitById.get(ev.targetId);
        if (target) {
          target.hp = ev.hp;
          target.maxHp = ev.maxHp;
          updateUnitDom(ev.targetId);
          spawnFloat(ev.targetId, `+${ev.amount}`, "heal");
        }
        break;
      }

      case "unit_defeated": {
        const u = unitById.get(ev.unitId);
        if (u) {
          u.alive = false;
          u.hp = 0;
          u.nextDealBonus = 0;
          u.nextDealPenalty = 0;
          u.nextTakenReduction = 0;
          updateUnitDom(ev.unitId);
          spawnFloat(ev.unitId, "阵亡", "defeated");
        }
        setCaption(`第 ${ev.round} 回合`, `${ev.unitName} 阵亡！`);
        break;
      }

      case "battle_end": {
        const label =
          ev.winner === "player"
            ? "我方胜利！"
            : ev.winner === "enemy"
              ? "敌方胜利"
              : `${ev.round} 回合平局`;
        setCaption("战斗结束", label);
        break;
      }

      default:
        break;
    }
  }

  // 横屏紧凑模式下点击武将卡或后备胶囊可展开/收起副将详情
  stageEl.addEventListener("click", (event) => {
    const toggleTarget = event.target.closest(".battle-unit, .reserve-pill");
    if (toggleTarget) {
      const expanded = toggleTarget.classList.toggle("is-expanded");
      if (toggleTarget.hasAttribute("aria-expanded")) {
        toggleTarget.setAttribute("aria-expanded", String(expanded));
      }
    }
  });

  return { initUnits: initBattleState, applyEvent, clearEffects, setPaused };
}

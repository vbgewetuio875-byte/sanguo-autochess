// 2D 3v3 自动战斗舞台（MVP-1.5：华丽国别边框、框内仅Q版破框立绘+左上角国籍、框外姓名/兵力/状态/阵亡、详情浮层、动态坐标供 VFX 使用）

import { HERO_MAP, SKILL_TYPE_META, SKILL_TYPE_ORDER } from "../core/heroes.js";
import { MAX_STARTERS, getEffectivePowerInfo } from "../core/rules.js";
import {
  bindPortraitFallbacks,
  getFactionTheme,
  renderFactionFrameSvg,
  renderPortraitMarkup
} from "./portraits.js";
import { getSkillVfxPreset } from "./vfx-presets.js";

function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const ORDER_CIRCLES = ["①", "②", "③"];

export function createBattlefieldView(stageEl, options = {}) {
  const { onInspectOpen, onInspectClose, basePath = "./" } = options;

  // seatKey ("player-0".."enemy-2") -> 当前占据该席位的单位对象（含已阵亡且未补位者）
  let seatUnits = new Map();
  // unitId -> 当前单位对象（供事件精准定位）
  let unitById = new Map();
  let reservesState = { player: [], enemy: [] };
  let inspectingUnitId = null;
  let floatSeqByUnit = new Map();
  const activeTimers = new Set();

  bindPortraitFallbacks(stageEl);

  function clearEffects() {
    for (const id of activeTimers) {
      window.clearTimeout(id);
    }
    activeTimers.clear();
    floatSeqByUnit.clear();
    stageEl.querySelectorAll(".float-pop").forEach((n) => n.remove());
    stageEl
      .querySelectorAll(
        ".anim-lunge-right, .anim-lunge-left, .anim-hit, .anim-enter, .anim-cast-glow, [class*='anim-pose-']"
      )
      .forEach((n) => {
        n.classList.remove(
          "anim-lunge-right",
          "anim-lunge-left",
          "anim-hit",
          "anim-enter",
          "anim-cast-glow"
        );
        for (const cls of [...n.classList]) {
          if (cls.startsWith("anim-pose-")) n.classList.remove(cls);
        }
      });
    const banner = stageEl.querySelector("#stage-skill-banner");
    if (banner) {
      banner.classList.remove("is-visible");
      banner.textContent = "";
    }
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

  function closeInspectModal(notify = true) {
    if (!inspectingUnitId) return;
    inspectingUnitId = null;
    const modal = stageEl.querySelector("#unit-detail-modal");
    if (modal) {
      modal.hidden = true;
      modal.innerHTML = "";
    }
    if (notify) {
      onInspectClose?.();
    }
  }

  function initBattleState(units, reserves = { player: [], enemy: [] }) {
    closeInspectModal(false);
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

  function renderStatusChips(unit) {
    const chips = [];
    if (unit.nextDealBonus > 0) {
      chips.push(`<span class="status-chip status-chip-bonus">↑+${unit.nextDealBonus}</span>`);
    }
    if (unit.nextDealPenalty > 0) {
      chips.push(`<span class="status-chip status-chip-penalty">↓-${unit.nextDealPenalty}</span>`);
    }
    if (unit.nextTakenReduction > 0) {
      chips.push(`<span class="status-chip status-chip-shield">🛡${unit.nextTakenReduction}</span>`);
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
        const portraitThumb = renderPortraitMarkup({
          heroId: item.heroId,
          name: item.name,
          emblem: item.emblem,
          color: item.color,
          className: "reserve-portrait-thumb",
          basePath,
          slotToken: item.id
        });
        return `
          <button
            type="button"
            class="reserve-pill side-${side}"
            aria-expanded="false"
            title="${escapeHtml(item.name)}（${escapeHtml(deps)}）"
          >
            <span class="reserve-pill-chip">
              <span class="reserve-order">${orderIcon}</span>
              ${portraitThumb}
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

  /**
   * 严格落实“战斗中武将框内只显示立绘（允许轻微破框）+ 足够华丽的国别边框 + 左上角标注国籍”：
   * - 框外上方：席位、姓名、替补/阵亡标识、一次性状态微徽章
   * - 中部画框（.hero-portrait-frame）：严格仅包含底纹、Q版立绘、华丽国别 SVG 边框与左上角国籍徽章
   * - 框外下方：兵力条与兵力数字
   */
  function renderUnitCard(unit) {
    const theme = getFactionTheme(unit.faction);
    const hpPercent =
      unit.maxHp > 0 ? Math.max(0, Math.min(100, (unit.hp / unit.maxHp) * 100)) : 0;
    const isEnemy = unit.side === "enemy";
    const portraitHtml = renderPortraitMarkup({
      heroId: unit.heroId,
      name: unit.name,
      emblem: unit.emblem,
      color: unit.color,
      className: "battle-portrait-popout",
      mirror: isEnemy,
      basePath,
      slotToken: unit.id
    });

    return `
      <div
        class="battle-unit battle-seat-unit side-${unit.side} faction-${theme.key} ${unit.alive ? "" : "is-dead"}"
        data-unit-id="${unit.id}"
      >
        <div class="float-layer" data-float-layer="${unit.id}"></div>

        <div class="unit-outside-top">
          <span class="unit-outside-name-group">
            <span class="seat-tag">${isEnemy ? "敌" : "我"}${unit.slotIndex + 1}</span>
            <strong class="unit-outside-name">${escapeHtml(unit.name)}</strong>
            ${unit.origin === "reserve" ? `<span class="sub-tag">替</span>` : ""}
            <span class="defeat-outside-badge" data-defeat-badge="${unit.id}" ${unit.alive ? "hidden" : ""}>阵亡</span>
          </span>
          <span class="unit-status-row" data-status-row="${unit.id}">${renderStatusChips(unit)}</span>
        </div>

        <button
          type="button"
          class="hero-portrait-frame faction-${theme.key}"
          data-inspect-unit="${unit.id}"
          aria-label="查看${escapeHtml(unit.name)}战斗详情"
          title="点击查看${escapeHtml(unit.name)}四维与副将技能"
        >
          <span class="portrait-backdrop faction-${theme.key}" aria-hidden="true"></span>
          ${portraitHtml}
          ${renderFactionFrameSvg(unit.faction)}
          <span class="faction-corner-badge faction-${theme.key}" aria-label="国籍：${escapeHtml(theme.label)}">${escapeHtml(theme.label)}</span>
        </button>

        <div class="unit-outside-bottom">
          <div class="hp-bar-track">
            <div class="hp-bar-fill" data-hp-fill="${unit.id}" style="width:${hpPercent}%"></div>
          </div>
          <span class="hp-text" data-hp-text="${unit.id}">${unit.hp}/${unit.maxHp}</span>
        </div>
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
    // 保留已有 Canvas 节点（若 VFX 引擎已挂载）避免反复销毁上下文
    const existingCanvas = stageEl.querySelector(".vfx-canvas-overlay");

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
            <div class="stage-skill-banner" id="stage-skill-banner" aria-live="polite"></div>
            <div class="arena-action-caption" id="arena-action-caption">按确定性事件流播放</div>
          </div>
          <div class="arena-side arena-enemy">
            <div class="arena-column">${renderSeatColumn("enemy")}</div>
          </div>
        </div>
      </div>
      <div class="unit-detail-modal" id="unit-detail-modal" role="dialog" aria-modal="true" aria-label="武将战斗详情" hidden></div>
    `;

    if (existingCanvas) {
      stageEl.appendChild(existingCanvas);
    }
  }

  function openInspectModal(unitId) {
    const unit = unitById.get(unitId);
    const modal = stageEl.querySelector("#unit-detail-modal");
    if (!unit || !modal) return;

    const alreadyOpen = Boolean(inspectingUnitId);
    inspectingUnitId = unitId;
    if (!alreadyOpen) {
      onInspectOpen?.();
    }

    const theme = getFactionTheme(unit.faction);
    const powerInfo = getEffectivePowerInfo(unit);
    const heroLookup = Object.values(HERO_MAP);
    const deputyChips =
      unit.deputyNames.length > 0
        ? unit.deputyNames
            .map((dName) => {
              const found = heroLookup.find((h) => h.name === dName);
              const thumb = found
                ? renderPortraitMarkup({
                    heroId: found.id,
                    name: found.name,
                    emblem: found.emblem,
                    color: found.color,
                    className: "modal-deputy-thumb",
                    basePath,
                    slotToken: `modal-dep-${found.id}`
                  })
                : "";
              return `
                <div class="modal-deputy-item">
                  ${thumb}
                  <div>
                    <strong>${escapeHtml(dName)}</strong>
                    <span>${found ? `${escapeHtml(found.skill.name)}（${escapeHtml(SKILL_TYPE_META[found.skill.type].name)}）` : ""}</span>
                  </div>
                </div>
              `;
            })
            .join("")
        : `<p class="modal-empty-text">未携带副将</p>`;

    const skillRows = SKILL_TYPE_ORDER.map((type) => {
      const meta = SKILL_TYPE_META[type];
      const slot = unit.skills[type];
      const skillDesc = slot
        ? heroLookup.find((h) => h.name === slot.heroName)?.skill?.description || ""
        : "未配置";
      return `
        <div class="modal-skill-row type-${type}">
          <div class="modal-skill-head">
            <span class="skill-pill type-${type}">${meta.name}</span>
            <strong>${slot ? `${escapeHtml(slot.name)}（源自 ${escapeHtml(slot.heroName)}）` : "空槽"}</strong>
          </div>
          <p>${escapeHtml(skillDesc)}</p>
        </div>
      `;
    }).join("");

    const portraitHtml = renderPortraitMarkup({
      heroId: unit.heroId,
      name: unit.name,
      emblem: unit.emblem,
      color: unit.color,
      className: "modal-portrait-box",
      basePath,
      slotToken: `modal-${unit.id}`
    });

    modal.innerHTML = `
      <div class="modal-backdrop" data-close-modal="1"></div>
      <div class="modal-card faction-${theme.key}">
        <div class="modal-header">
          <div class="modal-title-group">
            <span class="faction-tag faction-${unit.faction}">${escapeHtml(unit.faction)}</span>
            <h3>${escapeHtml(unit.name)}</h3>
            <span class="seat-tag">${unit.side === "player" ? "我方" : "敌方"}第 ${unit.slotIndex + 1} 席</span>
            ${unit.alive ? "" : `<span class="defeat-outside-badge">阵亡</span>`}
          </div>
          <button type="button" class="btn-secondary modal-close-x" data-close-modal="1" aria-label="关闭详情">×</button>
        </div>

        <div class="modal-body">
          <div class="modal-hero-overview">
            <div class="modal-portrait-stage faction-${theme.key}">
              ${portraitHtml}
              ${renderFactionFrameSvg(unit.faction)}
            </div>
            <div class="modal-stats-summary">
              <div class="modal-hp-line">当前兵力：<strong>${unit.hp} / ${unit.maxHp}</strong></div>
              <div class="stat-pills">
                <div class="${powerInfo.powerType === "might" || powerInfo.powerType === "hybrid" ? "is-primary-power" : ""}">
                  <span>武力</span><strong>${unit.might}</strong>
                </div>
                <div class="${powerInfo.powerType === "intellect" || powerInfo.powerType === "hybrid" ? "is-primary-power" : ""}">
                  <span>智力</span><strong>${unit.intellect}</strong>
                </div>
                <div><span>统率</span><strong>${unit.command}</strong></div>
                <div><span>兵力上限</span><strong>${unit.maxHp}</strong></div>
              </div>
              <div class="modal-status-line">
                当前状态：${renderStatusChips(unit) || `<span class="muted-inline">无一次性状态</span>`}
              </div>
            </div>
          </div>

          <div class="modal-section">
            <h4>携带副将</h4>
            <div class="modal-deputy-list">${deputyChips}</div>
          </div>

          <div class="modal-section">
            <h4>生效技能（四类互斥）</h4>
            <div class="modal-skill-list">${skillRows}</div>
          </div>
        </div>

        <div class="modal-footer">
          <button type="button" class="btn-primary modal-close-btn" data-close-modal="1">关闭详情</button>
        </div>
      </div>
    `;
    modal.hidden = false;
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

  function getUnitCenter(unitId) {
    const unitEl = getUnitEl(unitId);
    const frameEl = unitEl?.querySelector(".hero-portrait-frame") || unitEl;
    if (!frameEl || typeof frameEl.getBoundingClientRect !== "function") return null;
    const stageRect = stageEl.getBoundingClientRect();
    const rect = frameEl.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return null;
    return {
      x: rect.left - stageRect.left + rect.width / 2,
      y: rect.top - stageRect.top + rect.height / 2
    };
  }

  function getLivingSideCenters(side, excludeUnitId = null) {
    const pts = [];
    for (const u of seatUnits.values()) {
      if (u.side !== side || !u.alive || u.id === excludeUnitId) continue;
      const pt = getUnitCenter(u.id);
      if (pt) pts.push(pt);
    }
    return pts;
  }

  function getUnitSide(unitId) {
    return unitById.get(unitId)?.side || null;
  }

  function updateUnitDom(unitId) {
    const u = unitById.get(unitId);
    const el = getUnitEl(unitId);
    if (!u || !el) return;

    const fill = el.querySelector(`[data-hp-fill="${unitId}"]`);
    const hpText = el.querySelector(`[data-hp-text="${unitId}"]`);
    const statusRow = el.querySelector(`[data-status-row="${unitId}"]`);
    const defeatBadge = el.querySelector(`[data-defeat-badge="${unitId}"]`);

    const pct = u.maxHp > 0 ? Math.max(0, Math.min(100, (u.hp / u.maxHp) * 100)) : 0;
    if (fill) fill.style.width = `${pct}%`;
    if (hpText) hpText.textContent = `${u.hp}/${u.maxHp}`;
    if (statusRow) statusRow.innerHTML = renderStatusChips(u);
    if (defeatBadge) defeatBadge.hidden = u.alive;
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
    const seq = (floatSeqByUnit.get(unitId) || 0) % 3;
    floatSeqByUnit.set(unitId, seq + 1);
    const node = document.createElement("div");
    node.className = `float-pop float-${variant}`;
    node.style.setProperty("--float-offset-y", `${seq * -18}px`);
    node.textContent = text;
    layer.appendChild(node);
    scheduleEffect(() => node.remove(), 920);
  }

  function flashSkillBanner(text, variant, durationMs = 760) {
    const banner = stageEl.querySelector("#stage-skill-banner");
    if (!banner) return;
    banner.textContent = text;
    banner.className = `stage-skill-banner is-visible banner-${variant || "attack"}`;
    scheduleEffect(() => {
      if (banner.textContent === text) {
        banner.classList.remove("is-visible");
      }
    }, durationMs);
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
          // 彻底清空旧武将席位内容与残余动效，避免新武将继承前任任何样式/飘字
          seatSlotEl.innerHTML = renderUnitCard(entering);
          const newEl = getUnitEl(entering.id);
          pulseClass(newEl, "anim-enter", animScale + 180);
          spawnFloat(entering.id, "替补上阵!", "enter");
        }
        flashSkillBanner(`【后备补位】${entering.name} 上阵！`, "reserve", animScale + 260);
        setCaption(`第 ${ev.round} 回合`, `${entering.name} 接替第 ${ev.slotIndex + 1} 席上阵！`);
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
          const pose = getSkillVfxPreset(ev.skillId || "zhi_heng")?.actorPose;
          pulseClass(getUnitEl(ev.unitId), "anim-cast-glow", animScale + 120);
          if (pose) pulseClass(getUnitEl(ev.unitId), `anim-pose-${pose}`, animScale + 140);
          spawnFloat(ev.unitId, `被动·${ev.skillName}`, "passive");
        }
        flashSkillBanner(`${ev.unitName} · 【${ev.skillName}】`, "passive", animScale + 200);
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
        const pose = getSkillVfxPreset(ev.skillId)?.actorPose;
        pulseClass(el, "anim-cast-glow", animScale + 160);
        if (pose) pulseClass(el, `anim-pose-${pose}`, animScale + 180);
        const suffix = ev.isDeathTrigger
          ? "·阵亡必发"
          : ev.isChain
            ? `×${ev.triggerIndex}`
            : ev.bonusActive
              ? "·破武"
              : "";
        flashSkillBanner(`${ev.actorName} · 【${ev.skillName}${suffix}】`, ev.skillType, animScale + 260);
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
        flashSkillBanner(label, ev.winner === "player" ? "victory" : "defeat", 1600);
        setCaption("战斗结束", label);
        break;
      }

      default:
        break;
    }
  }

  stageEl.addEventListener("click", (event) => {
    if (event.target.closest("[data-close-modal='1']")) {
      closeInspectModal(true);
      return;
    }
    const inspectBtn = event.target.closest("[data-inspect-unit]");
    if (inspectBtn) {
      openInspectModal(inspectBtn.dataset.inspectUnit);
      return;
    }
    const reservePill = event.target.closest(".reserve-pill");
    if (reservePill) {
      const expanded = reservePill.classList.toggle("is-expanded");
      reservePill.setAttribute("aria-expanded", String(expanded));
    }
  });

  if (typeof window !== "undefined") {
    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && inspectingUnitId) {
        closeInspectModal(true);
      }
    });
  }

  return {
    initUnits: initBattleState,
    applyEvent,
    clearEffects,
    setPaused,
    closeInspectModal,
    getUnitCenter,
    getLivingSideCenters,
    getUnitSide
  };
}

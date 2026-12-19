import { icon } from "./icons.js";
// 2D 3v3 自动战斗舞台（MVP-1.5：华丽国别边框、框内仅Q版破框立绘+左上角国籍、框外姓名/兵力/状态/阵亡、详情浮层、动态坐标供 VFX 使用）

import { HERO_MAP, SKILL_TYPE_META, SKILL_TYPE_ORDER } from "../core/heroes.js";
import { MAX_STARTERS, getEffectivePowerInfo } from "../core/rules.js";
import {
  bindPortraitFallbacks,
  getFactionTheme,
  renderQualityFrameSvg,
  renderPortraitMarkup
} from "./portraits.js";
import { getSkillVfxPreset } from "./vfx-presets.js";
import {
  IMPACT_INTENSITY_CONFIG,
  computeKnockbackVector,
  rectToStageCenter,
  sampleKnockbackMotion,
  sampleStageShake
} from "./skill-geometry.js";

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
  // [MVP-1.6] 战场单位坐标快照（防止阵亡/替补后遗计与反击丢失锚点）与动态位移/受击/震屏状态
  const lastKnownUnitGeo = new Map();
  const activeDashUnits = new Set();
  const activeKnockbackRafs = new Map();
  let stageShakeRaf = null;
  let reducedMotion = false;

  bindPortraitFallbacks(stageEl);

  function detectReducedMotion() {
    if (options.reducedMotion !== undefined) return Boolean(options.reducedMotion);
    try {
      return Boolean(globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
    } catch {
      return false;
    }
  }
  reducedMotion = detectReducedMotion();
  if (stageEl?.dataset) {
    stageEl.dataset.reducedMotion = reducedMotion ? "true" : "false";
  }

  function clearActorMotion(unitId) {
    if (!unitId) return;
    activeDashUnits.delete(unitId);
    const unitEl = getUnitEl(unitId);
    if (!unitEl) return;
    unitEl.classList.remove("is-dashing");
    const frameEl = unitEl.querySelector(".hero-portrait-frame");
    if (frameEl) {
      frameEl.style.transform = "";
      frameEl.style.willChange = "";
    }
  }

  function clearAllMotions() {
    for (const uid of [...activeDashUnits]) {
      clearActorMotion(uid);
    }
    activeDashUnits.clear();
    stageEl.querySelectorAll(".battle-seat-unit.is-dashing").forEach((el) => {
      el.classList.remove("is-dashing");
      const frame = el.querySelector(".hero-portrait-frame");
      if (frame) {
        frame.style.transform = "";
        frame.style.willChange = "";
      }
    });
    for (const [uid, raf] of activeKnockbackRafs.entries()) {
      globalThis.cancelAnimationFrame?.(raf);
      const uEl = getUnitEl(uid);
      const frame = uEl?.querySelector(".hero-portrait-frame");
      if (frame) frame.style.transform = "";
      uEl?.classList.remove("is-hit-flash");
    }
    activeKnockbackRafs.clear();
    if (stageShakeRaf !== null) {
      globalThis.cancelAnimationFrame?.(stageShakeRaf);
      stageShakeRaf = null;
    }
    const arenaEl = stageEl.querySelector(".battle-arena");
    if (arenaEl) {
      arenaEl.style.transform = "";
      arenaEl.classList.remove("is-stage-shaking");
    }
  }

  function setActorMotion(unitId, motion) {
    if (!unitId || reducedMotion) {
      clearActorMotion(unitId);
      return;
    }
    const unitEl = getUnitEl(unitId);
    const frameEl = unitEl?.querySelector(".hero-portrait-frame");
    if (!unitEl || !frameEl) return;
    if (!motion || !motion.active) {
      clearActorMotion(unitId);
      return;
    }
    activeDashUnits.add(unitId);
    unitEl.classList.add("is-dashing");
    frameEl.style.willChange = "transform";
    const x = Math.round(motion.x * 10) / 10;
    const y = Math.round(motion.y * 10) / 10;
    const sx = Math.round((motion.scaleX || 1) * 1000) / 1000;
    const sy = Math.round((motion.scaleY || 1) * 1000) / 1000;
    const rot = Math.round((motion.rotation || 0) * 10) / 10;
    frameEl.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${sx}, ${sy}) rotate(${rot}deg)`;
  }

  function triggerStageShake(intensity = "medium") {
    if (reducedMotion || intensity === "none" || intensity === "light") return;
    const arenaEl = stageEl.querySelector(".battle-arena");
    if (!arenaEl) return;
    const cfg = IMPACT_INTENSITY_CONFIG[intensity];
    if (!cfg || cfg.shakeMs <= 0) return;
    if (stageShakeRaf !== null) {
      globalThis.cancelAnimationFrame?.(stageShakeRaf);
      stageShakeRaf = null;
    }
    const stageBox = getStageBox();
    const isCompact = (globalThis.innerWidth || stageBox.width || 1280) <= 920;
    const startTs = globalThis.performance?.now ? globalThis.performance.now() : Date.now();
    arenaEl.classList.add("is-stage-shaking");

    const stepShake = (ts) => {
      const elapsed = (ts || Date.now()) - startTs;
      const p = Math.min(1, elapsed / cfg.shakeMs);
      const s = sampleStageShake(p, intensity, { stageBox, isCompact, reducedMotion });
      if (!s.active || p >= 1) {
        arenaEl.style.transform = "";
        arenaEl.classList.remove("is-stage-shaking");
        stageShakeRaf = null;
        return;
      }
      arenaEl.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0)`;
      stageShakeRaf = globalThis.requestAnimationFrame?.(stepShake) ?? null;
    };
    if (typeof globalThis.requestAnimationFrame === "function") {
      stageShakeRaf = globalThis.requestAnimationFrame(stepShake);
    }
  }

  function triggerHitFeedback(targetId, { sourcePoint = null, intensity = "light" } = {}) {
    const unitEl = getUnitEl(targetId);
    const frameEl = unitEl?.querySelector(".hero-portrait-frame");
    if (!unitEl || !frameEl) return;
    const cfg = IMPACT_INTENSITY_CONFIG[intensity] || IMPACT_INTENSITY_CONFIG.light;

    if (reducedMotion) {
      // [P1-04] 减动效模式使用静态高亮类，禁止触发 anim-hit 抖动动画
      pulseClass(unitEl, "is-hit-static", 200);
      return;
    }

    // 局部短暂受击亮闪（不污染画框内部 DOM，不产生全屏纯白闪烁）
    if (cfg.flashMs > 0) {
      pulseClass(unitEl, "is-hit-flash", Math.max(70, cfg.flashMs + 40));
    }

    // 方向性击退与弹性回弹（由来源→目标向量归一化计算，严禁固定向右抖动）
    const targetGeo = getUnitBox(targetId);
    const stageBox = getStageBox();
    const vec = computeKnockbackVector({
      source: sourcePoint,
      target: targetGeo,
      targetBox: targetGeo,
      stageBox,
      intensity,
      reducedMotion
    });

    if (vec.distance > 0.2 && typeof globalThis.requestAnimationFrame === "function" && !activeDashUnits.has(targetId)) {
      const prevRaf = activeKnockbackRafs.get(targetId);
      if (prevRaf) globalThis.cancelAnimationFrame?.(prevRaf);
      const durMs = intensity === "ultimate" ? 210 : intensity === "heavy" ? 180 : 145;
      const startTs = globalThis.performance?.now ? globalThis.performance.now() : Date.now();
      const stepKb = (ts) => {
        if (activeDashUnits.has(targetId)) {
          activeKnockbackRafs.delete(targetId);
          return;
        }
        const elapsed = (ts || Date.now()) - startTs;
        const p = Math.min(1, elapsed / durMs);
        const kb = sampleKnockbackMotion(p, vec);
        if (!kb.active || p >= 1) {
          frameEl.style.transform = "";
          activeKnockbackRafs.delete(targetId);
          return;
        }
        frameEl.style.transform = `translate3d(${kb.x.toFixed(1)}px, ${kb.y.toFixed(1)}px, 0)`;
        activeKnockbackRafs.set(targetId, globalThis.requestAnimationFrame(stepKb));
      };
      activeKnockbackRafs.set(targetId, globalThis.requestAnimationFrame(stepKb));
    }

    if (intensity === "medium" || intensity === "heavy" || intensity === "ultimate") {
      triggerStageShake(intensity);
    }
  }

  function clearEffects() {
    clearAllMotions();
    for (const id of activeTimers) {
      window.clearTimeout(id);
    }
    activeTimers.clear();
    floatSeqByUnit.clear();
    stageEl.querySelectorAll(".float-pop").forEach((n) => n.remove());
    stageEl
      .querySelectorAll(
        ".anim-lunge-right, .anim-lunge-left, .anim-hit, .anim-enter, .anim-cast-glow, .is-hit-flash, .is-hit-static, [class*='anim-pose-']"
      )
      .forEach((n) => {
        n.classList.remove(
          "anim-lunge-right",
          "anim-lunge-left",
          "anim-hit",
          "anim-enter",
          "anim-cast-glow",
          "is-hit-flash",
          "is-hit-static"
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
    if (paused) {
      // 暂停/详情/后台立即归零残留位移与受击震屏状态
      clearAllMotions();
    }
  }

  function setReducedMotion(flag) {
    reducedMotion = Boolean(flag);
    if (stageEl?.dataset) {
      stageEl.dataset.reducedMotion = reducedMotion ? "true" : "false";
    }
    if (reducedMotion) {
      clearAllMotions();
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
    // [P2-01] 新战斗/重播彻底清空旧会话坐标锚点缓存（同场战斗内仍保留阵亡单位锚点）
    lastKnownUnitGeo.clear();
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
    if (unit.sealLabel) chips.push(`<span class="status-chip status-chip-penalty">${unit.sealLabel}</span>`);
    if (unit.skipTurns) chips.push(`<span class="status-chip status-chip-penalty">国色×${unit.skipTurns}</span>`);
    if (unit.fragrant) chips.push('<span class="status-chip status-chip-penalty">易伤35%</span>');
    if (unit.confused) chips.push('<span class="status-chip status-chip-penalty">混乱</span>');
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
      return "";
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
          slotToken: item.id,
          explicitTier: side === "enemy" ? 0 : null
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
      slotToken: unit.id,
      explicitTier: isEnemy ? 0 : null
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
          ${renderQualityFrameSvg(unit.stars || HERO_MAP[unit.heroId]?.stars || 2)}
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

  function renderSeatColumn(side) {
    return Array.from({ length: MAX_STARTERS }, (_, slotIndex) => {
      const seatKey = `${side}-${slotIndex}`;
      const unit = seatUnits.get(seatKey);
      if (!unit) return "";
      return `
        <div class="arena-seat-slot" data-seat="${seatKey}">
          ${renderUnitCard(unit)}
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
                    slotToken: `modal-dep-${found.id}`,
                    explicitTier: unit.side === "enemy" ? 0 : null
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
      const source = slot && heroLookup.find(h => h.name === slot.heroName);
      const skillDesc = slot
        ? slot.description || source?.skill?.description || ""
        : "未配置";
      return `
        <div class="modal-skill-row type-${type}">
          <div class="modal-skill-head">
            <span class="skill-pill type-${type}">${meta.name}</span>
            <strong>${source?.stars >= 3 ? icon(source.skill) : ""}${slot ? `${escapeHtml(slot.name)}（源自 ${escapeHtml(slot.heroName)}）` : "空槽"}</strong>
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
      slotToken: `modal-${unit.id}`,
      explicitTier: unit.side === "enemy" ? 0 : null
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
              ${renderQualityFrameSvg(unit.stars || HERO_MAP[unit.heroId]?.stars || 2)}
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
              <div class="modal-status-line">装备：${(unit.gearNames || []).length
                ? (unit.gearNames || []).map((name, index) => {
                    const effect = (unit.gearEffects || [])[index];
                    return effect ? `${name}（${effect}）` : name;
                  }).join("；")
                : "未穿戴特效装备"}</div>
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

  function getStageBox() {
    if (typeof stageEl.getBoundingClientRect !== "function") {
      return { left: 0, top: 0, width: 800, height: 400 };
    }
    const r = stageEl.getBoundingClientRect();
    return {
      left: r.left || 0,
      top: r.top || 0,
      width: r.width || 800,
      height: r.height || 400
    };
  }

  function getUnitBox(unitId) {
    const unitEl = getUnitEl(unitId);
    const frameEl = unitEl?.querySelector(".hero-portrait-frame") || unitEl;
    if (frameEl && typeof frameEl.getBoundingClientRect === "function" && typeof stageEl.getBoundingClientRect === "function") {
      // 冲锋过程中优先读取未位移的基准坐标快照，防止二次采样产生累积漂移
      if (activeDashUnits.has(unitId) && lastKnownUnitGeo.has(unitId)) {
        return { ...lastKnownUnitGeo.get(unitId) };
      }
      const stageRect = stageEl.getBoundingClientRect();
      const rect = frameEl.getBoundingClientRect();
      const geo = rectToStageCenter(rect, stageRect);
      if (geo) {
        lastKnownUnitGeo.set(unitId, geo);
        return { ...geo };
      }
    }
    if (lastKnownUnitGeo.has(unitId)) {
      return { ...lastKnownUnitGeo.get(unitId) };
    }
    return null;
  }

  function getUnitCenter(unitId) {
    const box = getUnitBox(unitId);
    return box ? { x: box.x, y: box.y } : null;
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
        // 先清理旧单位的残留位移，防止新替补继承前任任何状态
        if (ev.defeatedUnitId) {
          getUnitBox(ev.defeatedUnitId);
          clearActorMotion(ev.defeatedUnitId);
        }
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

      case "skill_seal": {
        const unit = unitById.get(ev.targetId);
        if (unit) {
          if (ev.active) {
            for (const key of ["might","command","intellect","hp","maxHp"]) unit[key]=ev[key];
          }
          unit.sealLabel = !ev.active ? "" : ev.all ? "永久全封" : ev.permanent ? "永久封技" : "封技";
          updateUnitDom(ev.targetId);
          spawnFloat(ev.targetId,unit.sealLabel || "解封","passive");
        }
        break;
      }
      case "stat_change": {
        const unit = unitById.get(ev.targetId);
        if (unit) {
          unit[ev.stat] = ev.value;
          updateUnitDom(ev.targetId);
          const label = {might:"武力",intellect:"智力",command:"统率"}[ev.stat];
          spawnFloat(ev.targetId, label + (ev.delta>0 ? "+" : "") + ev.delta, "passive");
        }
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

      case "gear_trigger": {
        const who = ev.targetId || ev.actorId;
        if (ev.dodged) spawnFloat(ev.actorId, "闪避", "shield");
        else spawnFloat(who, ev.gearName, ev.dodged ? "shield" : "buff");
        setCaption(`第 ${ev.round} 回合`, `${ev.actorName} 触发【${ev.gearName}】`);
        break;
      }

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
        if (ev.prevented) spawnFloat(ev.actorId, "免伤", "shield");
        if (ev.dodged) spawnFloat(ev.actorId, "闪避", "shield");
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

      case "seal":
      case "fragrance": {
        const t = unitById.get(ev.targetId);
        if (t) {
          if (ev.type==="seal") t.skipTurns=ev.remaining;
          else t.fragrant=ev.active;
          updateUnitDom(ev.targetId);
          if (ev.type==="seal") spawnFloat(ev.targetId,ev.skipped?"跳过行动":"国色 ×"+ev.remaining,"debuff");
          else if (ev.active) spawnFloat(ev.targetId,"易伤 +35%","debuff");
        }
        break;
      }
      case "confusion": {
        const t = unitById.get(ev.targetId);
        if (t) {
          t.confused = ev.active;
          updateUnitDom(ev.targetId);
          if (ev.active) spawnFloat(ev.targetId,"混乱","debuff");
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
        // 攻击技已由统一时间轴动态平移冲锋驱动，不再叠旧的 26px 固定晃动；普攻轻突进也交由动态几何控制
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
          if (reducedMotion) {
            pulseClass(getUnitEl(ev.targetId), "is-hit-static", 200);
          }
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
        // 阵亡前先保存最后有效战场坐标，供郭嘉遗计阵亡必发稳定定位
        getUnitBox(ev.unitId);
        clearActorMotion(ev.unitId);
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
    clearAllMotions,
    setActorMotion,
    clearActorMotion,
    triggerHitFeedback,
    triggerStageShake,
    setPaused,
    setReducedMotion,
    closeInspectModal,
    getStageBox,
    getUnitBox,
    getUnitCenter,
    getLivingSideCenters,
    getUnitSide,
    getMotionDebugState: () => ({
      activeDashCount: activeDashUnits.size,
      activeKnockbackCount: activeKnockbackRafs.size,
      stageShaking: stageShakeRaf !== null,
      cachedAnchors: lastKnownUnitGeo.size
    })
  };
}

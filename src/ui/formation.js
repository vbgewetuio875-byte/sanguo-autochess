// 编队界面模块（MVP-1.4：最多 3 首发 + 最多 2 后备有序队列、互斥高亮/禁用、4 技能槽与详情卡）

import {
  HERO_MAP,
  PRESET_ENEMY_FORMATION,
  SKILL_TYPE_META,
  SKILL_TYPE_ORDER,
  getHeroById
} from "../core/heroes.js";
import {
  MAX_DEPUTIES,
  MAX_RESERVES,
  MAX_STARTERS,
  canAssignHeroToSlot,
  createEmptySquad,
  getEffectivePowerInfo,
  getSquadBaseStats,
  getSquadSkillSlots,
  getTeamUsedHeroIds,
  validateFormation
} from "../core/rules.js";
import {
  bindPortraitFallbacks,
  getFactionTheme,
  renderQualityFrameSvg,
  renderPortraitMarkup
} from "./portraits.js";

function getHeroPlacementLabel(formation, heroId) {
  const starters = formation?.starters || [];
  for (let i = 0; i < starters.length; i += 1) {
    if (starters[i].mainId === heroId) return `首${i + 1}主将`;
    const depIdx = starters[i].deputyIds.indexOf(heroId);
    if (depIdx >= 0) return `首${i + 1}副${depIdx + 1}`;
  }
  const reserves = formation?.reserves || [];
  for (let i = 0; i < reserves.length; i += 1) {
    if (reserves[i].mainId === heroId) return `备${i + 1}主将`;
    const depIdx = reserves[i].deputyIds.indexOf(heroId);
    if (depIdx >= 0) return `备${i + 1}副${depIdx + 1}`;
  }
  return "";
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function createFormationView(container, callbacks, options = {}) {
  const { basePath = "./", playerMap = HERO_MAP } = options;
  bindPortraitFallbacks(container);
  let state = {
    formation: { starters: [], reserves: [] },
    selectedHeroId: Object.keys(playerMap)[0],
    activeFilter: "all",
    seed: 20261212,
    saveStatus: "unsaved",
    saveDetail: "",
    notice: "",
    noticeType: "info"
  };

  function setState(partial) {
    state = { ...state, ...partial };
    render();
  }

  function renderRoster() {
    const usedIds = getTeamUsedHeroIds(state.formation);
    const filtered =
      state.activeFilter === "all"
        ? Object.values(playerMap)
        : Object.values(playerMap).filter((h) => h.skill.type === state.activeFilter);

    const filterBtns = [
      { id: "all", label: "全部" },
      ...SKILL_TYPE_ORDER.map((t) => ({ id: t, label: SKILL_TYPE_META[t].name }))
    ]
      .map(
        (f) =>
          `<button type="button" class="filter-chip ${state.activeFilter === f.id ? "is-active" : ""}" data-action="filter" data-filter="${f.id}">${f.label}</button>`
      )
      .join("");

    const cards = filtered
      .map((hero) => {
        const isSelected = state.selectedHeroId === hero.id;
        const placement = getHeroPlacementLabel(state.formation, hero.id);
        const typeMeta = SKILL_TYPE_META[hero.skill.type];
        const powerInfo = getEffectivePowerInfo(hero.stats);
        return `
          <button
            type="button"
            class="hero-card ${isSelected ? "is-selected" : ""} ${usedIds.has(hero.id) ? "is-assigned" : ""}"
            data-action="select-hero"
            data-hero-id="${hero.id}"
            aria-pressed="${isSelected ? "true" : "false"}"
          >
            ${renderPortraitMarkup({
              heroId: hero.id,
              name: hero.name,
              emblem: hero.emblem,
              color: hero.color,
              className: "roster-portrait-thumb",
              basePath,
              slotToken: `roster-${hero.id}`
            })}
            <span class="hero-card-info">
              <span class="hero-card-top">
                <strong>${escapeHtml(hero.name)} Lv.${hero.level || 1}</strong>
                <span class="faction-tag faction-${hero.faction}">${escapeHtml(hero.faction)}</span>
                <span class="skill-pill type-${hero.skill.type}">${escapeHtml(typeMeta.short)}</span>
              </span>
              <span class="hero-card-skill">${escapeHtml(hero.skill.name)} · ${escapeHtml(powerInfo.powerLabel)}${powerInfo.power}</span>
              <span class="hero-card-stats">
                <span class="${powerInfo.powerType === "might" || powerInfo.powerType === "hybrid" ? "stat-hi" : ""}">武${hero.stats.might}</span>
                <span class="${powerInfo.powerType === "intellect" || powerInfo.powerType === "hybrid" ? "stat-hi" : ""}">智${hero.stats.intellect}</span>
                <span>统${hero.stats.command}</span>
                <span>兵${hero.stats.troops}</span>
              </span>
              ${placement ? `<span class="placement-badge">${escapeHtml(placement)}</span>` : ""}
            </span>
          </button>
        `;
      })
      .join("");

    return `
      <section class="panel panel-roster" aria-label="武将池">
        <div class="panel-header">
          <h2>武将池</h2><button class="train-open" data-action="train">武将养成</button>
          <span class="hint-text">点选武将后点击席位放入</span>
        </div>
        <div class="filter-bar">${filterBtns}</div>
        <div class="roster-grid">${cards}</div>
      </section>
    `;
  }

  function renderSlotButton(section, squadIndex, role, slotIndex, squad) {
    const occupiedHeroId =
      role === "main" ? squad.mainId : squad.deputyIds[slotIndex] || null;
    const selectedHero = getHeroById(state.selectedHeroId, playerMap);
    const occupiedHero = getHeroById(occupiedHeroId, HERO_MAP);

    const check = selectedHero
      ? canAssignHeroToSlot(
          state.formation,
          section,
          squadIndex,
          role,
          slotIndex,
          selectedHero.id,
          HERO_MAP
        )
      : { ok: false, reason: "请先在左侧选择一名武将" };

    const isMain = role === "main";
    const slotLabel = isMain ? "主将" : `副将 ${slotIndex + 1}`;
    const isBlocked = Boolean(!check.ok);
    const stateClass = selectedHero
      ? check.ok
        ? "is-eligible"
        : "is-blocked"
      : isBlocked
        ? "is-blocked"
        : "";

    const content = occupiedHero
      ? `
        <span class="slot-hero-line">
          ${renderPortraitMarkup({
            heroId: occupiedHero.id,
            name: occupiedHero.name,
            emblem: occupiedHero.emblem,
            color: occupiedHero.color,
            className: isMain ? "slot-main-portrait-thumb" : "slot-deputy-portrait-thumb",
            basePath,
            slotToken: `slot-${section}-${squadIndex}-${role}-${slotIndex}-${occupiedHero.id}`
          })}
          <strong>${escapeHtml(occupiedHero.name)}</strong>
          <span class="skill-pill type-${occupiedHero.skill.type}">${escapeHtml(SKILL_TYPE_META[occupiedHero.skill.type].short)}</span>
        </span>
        <span class="slot-skill-name">${escapeHtml(occupiedHero.skill.name)}</span>
      `
      : `<span class="slot-empty-text">${isBlocked && check.reason ? escapeHtml(check.reason) : "空位（点此放入）"}</span>`;

    const reasonHtml =
      selectedHero && !check.ok && occupiedHero
        ? `<span class="slot-reason">${escapeHtml(check.reason)}</span>`
        : selectedHero && check.ok
          ? `<span class="slot-ok-tip">${occupiedHero ? `替换为 ${escapeHtml(selectedHero.name)}` : `放入 ${escapeHtml(selectedHero.name)}`}</span>`
          : "";

    const removeBtn = occupiedHero
      ? `<button type="button" class="slot-remove-btn" data-action="remove-slot" data-section="${section}" data-squad="${squadIndex}" data-role="${role}" data-slot="${slotIndex}" aria-label="卸下${escapeHtml(occupiedHero.name)}" title="卸下">×</button>`
      : "";

    return `
      <div class="slot-wrap ${isMain ? "slot-wrap-main" : "slot-wrap-deputy"}">
        <button
          type="button"
          class="slot-btn ${isMain ? "slot-main" : "slot-deputy"} ${occupiedHero ? "is-filled" : ""} ${stateClass}"
          data-action="assign-slot"
          data-section="${section}"
          data-squad="${squadIndex}"
          data-role="${role}"
          data-slot="${slotIndex}"
          ${isBlocked ? "disabled" : ""}
        >
          <span class="slot-role-label">${slotLabel}</span>
          ${content}
          ${reasonHtml}
        </button>
        ${removeBtn}
      </div>
    `;
  }

  function renderSquadCard(section, squad, squadIndex) {
    const isStarter = section === "starters";
    const skillSlots = getSquadSkillSlots(squad, playerMap);
    const baseStats = getSquadBaseStats(squad, playerMap);
    const mainHero = getHeroById(squad.mainId, playerMap);
    const powerInfo = baseStats ? getEffectivePowerInfo(baseStats) : null;

    const deputyHtml = Array.from({ length: MAX_DEPUTIES }, (_, idx) =>
      renderSlotButton(section, squadIndex, "deputy", idx, squad)
    ).join("");

    const fourSkillSlots = SKILL_TYPE_ORDER.map((type) => {
      const meta = SKILL_TYPE_META[type];
      const entry = skillSlots[type];
      return `
        <div class="effective-skill-slot type-${type} ${entry ? "is-active" : "is-empty"}">
          <div class="effective-skill-head">
            <span class="skill-pill type-${type}">${meta.short}</span>
            ${entry ? `<span class="source-tag">${entry.isMain ? "主" : "副"}·${escapeHtml(entry.hero.name)}</span>` : `<span class="source-tag">空</span>`}
          </div>
          <div class="effective-skill-body">
            ${entry ? `<strong>${escapeHtml(entry.skill.name)} Lv.${entry.skill.level || 1}</strong>` : "—"}
          </div>
        </div>
      `;
    }).join("");

    const title = isStarter
      ? `首发第 ${squadIndex + 1} 席`
      : `后备第 ${squadIndex + 1} 位（顺位 ${squadIndex === 0 ? "①" : "②"}）`;

    return `
      <article class="squad-card ${isStarter ? "squad-starter" : "squad-reserve"}" data-section="${section}" data-squad-index="${squadIndex}">
        <div class="squad-card-head">
          <h3>${title}</h3>
          <span class="squad-stats-inline">
            ${
              baseStats
                ? `主将 ${escapeHtml(mainHero.name)}：武 ${baseStats.might}${powerInfo.powerType === "might" ? "★" : ""} / 智 ${baseStats.intellect}${powerInfo.powerType === "intellect" ? "★" : ""} / 统 ${baseStats.command} / 兵 ${baseStats.troops}`
                : isStarter
                  ? "空席（允许留空，保留对位索引）"
                  : "待命后备（阵亡按顺位补上）"
            }
          </span>
        </div>
        <div class="squad-slots-row">
          ${renderSlotButton(section, squadIndex, "main", 0, squad)}
          <div class="deputy-grid">${deputyHtml}</div>
        </div>
        <div class="effective-skills-grid" aria-label="生效四大技能槽">
          ${fourSkillSlots}
        </div>
      </article>
    `;
  }

  function renderCenter() {
    const check = validateFormation(state.formation, HERO_MAP, {
      requireAtLeastOneStarter: true
    });
    const starters = state.formation.starters || Array.from({ length: MAX_STARTERS }, createEmptySquad);
    const reserves = state.formation.reserves || [];
    const activeStarterCount = starters.filter((s) => Boolean(s.mainId)).length;

    const startersHtml = starters
      .map((sq, idx) => renderSquadCard("starters", sq, idx))
      .join("");

    const reservesHtml = Array.from({ length: MAX_RESERVES }, (_, idx) => {
      const sq = reserves[idx] || createEmptySquad();
      return renderSquadCard("reserves", sq, idx);
    }).join("");

    const saveStatusMeta = {
      saved: { cls: "save-saved", text: "💾 已自动保存（v2）" },
      unavailable: { cls: "save-warn", text: "⚠️ 当前仅在本次会话生效" },
      failed: { cls: "save-failed", text: "⚠️ 保存失败，刷新后可能丢失" },
      unsaved: { cls: "save-unsaved", text: "○ 当前编队尚未保存" }
    }[state.saveStatus] || { cls: "save-unsaved", text: "○ 当前编队尚未保存" };

    return `
      <section class="panel panel-formation" aria-label="我方编队">
        <div class="panel-header">
          <h2>我方 3v3 编队（首发 ${activeStarterCount}/${MAX_STARTERS} · 后备 ${reserves.length}/${MAX_RESERVES}）</h2>
          <div class="formation-toolbar">
            <label class="seed-field">
              <span>随机种子</span>
              <input id="seed-input" type="number" value="${state.seed}" min="1" max="2147483647" step="1" />
            </label>
            <button type="button" class="btn-secondary" data-action="reset-default">恢复默认</button>
            <button type="button" class="btn-secondary" data-action="clear-formation">清空</button>
          </div>
        </div>

        ${
          state.notice
            ? `<div class="notice-banner notice-${state.noticeType}" role="status" aria-live="polite">${escapeHtml(state.notice)}</div>`
            : ""
        }

        <div class="formation-section-block">
          <div class="section-subhead">
            <h3>首发战阵（最多 3 席，至少 1 名首发即可开战）</h3>
          </div>
          <div class="squad-list">${startersHtml}</div>
        </div>

        <div class="formation-section-block">
          <div class="section-subhead">
            <h3>后备队列（最多 2 位，场上阵亡后按 ① → ② 顺序补位）</h3>
            ${
              reserves.length >= 2
                ? `<button type="button" class="btn-secondary btn-compact" data-action="swap-reserves">交换后备顺序 ⇅</button>`
                : ""
            }
          </div>
          <div class="squad-list">${reservesHtml}</div>
        </div>

        <div class="formation-footer">
          <div class="footer-status-stack">
            <div class="validation-summary ${check.ok ? "is-valid" : "is-invalid"}">
              ${
                check.ok
                  ? `✅ 编队合法（首发 ${activeStarterCount} 人 + 后备 ${reserves.length} 人），可进入 2D 自动战斗`
                  : `⚠️ ${escapeHtml(check.errors[0])}`
              }
            </div>
            <div id="save-status-indicator" class="save-status-line ${saveStatusMeta.cls}" title="${escapeHtml(state.saveDetail || saveStatusMeta.text)}">
              ${saveStatusMeta.text}
            </div>
          </div>
          <button
            type="button"
            id="start-battle-btn"
            class="btn-primary"
            data-action="start-battle"
            ${check.ok ? "" : "disabled"}
          >
            开始 3v3 自动战斗
          </button>
        </div>
      </section>
    `;
  }

  function renderDetail() {
    const hero = getHeroById(state.selectedHeroId, playerMap) || Object.values(playerMap)[0];
    const typeMeta = SKILL_TYPE_META[hero.skill.type];
    const placement = getHeroPlacementLabel(state.formation, hero.id);
    const powerInfo = getEffectivePowerInfo(hero.stats);

    const formatPreviewItem = (label, sq) => {
      if (!sq?.mainId) return `<li><strong>${label}：</strong>空席</li>`;
      const main = getHeroById(sq.mainId, HERO_MAP);
      const deps = (sq.deputyIds || [])
        .map((id) => getHeroById(id, HERO_MAP))
        .filter(Boolean)
        .map((d) => `${d.name}(${SKILL_TYPE_META[d.skill.type].short})`)
        .join("、");
      return `<li><strong>${label}：</strong>${escapeHtml(main.name)}(${SKILL_TYPE_META[main.skill.type].short})${deps ? ` + ${escapeHtml(deps)}` : ""}</li>`;
    };

    const enemyStartersPreview = PRESET_ENEMY_FORMATION.starters
      .map((sq, idx) => formatPreviewItem(`敌首${idx + 1}`, sq))
      .join("");
    const enemyReservesPreview = PRESET_ENEMY_FORMATION.reserves
      .map((sq, idx) => formatPreviewItem(`敌备${idx + 1}`, sq))
      .join("");

    return `
      <aside class="panel panel-detail" aria-label="武将详情与规则">
        <div class="panel-header">
          <h2>当前选中武将</h2>
          ${placement ? `<span class="placement-badge">${escapeHtml(placement)}</span>` : `<span class="hint-text">未上阵</span>`}
        </div>

        <div class="detail-hero-box">
          <div class="detail-hero-title">
            <div class="detail-portrait-frame faction-${getFactionTheme(hero.faction).key}">
              ${renderPortraitMarkup({
                heroId: hero.id,
                name: hero.name,
                emblem: hero.emblem,
                color: hero.color,
                className: "detail-portrait-box",
                basePath,
                slotToken: `detail-${hero.id}`
              })}
              ${renderQualityFrameSvg(hero.stars)}
              <span class="faction-corner-badge faction-${getFactionTheme(hero.faction).key}">${escapeHtml(hero.faction)}</span>
            </div>
            <div>
              <h3>${escapeHtml(hero.name)} <span class="faction-tag faction-${hero.faction}">${escapeHtml(hero.faction)}</span></h3>
              <div class="detail-badges-row">
                <span class="skill-pill type-${hero.skill.type}">${escapeHtml(typeMeta.name)}</span>
                <span class="power-mode-badge">普攻${escapeHtml(powerInfo.powerLabel)}（${powerInfo.power}）</span>
              </div>
            </div>
          </div>

          <div class="stat-pills">
            <div class="${powerInfo.powerType === "might" || powerInfo.powerType === "hybrid" ? "is-primary-power" : ""}">
              <span>武力</span>
              <strong>${hero.stats.might}</strong>
            </div>
            <div class="${powerInfo.powerType === "intellect" || powerInfo.powerType === "hybrid" ? "is-primary-power" : ""}">
              <span>智力</span>
              <strong>${hero.stats.intellect}</strong>
            </div>
            <div>
              <span>统率(防)</span>
              <strong>${hero.stats.command}</strong>
            </div>
            <div>
              <span>兵力(血)</span>
              <strong>${hero.stats.troops}</strong>
            </div>
          </div>

          <div class="detail-skill-box">
            <div class="detail-skill-name">${escapeHtml(hero.skill.name)} Lv.${hero.skill.level || 1}${hero.roleTag ? ` · ${escapeHtml(hero.roleTag)}` : ""}</div>
            <p>${escapeHtml(hero.skill.description)}</p>
            <p class="rule-micro-note">类型机制：${escapeHtml(typeMeta.summary)}</p>
          </div>
        </div>

        <div class="detail-section">
          <h3>3v3 与后备替补规则</h3>
          <ul class="rule-list">
            <li>战场最多<strong>左 3 右 3</strong>，左上角/右上角展示双方后备队列。</li>
            <li>场上武将阵亡后，后备按顺位<strong>① → ② 自动满兵补入原席位</strong>，下回合起参与行动。</li>
            <li>任一方场上武将全部阵亡且己方后备耗尽时，该方战败；同队武将不可重复且四类技能互斥。</li>
          </ul>
        </div>

        <div class="detail-section">
          <h3>敌方预设 3+2 阵容（占位）</h3>
          <ul class="enemy-preview-list">${enemyStartersPreview}${enemyReservesPreview}</ul>
        </div>
      </aside>
    `;
  }

  function render() {
    container.innerHTML = `
      <div class="formation-layout">
        ${renderRoster()}
        ${renderCenter()}
        ${renderDetail()}
      </div>
    `;
  }

  container.addEventListener("click", (event) => {
    const target = event.target.closest("[data-action]");
    if (!target || target.disabled) return;

    const action = target.dataset.action;
    if (action === "train") return callbacks.onTrain(state.selectedHeroId);
    if (action === "filter") {
      setState({ activeFilter: target.dataset.filter });
      return;
    }
    if (action === "select-hero") {
      setState({ selectedHeroId: target.dataset.heroId, notice: "" });
      return;
    }
    if (action === "assign-slot") {
      callbacks.onAssign(
        target.dataset.section,
        Number(target.dataset.squad),
        target.dataset.role,
        Number(target.dataset.slot),
        state.selectedHeroId
      );
      return;
    }
    if (action === "remove-slot") {
      event.stopPropagation();
      callbacks.onRemove(
        target.dataset.section,
        Number(target.dataset.squad),
        target.dataset.role,
        Number(target.dataset.slot)
      );
      return;
    }
    if (action === "swap-reserves") {
      callbacks.onSwapReserves();
      return;
    }
    if (action === "reset-default") {
      callbacks.onResetDefault();
      return;
    }
    if (action === "clear-formation") {
      callbacks.onClear();
      return;
    }
    if (action === "start-battle") {
      callbacks.onStartBattle();
    }
  });

  container.addEventListener("change", (event) => {
    if (event.target && event.target.id === "seed-input") {
      callbacks.onSeedChange(event.target.value);
    }
  });

  return { setState, render };
}

import { ASSIST_SLOTS, canAssignAssist, createEmptyAssist } from "../core/assist.js";
import { bondConditionText, bondMemberText, formationIds, resolveBonds } from "../core/bonds.js";
import { getPortraitUrl } from "./portraits.js";
import { icon } from "./icons.js";
import { HERO_MAP, SKILL_TYPE_META } from "../core/heroes.js";
import { ASSIST_LEVELS, DEPUTY_LEVELS, MAIN_LEVELS, playerProgress } from "../core/player.js";
import { TYPES, equipped } from "../core/equipment.js?v=gear3";
import { canAssignHeroToSlot, createEmptyFormation } from "../core/rules.js";
import { STATS } from "../core/training.js";

const BOND_HOLD_MS = 400;

function bondStatus(bond) {
  return bond.pending ? "待实装" : bond.active ? "已激活" : "未激活";
}

export function campBondStrip(hero) {
  const bonds = hero?.bonds || [];
  if (!hero || !bonds.length) {
    return `<footer class="camp-bonds is-empty" hidden aria-hidden="true"></footer>`;
  }
  const cols = bonds.length <= 3 ? 2 : bonds.length <= 4 ? 2 : 3;
  const items = bonds.map((b) =>
    `<span class="camp-bond${b.active ? " is-on" : ""}" data-bond="${b.title}" data-active="${b.active ? "1" : "0"}">${b.title}</span>`
  ).join("");
  return `<footer class="camp-bonds" data-cols="${cols}" aria-label="${hero.name}的缘分">${items}</footer>`;
}

export function campBondDetail(hero) {
  const bonds = hero?.bonds || [];
  if (!hero || !bonds.length) return "";
  const rows = bonds.map((b) =>
    `<div class="camp-bond-detail-row${b.active ? " is-on" : ""}" data-bond-detail="${b.title}" data-active="${b.active ? "1" : "0"}">
      <div class="camp-bond-detail-head">
        <b>${b.title}</b>
        <span>${STATS[b.stat]} +${b.percent}%</span>
        <small>${bondStatus(b)}</small>
      </div>
      <span class="camp-bond-detail-cond">${bondConditionText(b)}</span>
      <span class="camp-bond-detail-members">${bondMemberText(b)}</span>
    </div>`
  ).join("");
  return `<div class="camp-bond-detail" hidden role="dialog" aria-label="${hero.name}的缘分详情">${rows}</div>`;
}

function chains(level) {
  const links = Array.from({length: 8}, (_, i) =>
    `<rect x="${i*18-21}" y="44" width="25" height="12" rx="6" fill="none" stroke="${i%2 ? "#8493a5" : "#d5dde4"}" stroke-width="4"/>`).join("");
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><g transform="rotate(45 50 50)">${links}</g>
    <g transform="rotate(-45 50 50)">${links}</g></svg><span>Lv.${level}</span>`;
}

function modal(title, body) {
  const d = document.createElement("dialog");
  d.className = "training court camp-modal";
  d.innerHTML = `<header><h2>${title}</h2><button aria-label="关闭">×</button></header>${body}`;
  document.body.append(d);
  d.querySelector("header button").onclick = () => d.close();
  d.onclose = () => d.remove();
  d.showModal();
  return d;
}

export function createFormationView(root, actions, options = {}) {
  const { playerMap = HERO_MAP, basePath = "./", getData = () => ({playerXP:0}) } = options;
  const state = { formation: createEmptyFormation(), assist: createEmptyAssist(), notice:"" };
  let index = 0;
  let bondHoldTimer = 0;
  let bondHoldPointer = null;
  let assistDialog = null;
  const portrait = id => getPortraitUrl(id, basePath) || (basePath + "assets/portraits/" + id + ".png");
  const thumb = id => `<img src="${portrait(id)}" alt="${playerMap[id].name}" draggable="false">`;
  const section = () => index < 3 ? "starters" : "reserves";
  const squad = () => state.formation[section()][index % 3];
  const hero = () => {
    const base = playerMap[squad()?.mainId];
    return base && {...base,...resolveBonds(base, formationIds(state.formation, state.assist), state.assist)};
  };
  let noticeTimer;
  function message(text) {
    const el = root.querySelector("[role=status]");
    el.textContent = text;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { el.textContent = ""; }, 2200);
  }

  function choose(slot = -1) {
    const role = slot < 0 ? "main" : "deputy";
    const pos = Math.max(0, slot);
    const current = slot < 0 ? squad()?.mainId : squad()?.deputyIds[slot];
    if (index > 3 + state.formation.reserves.length) return message("请按顺序配置后备武将");
    if (slot >= 0 && !hero()) return message("请先上阵主将");
    if (slot >= 0 && slot > squad().deputyIds.length) return message("请按顺序配置副将");
    const rows = Object.values(playerMap).map(h => {
      const check = canAssignHeroToSlot(state.formation, section(), index % 3, role, pos, h.id, playerMap, state.assist);
      return { h, check };
    }).sort((a,b) => Number(b.check.ok) - Number(a.check.ok));
    const d = modal(slot < 0 ? "选择主将" : "选择副将", `
      ${current ? '<button data-remove>卸下' + playerMap[current].name + (slot < 0 ? "及副将" : "") + '</button>' : ""}
      <div class="camp-pool">${rows.map(({h, check}) =>
        `<button data-id="${h.id}" ${check.ok ? "" : "disabled"}>${thumb(h.id)}
          <b>${h.name} · ${h.stars}星</b><small>${SKILL_TYPE_META[h.skill.type].short} · ${h.skill.name}</small>
          ${check.ok ? "" : `<span>${check.reason}</span>`}</button>`).join("")}</div>`);
    if (getData().guide === "formation") {
      d.oncancel = e => e.preventDefault();
      d.querySelector("header button").hidden = true;
      d.querySelector("[data-id=luzhi]").classList.add("guide-target");
      d.querySelector("h2").textContent = "选择卢植上阵";
    }
    d.querySelector("[data-remove]")?.addEventListener("click", () => {
      d.close();
      actions.onRemove(section(), index % 3, role, pos);
    });
    for (const b of d.querySelectorAll("[data-id]")) b.onclick = () => {
      d.close();
      actions.onAssign(section(), index % 3, role, pos, b.dataset.id);
    };
  }

  function assistSlotsHtml() {
    const { level } = playerProgress(getData());
    return ASSIST_LEVELS.map((min, i) => {
      const id = state.assist[i];
      const locked = level < min;
      const name = id && playerMap[id] ? playerMap[id].name : "";
      const body = locked ? chains(min) : (id && playerMap[id] ? thumb(id) + "<span>" + name + "</span>" : "＋<span>助战" + (i + 1) + "</span>");
      return `<button class="tile assist-slot${locked ? " is-locked" : ""}" data-assist="${i}" aria-label="${locked ? "助战" + (i + 1) + " · Lv." + min : name || "助战" + (i + 1)}" ${locked ? "aria-disabled=true" : ""}>${body}</button>`;
    }).join("");
  }

  function fillAssistDialog(dialog) {
    const grid = dialog.querySelector(".assist-grid");
    if (grid) grid.innerHTML = assistSlotsHtml();
  }

  function chooseAssist(slot) {
    const current = state.assist[slot];
    const data = getData();
    const rows = Object.values(playerMap).map(h => {
      const check = canAssignAssist(state.assist, slot, h.id, { formation: state.formation, heroMap: playerMap, data });
      return { h, check };
    }).sort((a, b) => Number(b.check.ok) - Number(a.check.ok));
    const d = modal("选择助战武将", `
      ${current && playerMap[current] ? '<button data-remove>卸下' + playerMap[current].name + '</button>' : ""}
      <div class="camp-pool">${rows.map(({h, check}) =>
        `<button data-id="${h.id}" ${check.ok ? "" : "disabled"}>${thumb(h.id)}
          <b>${h.name} · ${h.stars}星</b><small>${SKILL_TYPE_META[h.skill.type].short} · ${h.skill.name}</small>
          ${check.ok ? "" : `<span>${check.reason}</span>`}</button>`).join("")}</div>`);
    d.querySelector("[data-remove]")?.addEventListener("click", () => {
      d.close();
      actions.onAssistRemove?.(slot);
    });
    for (const b of d.querySelectorAll("[data-id]")) b.onclick = () => {
      d.close();
      actions.onAssistAssign?.(slot, b.dataset.id);
    };
  }

  function openAssist() {
    if (assistDialog?.isConnected) {
      fillAssistDialog(assistDialog);
      return;
    }
    const d = modal("助战", `<p class="assist-hint">助战武将只激活同阵缘分，不会进入战斗。</p><div class="assist-grid">${assistSlotsHtml()}</div>`);
    d.classList.add("assist-modal");
    assistDialog = d;
    d.addEventListener("close", () => { if (assistDialog === d) assistDialog = null; });
    d.addEventListener("click", (e) => {
      const button = e.target.closest("[data-assist]");
      if (!button) return;
      const slot = Number(button.dataset.assist);
      const { level } = playerProgress(getData());
      if (level < ASSIST_LEVELS[slot]) return message("玩家达到 " + ASSIST_LEVELS[slot] + " 级解锁该助战位");
      chooseAssist(slot);
    });
  }

  function render() {
    const data = getData();
    const {level} = playerProgress(data);
    const main = hero();
    const all = [...state.formation.starters, ...state.formation.reserves];
    const seats = MAIN_LEVELS.map((min,i) => {
      const id = all[i]?.mainId;
      const title = (i < 3 ? "首发" : "后备") + (i % 3 + 1);
      return `<button data-seat="${i}" aria-label="${title}" aria-pressed="${i === index}" class="tile">
        ${level < min ? chains(min) : (id ? thumb(id) : "＋") + "<span>" + title + "</span>"}</button>`;
    }).join("");
    const skills = DEPUTY_LEVELS.map((min,i) => {
      const id = squad()?.deputyIds[i];
      const content = id ? thumb(id) + icon(playerMap[id].skill) + "<span>" + playerMap[id].skill.name + "</span>" : "＋<span>副将" + (i+1) + "</span>";
      return `<button class="tile" data-deputy="${i}" aria-label="副将${i+1}">${!main ? "" : level < min ? chains(min) : content}</button>`;
    }).join("");
    const gear = Object.entries(TYPES).map(([type,t]) => {
      const item = main && data.gear && equipped(data, main.id, type);
      const detail = item?.effect ? `${item.name}：${item.effect}` : t.name;
      return `<button class="tile" data-gear-type="${type}" aria-label="${detail}" title="${detail}">
        ${!main ? "" : item ? `${icon(item)}<b class="gear-rank">+${data.gear[item.id].level}</b><span>${item.name}</span>` : "＋<span>" + t.name + "</span>"}</button>`;
    }).join("");
    root.innerHTML = `<div class="camp">
      <header><button data-cmd="home">主页</button><nav>${seats}</nav><button data-cmd="assist">助战</button></header>
      <section class="camp-body">
        <aside><button class="tile" data-cmd="skill" aria-label="本命技能">${main ? icon(main.skill) + "<span>" + main.skill.name + "</span>" : ""}</button>${skills}</aside>
        <button class="commander" aria-label="${main ? "更换主将" : "上阵主将"}">
          ${main ? (() => {
            const shown = portrait(main.id);
            const plain = getPortraitUrl(main.id, basePath, 0) || shown;
            const full = shown === plain && main.stars >= 3;
            const src = full ? basePath + "assets/story/" + main.id + "-full.png" : shown;
            return `<img draggable="false" alt="${main.name}" class="${full ? "full" : "bust"}" src="${src}">`;
          })() : "<strong>未上阵武将</strong><small>点击选择主将</small>"}
        </button>
        <aside>${gear}</aside>
      </section>
      <div class="camp-toast" role="status"></div>
      ${campBondStrip(main)}
      ${campBondDetail(main)}
    </div>`;
    if (state.notice && ["warn", "error"].includes(state.noticeType)) message(state.notice);
    const center = root.querySelector(".commander");
    const art = center.querySelector("img.full");
    if (art) {
      const fallback = () => {
        art.className = "bust";
        art.src = portrait(main.id);
      };
      if (art.complete && !art.naturalWidth) fallback();
      else art.addEventListener("error", fallback, { once: true });
    }
    let timer;
    const stop = () => clearTimeout(timer);
    center.oncontextmenu = e => e.preventDefault();
    center.onpointerdown = e => {
      if (!main || e.button !== 0) return;
      stop();
      timer = setTimeout(() => { if (center.isConnected) choose(); }, 500);
    };
    center.onpointerup = center.onpointerleave = center.onpointercancel = stop;
    center.onclick = e => {
      if (!main || e.detail === 0) choose();
    };
    bindBondInspect(main);
    if (assistDialog?.isConnected) fillAssistDialog(assistDialog);
  }

  function hideBondDetail() {
    clearTimeout(bondHoldTimer);
    bondHoldTimer = 0;
    bondHoldPointer = null;
    const detail = root.querySelector(".camp-bond-detail");
    if (detail) detail.hidden = true;
    root.querySelector(".camp-bonds")?.classList.remove("is-holding");
  }

  function showBondDetail() {
    const strip = root.querySelector(".camp-bonds");
    const detail = root.querySelector(".camp-bond-detail");
    if (!strip || !detail || strip.hidden) return;
    detail.hidden = false;
    strip.classList.add("is-holding");
  }

  function bindBondInspect(main) {
    hideBondDetail();
    const strip = root.querySelector(".camp-bonds");
    if (!strip || strip.hidden || !main?.bonds?.length) return;
    strip.oncontextmenu = (e) => e.preventDefault();
    strip.onpointerdown = (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      try { strip.setPointerCapture(e.pointerId); } catch { /* 测试节点可能尚未挂入文档 */ }
      bondHoldPointer = e.pointerId;
      clearTimeout(bondHoldTimer);
      bondHoldTimer = setTimeout(() => {
        if (root.querySelector(".camp-bonds") === strip) showBondDetail();
      }, BOND_HOLD_MS);
    };
    const endHold = (e) => {
      if (bondHoldPointer != null && e.pointerId !== bondHoldPointer) return;
      hideBondDetail();
    };
    strip.onpointerup = endHold;
    strip.onpointercancel = endHold;
    strip.onlostpointercapture = endHold;
  }

  root.onclick = e => {
    const button = e.target.closest("button");
    if (!button) return;
    const {seat, deputy, gearType, cmd} = button.dataset;
    const level = playerProgress(getData()).level;
    const main = hero();
    if (seat !== undefined) {
      if (level < MAIN_LEVELS[seat]) return message("玩家达到 " + MAIN_LEVELS[seat] + " 级解锁该主将位");
      index = Number(seat);
      state.notice = "";
      return render();
    }
    if (deputy !== undefined) {
      if (level < DEPUTY_LEVELS[deputy]) return message("玩家达到 " + DEPUTY_LEVELS[deputy] + " 级解锁该副将位");
      return choose(Number(deputy));
    }
    if (gearType) return main ? actions.onTrain(main.id, gearType) : message("请先上阵主将");
    switch (cmd) {
      case "skill":
        if (!main) return message("请先上阵主将");
        modal(main.name + " · " + main.skill.name, `<p>${icon(main.skill)} ${main.skill.description}</p>
          <p>武力 ${main.stats.might}　智力 ${main.stats.intellect}　统率 ${main.stats.command}　兵力 ${main.stats.troops}</p>`);
        break;
      case "home": actions.onHome(); break;
      case "assist": openAssist(); break;
    }
  };
  return {
    first() { index = 0; state.notice = ""; render(); },
    setState(patch) {
      Object.assign(state, patch);
      if (!Array.isArray(state.assist) || state.assist.length !== ASSIST_SLOTS) {
        state.assist = createEmptyAssist().map((_, i) => state.assist?.[i] || null);
      }
      render();
    }
  };
}

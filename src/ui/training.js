import { formationIds, resolveBonds } from "../core/bonds.js";
import { bondView } from "./bonds.js";
import { icon } from "./icons.js";
import { equipmentView } from "./equipment.js";
import { getPortraitUrl, renderQualityFrameSvg } from "./portraits.js";
import { HEROES } from "../core/heroes.js";
import { awakening, ULTIMATE, AWAKEN_COSTS, STATS, LIMIT, trainedHero, trainingMap, quote, trainLuzhi } from "../core/training.js";
import { after } from "../api/client.js";

export function openTraining(id, getData, change, initialSlot = null, onGuide = null, formation = null, assist = []) {
  let showingBonds = initialSlot === "bonds";
  let slot = showingBonds ? null : initialSlot;
  let showingTiers = false;
  const panel = document.createElement("dialog");
  panel.className = "training";
  panel.setAttribute("aria-label", "武将养成");
  document.body.append(panel);
  panel.addEventListener("close", () => panel.remove());
  function render(message = "") {
    const data = getData();
    const rank = data.ranks[id];
    const preview = onGuide ? trainLuzhi(data) : null;
    const base = trainingMap(data)[id];
    const ids = formationIds(formation, assist);
    const result = resolveBonds(base, ids, assist);
    const h = {...base, stats:result.stats};
    const {bonds,totals} = result;
    const delta = (key, increase) => Math.round((base.stats[key]+increase)*(100+(totals[key]||0))/100)-h.stats[key];
    const { tier, cap, cost, shards, available } = awakening(data, id);
    const next = trainedHero(id, { ...rank, tier:Math.min(cap, tier + 1) });
    const current = trainedHero(id, rank);
    const passive = h.skill.type === "passive";
    const effects = ["", "技能数值提升", "技能数值再提升",
      passive ? "被动强化" : "触发率 +10 个百分点",
      passive ? "被动再强化" : "首回合满足条件必发", ULTIMATE[id]];
    const nextSkill = rank.skill < LIMIT.skill
      ? trainedHero(id, { ...rank, skill: rank.skill + 1 }).skill : null;
    function button(type, label, currency) {
      if (preview) {
        if (type !== "level") return "";
        const level = preview.ranks.luzhi.level;
        const label = level === rank.level ? "继续" : `一键升级至 ${level} 级`;
        return `<button class="guide-target" data-guide-up>${label}<br>经验卷 ×${data.scrolls - preview.scrolls} · ${data.silver - preview.silver} 银两</button>`;
      }
      const { cost, max, available, silver } = quote(data, id, type);
      const text = max ? "已满级" : (available ? label : "不足") + " · " + currency + " ×" + cost + " · " + silver + " 银两";
      return `<button data-up="${type}" ${available ? "" : "disabled"}>${text}</button>`;
    }
    panel.innerHTML = `
      <header><select aria-label="选择养成武将">${HEROES.filter(x => data.owned.includes(x.id)).map(x =>
        `<option value="${x.id}" ${id === x.id ? "selected" : ""}>${x.name} · ${x.stars}星${data.ranks[x.id].tier ? " · " + data.ranks[x.id].tier + "阶" : ""}</option>`).join("")}</select>
        <span>银两 <b>${data.silver}</b> ${slot || showingTiers || showingBonds ? "" : `　经验卷 <b>${data.scrolls}</b>　兵书 <b>${data.books}</b>`}</span>
        <button data-gear>${slot || showingTiers || showingBonds ? "返回养成" : "装备"}</button>
        <button data-close aria-label="关闭养成">×</button></header>
      ${showingBonds ? bondView(base,ids,data,result,assist) : showingTiers ? `<div class="training-grid awaken">
        <section>
          <div class="training-head"><div class="rank-picture"><img src="${getPortraitUrl(id) || "./assets/portraits/" + id + ".png"}" alt="">${renderQualityFrameSvg(h.stars)}</div>
            <div><h2>${h.name} · ${tier} 阶</h2><b>${"◆".repeat(tier)}</b>${"◇".repeat(cap-tier)}<br>持有碎片 ${shards}</div></div>
          <p>每阶成长 +10%，追溯已升等级，另赠一级基础成长。</p>
          <div class="training-stats">${Object.entries(STATS).map(([k,name]) =>
            `<div>${name} <strong>${h.stats[k]}</strong> <small>${cost ? "+" + delta(k,next.stats[k]-current.stats[k]) : "满阶"}</small></div>`).join("")}</div>
          <h2>${icon(h.skill)}${h.skill.name} · ${cost ? "下一阶" : "已满阶"}</h2>
          <p>${next.skill.description}</p>
        </section>
        <section>
          <h2>觉醒之路</h2>
          ${AWAKEN_COSTS[h.stars].map((n,i) => `<div class="tier-row ${i===tier?"upcoming":""}"><b>${i+1}阶</b><span>${effects[i+1]}</span><small>${i<tier?"已达成":n+" 碎片"}</small></div>`).join("")}
          <button data-up="tier" ${available ? "" : "disabled"}>${cost ? (available ? "确认觉醒" : "碎片不足") + " · " + h.name + "碎片 " + shards + " / " + cost : "已达最高阶"}</button>
        </section>
      </div>` : slot ? equipmentView(data, h, slot) : `<div class="training-grid">
        <section>
          <div class="training-head"><div class="rank-picture"><img src="${getPortraitUrl(id) || "./assets/portraits/" + id + ".png"}" alt="${h.name}">${renderQualityFrameSvg(h.stars)}</div>
            <div><h2>${h.name}${tier ? " · " + tier + "阶" : ""}</h2>等级 ${rank.level} / ${LIMIT.level}</div></div>
          <div class="training-stats">${Object.entries(STATS).map(([k, name], i) =>
            `<div>${name} <strong>${h.stats[k]}</strong> <small>${rank.level < LIMIT.level ? "+" + delta(k,Math.round(h.growth[i]*rank.level)-Math.round(h.growth[i]*(rank.level-1))) : "满级"}</small></div>`).join("")}</div>
          ${!preview && bonds.length ? `<button data-bonds>武将缘分 · ${bonds.filter(b=>b.active).length} / ${bonds.length}</button>` : ""}
          ${preview ? "" : `<button data-awaken>武将觉醒 · ${tier}/${cap} 阶　${cost ? shards + "/" + cost : "已满阶"}</button>`}
          ${button("level", "升一级", "经验卷")}
        </section>
        <section>
          <h2>${icon(h.skill)}${h.skill.name} <small>技能 ${rank.skill} / ${LIMIT.skill}</small></h2>
          <p>${h.skill.description}</p>
          ${nextSkill ? `<p class="training-next">下一级 · ${nextSkill.description}</p>` : ""}
          ${button("skill", "研习技能", "兵书")}
        </section>
      </div>`}
      <footer role="status">${message || (showingBonds ? "首发、后备、副将和助战均算同阵，多人缘分须全部搭档同时在场。装备须本人穿戴。未实装目标只展示、不激活。缘分只提升本人属性，副将仅提供技能，助战不进入战斗。" : showingTiers ? "仅消耗本武将碎片。主将获得属性与技能提升，副将提供升阶后的技能。" : slot ? "仅主将四维参与战斗。换装保留等级，转入会卸下原主人的装备。" : "四维包含装备与缘分加成。战斗胜利可获得银两、经验卷、兵书和装备材料。")}</footer>`;
    if (preview) {
      panel.querySelector("select").disabled = true;
      panel.querySelectorAll("header button").forEach(b => b.hidden = true);
      panel.querySelector("footer").textContent = "卢植　「点亮框中的升级按钮，用经验卷助我提升实力。」";
    }
  }
  if (onGuide) panel.oncancel = e => e.preventDefault();
  panel.onchange = e => { id = e.target.value; render(); panel.querySelector("select").focus(); };
  panel.onclick = e => {
    const button = e.target.closest("button");
    if (!button || button.disabled) return;
    if (button.hasAttribute("data-guide-up") && onGuide) {
      button.disabled = true;
      panel.close();
      onGuide();
      return;
    }
    if (button.hasAttribute("data-close")) return panel.close();
    if (button.hasAttribute("data-bonds") || (showingBonds && button.hasAttribute("data-gear"))) {
      showingBonds = !showingBonds;
      render();
      panel.scrollTop = 0;
      return;
    }
    if (button.hasAttribute("data-awaken") || (showingTiers && button.hasAttribute("data-gear"))) {
      showingTiers = !showingTiers;
      render();
      panel.scrollTop = 0;
      return;
    }
    if (button.hasAttribute("data-gear") || button.dataset.slot) {
      slot = button.dataset.slot || (slot ? null : "weapon");
      render();
      panel.scrollTop = 0;
      panel.querySelector(button.dataset.slot ? '[data-slot="' + slot + '"]' : '[data-gear]').focus();
      return;
    }
    const { up: type, item } = button.dataset;
    if (!type) return;
    const scroll = panel.scrollTop;
    button.disabled = true;
    after(change(id, type, item), msg => {
      if (!panel.isConnected) return;
      render(msg);
      panel.scrollTop = scroll;
      panel.querySelector('[data-up="' + type + '"]' + (item ? '[data-item="' + item + '"]' : ''))?.focus({ preventScroll: true });
    });
  };
  render();
  panel.showModal();
}

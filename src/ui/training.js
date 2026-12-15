import { icon } from "./icons.js";
import { equipmentView } from "./equipment.js";
import { renderQualityFrameSvg } from "./portraits.js";
import { HEROES } from "../core/heroes.js";
import { STATS, LIMIT, trainedHero, trainingMap, quote, trainLuzhi } from "../core/training.js";

export function openTraining(id, getData, change, initialSlot = null, onGuide = null) {
  let slot = initialSlot;
  const panel = document.createElement("dialog");
  panel.className = "training";
  panel.setAttribute("aria-label", "武将养成");
  document.body.append(panel);
  panel.addEventListener("close", () => panel.remove());
  function render(message = "") {
    const data = getData();
    const rank = data.ranks[id];
    const preview = onGuide ? trainLuzhi(data) : null;
    const h = trainingMap(data)[id];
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
        `<option value="${x.id}" ${id === x.id ? "selected" : ""}>${x.name} · ${x.stars}星</option>`).join("")}</select>
        <span>银两 <b>${data.silver}</b> ${slot ? "" : `　经验卷 <b>${data.scrolls}</b>　兵书 <b>${data.books}</b>`}</span>
        <button data-gear>${slot ? "返回养成" : "装备"}</button>
        <button data-close aria-label="关闭养成">×</button></header>
      ${slot ? equipmentView(data, h, slot) : `<div class="training-grid">
        <section>
          <div class="training-head"><div class="rank-picture"><img src="./assets/portraits/${id}.png" alt="${h.name}">${renderQualityFrameSvg(h.stars)}</div>
            <div><h2>${h.name}</h2>等级 ${rank.level} / ${LIMIT.level}</div></div>
          <div class="training-stats">${Object.entries(STATS).map(([k, name], i) =>
            `<div>${name} <strong>${h.stats[k]}</strong> <small>${rank.level < LIMIT.level ? "+" + h.growth[i] : "满级"}</small></div>`).join("")}</div>
          ${button("level", "升一级", "经验卷")}
        </section>
        <section>
          <h2>${icon(h.skill)}${h.skill.name} <small>技能 ${rank.skill} / ${LIMIT.skill}</small></h2>
          <p>${h.skill.description}</p>
          ${nextSkill ? `<p class="training-next">下一级 · ${nextSkill.description}</p>` : ""}
          ${button("skill", "研习技能", "兵书")}
        </section>
      </div>`}
      <footer role="status">${message || (slot ? "仅主将四维参与战斗。换装保留等级，转入会卸下原主人的装备。" : "四维包含装备加成。战斗胜利可获得银两、经验卷、兵书和装备材料。")}</footer>`;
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
    render(change(id, type, item));
    panel.scrollTop = scroll;
    panel.querySelector('[data-up="' + type + '"]' + (item ? '[data-item="' + item + '"]' : '')).focus({ preventScroll: true });
  };
  render();
  panel.showModal();
}

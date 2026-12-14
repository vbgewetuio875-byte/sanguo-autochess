import { renderQualityFrameSvg } from "./portraits.js";
import { HEROES } from "../core/heroes.js";
import { STATS, LIMIT, trainedHero, quote } from "../core/training.js";

export function openTraining(id, getData, change) {
  const panel = document.createElement("dialog");
  panel.className = "training";
  panel.setAttribute("aria-label", "武将养成");
  document.body.append(panel);
  panel.addEventListener("close", () => panel.remove());
  function render(message = "") {
    const data = getData();
    const rank = data.ranks[id];
    const h = trainedHero(id, rank);
    const nextSkill = rank.skill < LIMIT.skill
      ? trainedHero(id, { ...rank, skill: rank.skill + 1 }).skill : null;
    function button(type, label, currency) {
      const { cost, max, available } = quote(data, id, type);
      const text = max ? "已满级" : available ? label + " · " + currency + " ×" + cost : currency + "不足 · 需 " + cost;
      return `<button data-up="${type}" ${available ? "" : "disabled"}>${text}</button>`;
    }
    panel.innerHTML = `
      <header><select aria-label="选择养成武将">${HEROES.map(x =>
        `<option value="${x.id}" ${id === x.id ? "selected" : ""}>${x.name} · ${x.stars}星</option>`).join("")}</select>
        <span>经验卷 <b>${data.scrolls}</b>　兵书 <b>${data.books}</b></span>
        <button data-close aria-label="关闭养成">×</button></header>
      <div class="training-grid">
        <section>
          <div class="training-head"><div class="rank-picture"><img src="./assets/portraits/${id}.png" alt="${h.name}">${renderQualityFrameSvg(h.stars)}</div>
            <div><h2>${h.name}</h2>等级 ${rank.level} / ${LIMIT.level}</div></div>
          <div class="training-stats">${Object.entries(STATS).map(([k, name], i) =>
            `<div>${name} <strong>${h.stats[k]}</strong> <small>${rank.level < LIMIT.level ? "+" + h.growth[i] : "满级"}</small></div>`).join("")}</div>
          ${button("level", "升一级", "经验卷")}
        </section>
        <section>
          <h2>${h.skill.name} <small>技能 ${rank.skill} / ${LIMIT.skill}</small></h2>
          <p>${h.skill.description}</p>
          ${nextSkill ? `<p class="training-next">下一级 · ${nextSkill.description}</p>` : ""}
          ${button("skill", "研习技能", "兵书")}
        </section>
      </div>
      <footer role="status">${message || "主将提供四维，主副将均可提供技能。完整打完一场可得经验卷与兵书。"}</footer>`;
  }
  panel.onchange = e => { id = e.target.value; render(); panel.querySelector("select").focus(); };
  panel.onclick = e => {
    if (e.target.hasAttribute("data-close")) panel.close();
    const type = e.target.dataset.up;
    if (!type) return;
    const scroll = panel.scrollTop;
    render(change(id, type));
    panel.scrollTop = scroll;
    panel.querySelector('[data-up="' + type + '"]').focus({ preventScroll: true });
  };
  render();
  panel.showModal();
}

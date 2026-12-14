import { HEROES } from "../core/heroes.js";
import { PRICES } from "../core/recruit.js";
import { renderQualityFrameSvg } from "./portraits.js";

export function openRecruit(getData, choose) {
  const d = document.createElement("dialog");
  d.className = "training recruits";
  d.setAttribute("aria-label", "自选招募");
  document.body.append(d);
  let currency = "silver";
  function tick() {
    if (!d.querySelector("[data-method]")) {
      d.querySelector("footer").textContent = "";
      return;
    }
    const left = Math.max(0, Math.ceil((getData().freeAt - Date.now()) / 1000));
    const clock = [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60]
      .map(n => String(n).padStart(2, "0")).join(":");
    d.querySelector("footer").textContent = left ? "下次免费自选 " + clock : "元宝页可免费自选 · 使用后 24 小时恢复";
    for (const b of d.querySelectorAll("[data-method=free]")) b.disabled = left > 0;
  }
  function render(message = "") {
    const data = getData();
    const pool = HEROES.filter(h => PRICES[currency][h.stars]).sort((a,b) =>
      Number(data.owned.includes(a.id)) - Number(data.owned.includes(b.id)) || b.stars - a.stars);
    d.innerHTML = `<header><h2>自选招募</h2>
      <span>元宝 <b>${data.yuanbao}</b>　银两 <b>${data.silver}</b></span>
      <button data-close aria-label="关闭招募">×</button></header>
      <nav><button data-pay="silver" aria-pressed="${currency === "silver"}">银两 · 3–4 星</button>
      <button data-pay="yuanbao" aria-pressed="${currency === "yuanbao"}">元宝 · 3–5 星</button></nav>
      <p role="status">${message || (pool.every(h => data.owned.includes(h.id)) ? "当前名单已全部拥有，无需重复招募。" : "选择指定武将加入队伍。")}</p>
      <footer></footer>
      <div class="hire-list">${pool.map(h => {
        const cost = PRICES[currency][h.stars];
        const owned = data.owned.includes(h.id);
        return `<article data-hero="${h.id}">
          <div class="rank-picture"><img src="./assets/portraits/${h.id}.png" alt="${h.name}">${renderQualityFrameSvg(h.stars)}</div>
          <strong>${h.name} · ${h.faction}</strong><small>${h.skill.name} · ${cost} ${currency === "silver" ? "银两" : "元宝"}</small>
          ${owned ? "<span>已拥有</span>" : `<button data-method="${currency}" ${data[currency] < cost ? "disabled" : ""}>${data[currency] < cost ? "余额不足" : "招募"}</button>
          ${currency === "yuanbao" ? '<button data-method="free">免费自选</button>' : ""}`}
        </article>`;
      }).join("")}</div>`;
    tick();
  }
  d.onclick = e => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    if (b.hasAttribute("data-close")) return d.close();
    if (b.dataset.pay) { currency = b.dataset.pay; render(); }
    else if (b.dataset.method) render(choose(b.closest("article").dataset.hero, b.dataset.method));
  };
  render();
  const timer = setInterval(tick, 1000);
  d.onclose = () => { clearInterval(timer); d.remove(); };
  d.showModal();
}

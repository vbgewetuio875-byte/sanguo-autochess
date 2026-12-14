import { HEROES, HERO_MAP } from "../core/heroes.js";
import { POOLS, SHARDS } from "../core/recruit.js";
import { renderQualityFrameSvg } from "./portraits.js";

export function openRecruit(getData, choose) {
  const d = document.createElement("dialog");
  d.className = "training recruits";
  d.setAttribute("aria-label", "武将招募");
  document.body.append(d);
  let currency = "yuanbao";

  function tick() {
    const button = d.querySelector("[data-method=free]");
    if (!button) return;
    const left = Math.max(0, Math.ceil((getData().freeAt - Date.now()) / 1000));
    const clock = [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60]
      .map(n => String(n).padStart(2, "0")).join(":");
    button.disabled = left > 0;
    button.textContent = left ? "免费 " + clock : "免费单抽";
  }

  function render(result) {
    const data = getData();
    const gold = currency === "yuanbao";
    const pool = POOLS[currency];
    const rates = Object.entries(pool.rates).map(([s, p]) => s + "星 " + p + "%").join("　");
    const cards = result?.draws ?? HEROES.filter(h => pool.rates[h.stars]).sort((a,b) => b.stars - a.stars);
    d.innerHTML = `<header><h2>武将招募</h2>
      <span>元宝 <b>${data.yuanbao}</b>　银两 <b>${data.silver}</b></span>
      <button data-close aria-label="关闭招募">×</button></header>
      <nav><button data-pay="silver" aria-pressed="${!gold}">银两招募</button>
      <button data-pay="yuanbao" aria-pressed="${gold}">元宝招募</button></nav>
      <p>基础概率　${rates}　<small>同星等概率</small></p>
      ${gold ? `<p>四星保底 <b>${data.pity4}/10</b>　五星保底 <b>${data.pity5}/80</b>　抽中对应星级重置</p>
        <footer>免费单抽每 24 小时恢复一次，计入保底。两档同抽到期时，四星提前一抽。</footer>` : ""}
      <div class="hire-actions">
        ${gold ? '<button data-method="free"></button>' : ""}
        <button data-method="${currency}" ${data[currency] < pool.price ? "disabled" : ""}>单抽 · ${pool.price} ${gold ? "元宝" : "银两"}</button>
        ${gold ? `<button data-method="yuanbao" data-ten ${data.yuanbao < pool.ten ? "disabled" : ""}>十连 · ${pool.ten} 元宝</button>` : ""}
      </div>
      <p role="status">${result ? `<b>本次招募</b>　${result.saved ? "" : "存档失败，仅本次会话有效"} <button data-list>查看奖池</button>` :
        "奖池一览 · 重复武将自动分解为 " + SHARDS + " 个对应碎片"}</p>
      <div class="hire-list">${cards.map(({id, duplicate}) => {
        const h = HERO_MAP[id];
        const label = result ? (duplicate ? "碎片 +" + SHARDS : "新武将") :
          (data.owned.includes(id) ? "已拥有" : "未获得");
        return `<article data-hero="${id}">
          <div class="rank-picture"><img src="./assets/portraits/${id}.png" alt="${h.name}">${renderQualityFrameSvg(h.stars)}</div>
          <strong>${h.name} · ${h.stars}星</strong><small>${label}</small>
          <span>持有碎片 ${data.shards[id]}</span></article>`;
      }).join("")}</div>`;
    tick();
    d.scrollTop = 0;
  }

  d.onclick = e => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    if (b.hasAttribute("data-close")) return d.close();
    if (b.dataset.pay) currency = b.dataset.pay;
    if (b.dataset.method) render(choose(b.dataset.method, b.hasAttribute("data-ten") ? 10 : 1));
    else render();
  };
  render();
  const timer = setInterval(tick, 1000);
  d.onclose = () => { clearInterval(timer); d.remove(); };
  d.showModal();
}

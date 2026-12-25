import { HEROES, HERO_MAP } from "../core/heroes.js";
import { POOLS, SHARDS } from "../core/recruit.js";
import { renderQualityFrameSvg } from "./portraits.js";
import { after } from "../api/client.js";

export function openRecruit(getData, choose, afterGuide, getNow = () => Date.now()) {
  const d = document.createElement("dialog");
  d.className = "recruits";
  d.setAttribute("aria-label", "武将招募");
  document.body.append(d);
  let currency = "yuanbao";

  function tick() {
    const button = d.querySelector("[data-method=free]");
    if (!button) return;
    const left = Math.max(0, Math.ceil((getData().freeAt - getNow()) / 1000));
    const clock = [Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60]
      .map(n => String(n).padStart(2, "0")).join(":");
    button.disabled = left > 0;
    button.textContent = left ? "免费 " + clock : "免费单抽";
  }

  function cards(entries, result) {
    const data = getData();
    return entries.map(({ id, duplicate }) => {
      const h = HERO_MAP[id];
      const label = result ? (duplicate ? "碎片 +" + SHARDS : "新武将") :
        (data.owned.includes(id) ? "已拥有" : "未获得");
      return `<article data-hero="${id}">
        <div class="rank-picture"><img src="./assets/portraits/${id}.png" alt="">${renderQualityFrameSvg(h.stars)}</div>
        <strong>${h.name} · ${h.stars}星</strong><small>${label}</small>
        <span>持有碎片 ${data.shards[id]}</span></article>`;
    }).join("");
  }

  function showDetails(result, opener) {
    const gold = currency === "yuanbao";
    const pool = POOLS[currency];
    const entries = result?.draws ?? HEROES.filter(h => pool.rates[h.stars]).sort((a,b) => b.stars - a.stars);
    const panel = document.createElement("dialog");
    panel.className = "hire-details";
    panel.setAttribute("aria-label", result ? "本次招募" : "招募说明");
    panel.innerHTML = `<header><h2>${result ? "本次招募" : "招募说明 · " + (gold ? "元宝" : "银两")}</h2>
      <button aria-label="关闭" autofocus>×</button></header>
      <div class="hire-scroll">
      ${result ? (result.saved ? "" : '<p role="alert">存档失败，仅本次会话有效</p>') : `
        <h3>基础概率 <small>同星等概率</small></h3>
        <div class="hire-rates">${Object.entries(pool.rates).map(([s, p]) => `<span>${s}星 <b>${p}%</b></span>`).join("")}</div>
        ${gold ? `<p>免费单抽每 24 小时恢复一次，计入保底。累计 10 抽必出四星，80 抽必出五星，提前抽中对应星级即重置该计数。两档同抽到期时，四星提前一抽。</p>` : ""}
        <p>重复武将自动分解为 ${SHARDS} 个对应武将碎片。</p>
        <h3>奖池一览 <small>共 ${entries.length} 位</small></h3>`}
      <div class="hire-list">${cards(entries, result)}</div></div>`;
    d.append(panel);
    panel.querySelector("button").onclick = () => panel.close();
    panel.onclose = () => { panel.remove(); opener?.focus(); };
    panel.showModal();
  }

  function render() {
    const data = getData();
    const gold = currency === "yuanbao";
    const pool = POOLS[currency];
    const heroes = gold ? ["guanyu", "zhouyu"] : ["yellowchief", "luzhi"];
    d.innerHTML = `<header>
      <button data-close aria-label="返回">‹</button><h2>武将招募</h2>
      <div class="hire-wallet">银两 <b>${data.silver}</b>　元宝 <b>${data.yuanbao}</b></div>
      <button data-info>招募说明</button></header>
      <div class="hire-scene" aria-hidden="true">${heroes.map(id => `<img src="./assets/story/${id}-full.png" alt="">`).join("")}</div>
      <nav aria-label="招募方式">
        <button data-pay="yuanbao" aria-pressed="${gold}">元宝招募</button>
        <button data-pay="silver" aria-pressed="${!gold}">银两招募</button>
      </nav>
      <footer>
        ${gold ? `<div class="hire-pity">四星保底 <b>${data.pity4}/10</b>　五星保底 <b>${data.pity5}/80</b></div>` : ""}
        <div class="hire-actions">
          ${gold ? '<button data-method="free"></button>' : ""}
          <button data-method="${currency}" ${data[currency] < pool.price ? "disabled" : ""}>招募一次<small>${pool.price} ${gold ? "元宝" : "银两"}</small></button>
          ${gold ? `<button data-method="yuanbao" data-ten ${data.yuanbao < pool.ten ? "disabled" : ""}>招募十次<small>${pool.ten} 元宝</small></button>` : ""}
        </div>
      </footer>`;
    tick();
  }

  d.onclick = e => {
    const b = e.target.closest("button");
    if (!b || b.disabled || b.closest("dialog") !== d) return;
    if (b.hasAttribute("data-close")) return d.close();
    if (b.hasAttribute("data-info")) return showDetails(null, b);
    if (b.dataset.pay) {
      currency = b.dataset.pay;
      render();
      d.querySelector("[aria-pressed=true]").focus();
    }
    if (b.dataset.method) {
      b.disabled = true;
      after(choose(b.dataset.method, b.hasAttribute("data-ten") ? 10 : 1), result => {
        if (!d.isConnected) return;
        render();
        if (result) showDetails(result, d.querySelector("[aria-pressed=true]"));
      });
    }
  };
  render();
  if (afterGuide) {
    d.oncancel = e => e.preventDefault();
    d.querySelector("nav").remove();
    d.querySelector("header").querySelectorAll("button").forEach(b => b.remove());
    d.querySelector("footer").innerHTML = `<div class="hire-pity">诸葛亮赠予 · 不消耗免费次数，不计入保底</div>
      <div class="hire-actions"><button data-guide-draw class="guide-target">招募一次<small>序章专属 · 赠送</small></button></div>`;
    d.onclick = e => {
      const button = e.target.closest("[data-guide-draw]");
      if (!button || button.disabled) return;
      button.disabled = true;
      after(choose("guide", 1), result => {
        if (!d.isConnected || !result) { button.disabled = false; return; }
        d.querySelector(".hire-scene").innerHTML = '<img src="./assets/story/luzhi-full.png" alt="卢植">';
        d.querySelector("footer").innerHTML = '<div class="hire-pity">获得四星武将 · 卢植</div>';
        afterGuide(() => d.close(), result.saved);
      });
    };
    d.onclose = () => d.remove();
    d.showModal();
    return;
  }
  const timer = setInterval(tick, 1000);
  d.onclose = () => { clearInterval(timer); d.remove(); };
  d.showModal();
}

import { meter, updateMeter } from "./stamina.js";
import { staminaAt } from "../core/stamina.js";
import { staminaCost, ROUTE, HARD_ROUTE, HARD_ELITE, HARD_BOSS, HARD_RATES, remaining, unlocked, dailyLimit, ELITE, BOSS, BOSS_RATES, DROP_RATES } from "../core/stages.js";
import { getPortraitUrl } from "./portraits.js";

// 每段对白只在用户继续后推进。存档在各段之间记录进度。
export function dialogue(lines, done, reward = "", label = "继续 ›") {
  const d = document.createElement("dialog");
  d.className = "guide-talk";
  d.oncancel = e => e.preventDefault();
  document.body.append(d);
  d.innerHTML = '<img alt=""><section><strong></strong><p></p><small></small><button data-next>继续 ›</button></section>';
  const next = d.querySelector("button");
  next.textContent = label;
  let index = 0;
  function render() {
    const [name, text, image] = lines[index];
    const img = d.querySelector("img");
    img.hidden = !image;
    if (image) img.src = image === "yellow" ? "./assets/story/yellow.png" : "./assets/portraits/" + image + ".png";
    d.querySelector("strong").textContent = name;
    d.querySelector("p").textContent = text;
    d.querySelector("small").textContent = index === 0 ? reward : "";
    d.setAttribute("aria-label", name);
  }
  next.onclick = () => {
    if (++index < lines.length) return render();
    d.close();
    d.remove();
    done();
  };
  render();
  d.showModal();
}

// 直接操作游戏原按钮，避免重复实现招募和编队交互。
export function guideButton(root, selector, message, action) {
  const target = root.querySelector(selector);
  const others = [...root.querySelectorAll("button,input")].filter(el => el !== target && !el.inert);
  for (const el of others) el.inert = true;
  const hint = document.createElement("div");
  hint.className = "guide-hint";
  hint.setAttribute("role", "status");
  hint.textContent = message;
  root.append(hint);
  target.classList.add("guide-target");
  target.focus({preventScroll:true});
  function place() {
    const rect = target.getBoundingClientRect();
    hint.style.top = (rect.top > innerHeight * .45 ? rect.top - hint.offsetHeight - 14 :
      Math.min(innerHeight - hint.offsetHeight - 10, rect.bottom + 14)) + "px";
    hint.style.left = Math.max(8, Math.min(innerWidth - hint.offsetWidth - 8,
      rect.left + (rect.width - hint.offsetWidth)/2)) + "px";
  }
  place();
  window.addEventListener("resize", place);
  target.addEventListener("click", event => {
    for (const el of others) el.inert = false;
    hint.remove();
    target.classList.remove("guide-target");
    window.removeEventListener("resize", place);
    if (action) { event.stopPropagation(); action(); }
  }, { once:true, capture:true });
}

export const titles = ["陌路初逢", "追兵再至", "黄巾术士", "黄巾统领", "力士拦路", "双力守隘", "张曼成"];
export function stageTitle(key) {
  if (key === HARD_ELITE) return "困难 · 黄巾统领";
  if (key === HARD_BOSS) return "困难 · 张曼成";
  return titles[ROUTE.indexOf(key)];
}
const portraits = ["yellow_a", "yellow_b", "yellow_mage", "yellowchief", "yellow_strong", "yellow_strong", "zhangmancheng"];
const numerals = "一二三四五六七";
const lock = '<svg class="seal-lock" viewBox="0 0 24 24" aria-label="未解锁"><path d="M6 10V7a6 6 0 0 1 12 0v3h2v12H4V10zm3 0h6V7a3 3 0 0 0-6 0zm2 4v5h2v-5z" fill="currentColor"/></svg>';

export function stageMenu({ data, today, ready, enter, close }) {
  const d = document.createElement("dialog");
  d.className = "chronicle";
  const guidedIndex = data.guide === "fourth" ? 3 : data.guide === "third" ? 2 : 1;
  const guide = ready && ["story", "third", "fourth"].includes(data.guide);
  const canHard = unlocked(data,HARD_ELITE);
  let hard = false;
  let map = false;
  document.body.append(d);
  function render() {
    const keys = hard ? HARD_ROUTE : ROUTE;
    const progress = "通关 " + keys.filter(k => data.stages[k]?.cleared).length + " / " + keys.length;
    d.classList.toggle("road-map", map);
    d.classList.toggle("hard-map", hard);
    d.setAttribute("aria-label", map ? (hard ? "困难 · 初临三国" : "序章 · 初临三国") : "剧情模式");
    d.innerHTML = `<header><button data-back ${guide ? "hidden" : ""}>${map ? "‹ 章节" : "‹ 首页"}</button>
      <h2>${map ? (hard ? "困难 · 初临三国" : "序章 · 初临三国") : "剧情模式"}</h2>
      <div class="stage-resources">${meter}${map ? `<small>${progress} · 每次 ${staminaCost(keys[0])} 体力</small>` : ""}</div></header>
      ${map ? (hard ? hardMap() : route()) : `<div class="volumes">
        <button class="volume" data-volume="0"><small>序章</small><b>初临三国</b><span>${progress}</span></button>
        <button class="volume" data-volume="1" disabled><small>第一章</small><b>黄巾之乱</b><span>${lock}未开放</span></button>
      </div>`}
      <footer role="status">${guide ? (map ? (guidedIndex === 3 ? "卢植　「随我迎战黄巾统领！」" : guidedIndex === 2 ? "卢植　「准备妥当了，随我去第三关！」" : "卢植　「追兵来了，快进入第二关！」") : "请选择序章「初临三国」") :
        map ? `<button data-mode ${canHard ? "" : "disabled"}>${hard ? "返回普通" : canHard ? "困难模式" : "通关解锁困难"}</button><button data-loot>次数与掉落说明　ⓘ</button>` : "选择章节"}</footer>`;
    updateMeter(d,data);
    if (guide) d.querySelector(map ? `[data-stage="${guidedIndex}"]` : "[data-volume]").classList.add("guide-target");
  }
  function hardMap() {
    return `<div class="hard-road">${HARD_ROUTE.map((key,i) => {
      const done = data.stages[key]?.cleared;
      const left = remaining(data,key,today());
      return `<button class="challenge" data-stage="${i}">
        <small>${i ? "首领" : "精英"}</small>
        <img src="${getPortraitUrl(i ? "zhangmancheng" : "yellowchief")}" alt="">
        <b>${i ? "张曼成" : "黄巾统领"}</b>
        <span>${done ? "✓ 已通关" : "首通 50 元宝"}</span>
        <strong>今日剩余 ${left} / ${dailyLimit(key)}</strong>
      </button>`;
    }).join("")}</div>`;
  }
  function route() {
    return `<div class="journey">
      <svg class="trail" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M8 59 L22 24 L36 59 L50 24 L64 59 L78 24 L92 59" vector-effect="non-scaling-stroke"/>
        <path class="tall-trail" d="M17 79 H83 V46 H17 L50 13" vector-effect="non-scaling-stroke"/>
      </svg>
      ${ROUTE.map((key,i) => {
        const done = data.stages[key]?.cleared;
        const locked = !unlocked(data,key);
        return `<button data-stage="${i}" ${i === 0 ? "data-first" : i === 1 ? "data-second" : ""}
          class="checkpoint ${locked ? "locked" : done ? "won" : "next"}"
          ${guide && i !== guidedIndex ? "disabled" : ""} aria-label="第${numerals[i]}关 ${titles[i]}${locked ? " 未解锁" : ""}">
          <span class="enemy-face"><img src="${getPortraitUrl(portraits[i])}" alt="${["黄巾兵","黄巾兵","黄巾术士","黄巾统领","黄巾力士","黄巾力士","张曼成"][i]}">
            ${locked ? lock : done ? '<i>✓</i>' : ""}${key === ELITE ? "<em>精英</em>" : key === BOSS ? "<em class=chief>首领</em>" : ""}</span>
          <b>第${numerals[i]}关</b><small>${titles[i]}</small><small class="attempts">${remaining(data,key,today())} / ${dailyLimit(key)}</small></button>`;
      }).join("")}</div>`;
  }
  function back() {
    if (guide) return;
    if (map) { hard = false; map = false; render(); }
    else { d.close(); close(); }
  }
  d.oncancel = e => { e.preventDefault(); back(); };
  const timer = setInterval(() => {
    updateMeter(d,data);
    const hint = d.querySelector("[data-loot]");
    if (hint?.textContent.startsWith("体力不足") &&
        staminaAt(data.stamina,Date.now()).value >= staminaCost(hard ? HARD_ELITE : ELITE)) {
      hint.textContent = "次数与掉落说明　ⓘ";
    }
  },1000);
  d.onclose = () => { clearInterval(timer); d.remove(); };
  d.onclick = e => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    if (b.hasAttribute("data-mode") && canHard) { hard = !hard; render(); return; }
    if (b.hasAttribute("data-loot")) {
      const info = document.createElement("dialog");
      info.className = "training guide-stages";
      info.innerHTML = `<header><h2>每日挑战与掉落</h2><button aria-label="关闭">×</button></header>
        <p>普通关每日各 99 次，精英关各 10 次，首领关各 5 次。北京时间零点刷新，开战扣次，重播不扣次。</p>
        <p>第四关胜利有 ${DROP_RATES.bronze}% 概率获得铜装、${DROP_RATES.silver}% 概率获得银装，至多一件。同名装备可重复获得，背包最多存放 50 件，满时需先清理。</p>
        <p>另有 ${DROP_RATES.shard}% 概率获得三星黄巾统领碎片 ×1，可与装备同时掉落。</p>
        <p>第七关首通奖励 100 元宝。每次获胜有 ${BOSS_RATES.bronze}% 概率掉落铜装、${BOSS_RATES.silver}% 概率掉落银装，另有 ${BOSS_RATES.shard}% 概率获得随机三星武将碎片 ×1。</p>`;
      if (hard) info.innerHTML = `<header><h2>困难模式 · 掉落</h2><button aria-label="关闭">×</button></header>
        <p>每关每天 3 次，北京时间零点刷新。开战扣次，重播不扣次。无剧情、无援军，每关首通 50 元宝。</p>
        <p>胜利时铜装 ${HARD_RATES.bronze}%、银装 ${HARD_RATES.silver}%，至多一件。另有 ${HARD_RATES.goldFragment}% 概率获得金装碎片 ×1。</p>
        <p>精英关另有 ${HARD_RATES.chief}% 概率获得黄巾统领碎片 ×1，首领关另有 ${HARD_RATES.zhang}% 概率获得张曼成碎片 ×1。装备和两种碎片可同时掉落。</p>
        <p>在背包的材料页，15 个金装碎片可合成一件随机金装，20 个彩装碎片可合成一件随机彩装。</p>`;
      info.insertAdjacentHTML("beforeend",`<p>每次消耗 ${staminaCost(hard ? HARD_ELITE : ELITE)} 点体力，每 2 分钟恢复 1 点。失败、平局或退出返还体力，次数不退。</p>`);
      d.append(info);
      info.querySelector("button").onclick = () => info.close();
      info.onclose = () => info.remove();
      info.showModal();
      return;
    }
    if (b.closest("dialog") !== d) return;
    if (b.hasAttribute("data-back")) return back();
    if (b.dataset.volume === "0") { map = true; render(); return; }
    const i = Number(b.dataset.stage);
    const key = (hard ? HARD_ROUTE : ROUTE)[i];
    const hint = d.querySelector("[data-loot]") || d.querySelector("footer");
    if (!unlocked(data,key)) hint.textContent = "请先通关第" + numerals[i-1] + "关";
    else if ((hard || i) && !ready) hint.textContent = "请先编队上阵主将";
    else if (!remaining(data,key,today())) hint.textContent = "今日次数已用完　ⓘ";
    else if (staminaAt(data.stamina,Date.now()).value < staminaCost(key)) hint.textContent = "体力不足，需 " + staminaCost(key) + " 点";
    else { d.close(); enter(key); }
  };
  render();
  d.showModal();
}

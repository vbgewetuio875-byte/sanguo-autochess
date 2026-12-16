import { meter, updateMeter } from "./stamina.js";
import { staminaAt } from "../core/stamina.js";
import {
  staminaCost, ROUTE, HARD_ROUTE, HARD_ELITE, HARD_BOSS, HARD_RATES,
  CH1_ROUTE, CH1_ELITE_1, CH1_ELITE_2, CH1_BOSS,
  CH1_HARD_ROUTE, CH1_HARD_ELITE_1, CH1_HARD_ELITE_2, CH1_HARD_BOSS, CH1_HARD_RATES,
  remaining, unlocked, dailyLimit, ELITE, BOSS, BOSS_RATES, DROP_RATES, isElite, isBoss
} from "../core/stages.js";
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
export const ch1Titles = ["官军会师", "颍川烽火", "长社破围", "广宗外营", "符阵迷雾", "下曲阳道", "地公法坛", "天公亲卫", "广宗决战"];
export function chapterName(key) {
  return CH1_ROUTE.includes(key) || CH1_HARD_ROUTE.includes(key) ? "黄巾之乱" : "初临三国";
}
export function stageTitle(key) {
  if (key === HARD_ELITE) return "困难 · 黄巾统领";
  if (key === HARD_BOSS) return "困难 · 张曼成";
  if (key === CH1_HARD_ELITE_1) return "困难 · 张梁";
  if (key === CH1_HARD_ELITE_2) return "困难 · 张宝";
  if (key === CH1_HARD_BOSS) return "困难 · 张角三兄弟";
  const ch1 = CH1_ROUTE.indexOf(key);
  if (ch1 >= 0) return ch1Titles[ch1];
  return titles[ROUTE.indexOf(key)];
}
const portraits = ["yellow_a", "yellow_b", "yellow_mage", "yellowchief", "yellow_strong", "yellow_strong", "zhangmancheng"];
const ch1Portraits = ["yellow_a", "yellowchief", "yellow_strong", "zhangliang", "yellow_mage", "yellowchief", "zhangbao", "yellow_strong", "zhangjiao"];
const ch1Alts = ["黄巾前哨", "黄巾统领", "黄巾力士", "张梁", "黄巾术士", "黄巾统领", "张宝", "黄巾力士", "张角"];
const numerals = "一二三四五六七八九";
const lock = '<svg class="seal-lock" viewBox="0 0 24 24" aria-label="未解锁"><path d="M6 10V7a6 6 0 0 1 12 0v3h2v12H4V10zm3 0h6V7a3 3 0 0 0-6 0zm2 4v5h2v-5z" fill="currentColor"/></svg>';

export function stageMenu({ data, today, ready, enter, close }) {
  const d = document.createElement("dialog");
  d.className = "chronicle";
  const guidedIndex = data.guide === "fourth" ? 3 : data.guide === "third" ? 2 : 1;
  const guide = ready && ["story", "third", "fourth"].includes(data.guide);
  const ch1Unlocked = unlocked(data, CH1_ROUTE[0]);
  let volume = 0;
  let hard = false;
  let map = false;
  document.body.append(d);
  const activeRoute = () => volume === 1 ? (hard ? CH1_HARD_ROUTE : CH1_ROUTE) : (hard ? HARD_ROUTE : ROUTE);
  const canHardFor = () => unlocked(data, volume === 1 ? CH1_HARD_ELITE_1 : HARD_ELITE);
  function render() {
    const keys = activeRoute();
    const canHard = canHardFor();
    const chLabel = volume === 1 ? (hard ? "困难 · 黄巾之乱" : "第一章 · 黄巾之乱") : (hard ? "困难 · 初临三国" : "序章 · 初临三国");
    const progress = "通关 " + keys.filter(k => data.stages[k]?.cleared).length + " / " + keys.length;
    const p0Progress = "通关 " + ROUTE.filter(k => data.stages[k]?.cleared).length + " / " + ROUTE.length;
    const p1Progress = "通关 " + CH1_ROUTE.filter(k => data.stages[k]?.cleared).length + " / " + CH1_ROUTE.length;
    d.classList.toggle("road-map", map);
    d.classList.toggle("guangzong", map && volume === 1);
    d.classList.toggle("hard-map", hard);
    d.setAttribute("aria-label", map ? chLabel : "剧情模式");
    d.innerHTML = `<header><button data-back ${guide ? "hidden" : ""}>${map ? "‹ 章节" : "‹ 首页"}</button>
      <h2>${map ? chLabel : "剧情模式"}</h2>
      <div class="stage-resources">${meter}${map ? `<small>${progress} · 每次 ${staminaCost(keys[0])} 体力</small>` : ""}</div></header>
      ${map ? (hard ? hardMap() : route()) : `<div class="volumes">
        <button class="volume" data-volume="0"><small>序章</small><b>初临三国</b><span>${p0Progress}</span></button>
        <button class="volume" data-volume="1" ${ch1Unlocked ? "" : "disabled"}><small>第一章</small><b>黄巾之乱</b><span>${ch1Unlocked ? p1Progress : lock + "通关序章解锁"}</span></button>
        <button class="volume" data-volume="2" disabled><small>第二章</small><b>汉室倾颓</b><span>${lock}敬请期待</span></button>
      </div>`}
      <footer role="status">${guide ? (map ? (guidedIndex === 3 ? "卢植　「随我迎战黄巾统领！」" : guidedIndex === 2 ? "卢植　「准备妥当了，随我去第三关！」" : "卢植　「追兵来了，快进入第二关！」") : "请选择序章「初临三国」") :
        map ? `<button data-mode ${canHard ? "" : "disabled"}>${hard ? "返回普通" : canHard ? "困难模式" : "通关解锁困难"}</button><button data-loot>次数与掉落说明　ⓘ</button>` : "选择章节"}</footer>`;
    updateMeter(d,data);
    if (guide) d.querySelector(map ? `[data-stage="${guidedIndex}"]` : "[data-volume]").classList.add("guide-target");
  }
  function hardMap() {
    const cards = volume === 1
      ? [
          { key: CH1_HARD_ELITE_1, role: "精英", portrait: "zhangliang", name: "张梁" },
          { key: CH1_HARD_ELITE_2, role: "精英", portrait: "zhangbao", name: "张宝" },
          { key: CH1_HARD_BOSS, role: "首领", portrait: "zhangjiao", name: "张角三兄弟" }
        ]
      : [
          { key: HARD_ELITE, role: "精英", portrait: "yellowchief", name: "黄巾统领" },
          { key: HARD_BOSS, role: "首领", portrait: "zhangmancheng", name: "张曼成" }
        ];
    return `<div class="hard-road ${volume === 1 ? "ch1-hard" : ""}">${cards.map((c,i) => {
      const done = data.stages[c.key]?.cleared;
      const left = remaining(data,c.key,today());
      return `<button class="challenge" data-stage="${i}">
        <small>${c.role}</small>
        <img src="${getPortraitUrl(c.portrait)}" alt="">
        <b>${c.name}</b>
        <span>${done ? "✓ 已通关" : "首通 50 元宝"}</span>
        <strong>今日剩余 ${left} / ${dailyLimit(c.key)}</strong>
      </button>`;
    }).join("")}</div>`;
  }
  function route() {
    const isCh1 = volume === 1;
    const keys = isCh1 ? CH1_ROUTE : ROUTE;
    const stageTitles = isCh1 ? ch1Titles : titles;
    const stagePortraits = isCh1 ? ch1Portraits : portraits;
    const stageAlts = isCh1 ? ch1Alts : ["黄巾兵","黄巾兵","黄巾术士","黄巾统领","黄巾力士","黄巾力士","张曼成"];
    const wideTrail = isCh1
      ? "M7 60 L17.75 24 L28.5 60 L39.25 24 L50 60 L60.75 24 L71.5 60 L82.25 24 L93 60"
      : "M8 59 L22 24 L36 59 L50 24 L64 59 L78 24 L92 59";
    const tallTrail = isCh1
      ? "M17 80 H83 V47 H17 V14 H83"
      : "M17 79 H83 V46 H17 L50 13";
    return `<div class="journey ${isCh1 ? "ch1-journey" : ""}">
      <svg class="trail" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="${wideTrail}" vector-effect="non-scaling-stroke"/>
        <path class="tall-trail" d="${tallTrail}" vector-effect="non-scaling-stroke"/>
      </svg>
      ${keys.map((key,i) => {
        const done = data.stages[key]?.cleared;
        const locked = !unlocked(data,key);
        const bossNode = isBoss(key);
        const eliteNode = isElite(key);
        return `<button data-stage="${i}" ${!isCh1 && i === 0 ? "data-first" : !isCh1 && i === 1 ? "data-second" : ""}
          class="checkpoint ${locked ? "locked" : done ? "won" : "next"}${bossNode ? " is-boss" : ""}"
          ${!isCh1 && guide && i !== guidedIndex ? "disabled" : ""} aria-label="第${numerals[i]}关 ${stageTitles[i]}${locked ? " 未解锁" : ""}">
          <span class="enemy-face"><img src="${getPortraitUrl(stagePortraits[i])}" alt="${stageAlts[i]}">
            ${locked ? lock : done ? '<i>✓</i>' : ""}${eliteNode ? "<em>精英</em>" : bossNode ? "<em class=chief>首领</em>" : ""}</span>
          <b>第${numerals[i]}关</b><small>${stageTitles[i]}</small><small class="attempts">${remaining(data,key,today())} / ${dailyLimit(key)}</small></button>`;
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
    if (b.hasAttribute("data-mode") && canHardFor()) { hard = !hard; render(); return; }
    if (b.hasAttribute("data-loot")) {
      const info = document.createElement("dialog");
      info.className = "training guide-stages";
      if (volume === 1 && hard) {
        info.innerHTML = `<header><h2>第一章困难 · 掉落</h2><button aria-label="关闭">×</button></header>
          <p>每关每天 3 次，北京时间零点刷新。开战扣次，重播不扣次。无剧情、每关首通 50 元宝。</p>
          <p>胜利时铜装 ${CH1_HARD_RATES.bronze}%、银装 ${CH1_HARD_RATES.silver}%，至多一件。另有 ${CH1_HARD_RATES.goldFragment}% 概率获得金装碎片 ×1。</p>
          <p>精英关分别有 ${CH1_HARD_RATES.eliteShard}% 概率获得张梁 / 张宝碎片 ×1，首领关另有 ${CH1_HARD_RATES.bossShard}% 概率获得五星张角碎片 ×1。</p>
          <p>在背包的材料页，15 个金装碎片可合成一件随机金装，20 个彩装碎片可合成一件随机彩装。</p>`;
      } else if (volume === 1) {
        info.innerHTML = `<header><h2>第一章 · 每日挑战与掉落</h2><button aria-label="关闭">×</button></header>
          <p>普通关每日各 99 次，精英关各 10 次，首领关各 5 次。北京时间零点刷新，开战扣次，重播不扣次。</p>
          <p>第四关（张梁）、第七关（张宝）精英关胜利有 ${DROP_RATES.bronze}% 概率获得铜装、${DROP_RATES.silver}% 概率获得银装，另有 ${DROP_RATES.shard}% 概率获得对应四星武将碎片 ×1。</p>
          <p>第九关（张角三兄弟）首通奖励 100 元宝。每次获胜有 ${BOSS_RATES.bronze}% 概率掉落铜装、${BOSS_RATES.silver}% 概率掉落银装，另有 ${BOSS_RATES.shard}% 概率获得张梁或张宝碎片 ×1。</p>`;
      } else if (hard) {
        info.innerHTML = `<header><h2>困难模式 · 掉落</h2><button aria-label="关闭">×</button></header>
          <p>每关每天 3 次，北京时间零点刷新。开战扣次，重播不扣次。无剧情、无援军，每关首通 50 元宝。</p>
          <p>胜利时铜装 ${HARD_RATES.bronze}%、银装 ${HARD_RATES.silver}%，至多一件。另有 ${HARD_RATES.goldFragment}% 概率获得金装碎片 ×1。</p>
          <p>精英关另有 ${HARD_RATES.chief}% 概率获得黄巾统领碎片 ×1，首领关另有 ${HARD_RATES.zhang}% 概率获得张曼成碎片 ×1。装备和两种碎片可同时掉落。</p>
          <p>在背包的材料页，15 个金装碎片可合成一件随机金装，20 个彩装碎片可合成一件随机彩装。</p>`;
      } else {
        info.innerHTML = `<header><h2>每日挑战与掉落</h2><button aria-label="关闭">×</button></header>
          <p>普通关每日各 99 次，精英关各 10 次，首领关各 5 次。北京时间零点刷新，开战扣次，重播不扣次。</p>
          <p>第四关胜利有 ${DROP_RATES.bronze}% 概率获得铜装、${DROP_RATES.silver}% 概率获得银装，至多一件。同名装备可重复获得，背包最多存放 50 件，满时需先清理。</p>
          <p>另有 ${DROP_RATES.shard}% 概率获得三星黄巾统领碎片 ×1，可与装备同时掉落。</p>
          <p>第七关首通奖励 100 元宝。每次获胜有 ${BOSS_RATES.bronze}% 概率掉落铜装、${BOSS_RATES.silver}% 概率掉落银装，另有 ${BOSS_RATES.shard}% 概率获得随机三星武将碎片 ×1。</p>`;
      }
      info.insertAdjacentHTML("beforeend",`<p>每次消耗 ${staminaCost(hard ? HARD_ELITE : ELITE)} 点体力，每 2 分钟恢复 1 点。失败、平局或退出返还体力，次数不退。</p>`);
      d.append(info);
      info.querySelector("button").onclick = () => info.close();
      info.onclose = () => info.remove();
      info.showModal();
      return;
    }
    if (b.closest("dialog") !== d) return;
    if (b.hasAttribute("data-back")) return back();
    if (b.dataset.volume === "0" || b.dataset.volume === "1") { volume = Number(b.dataset.volume); hard = false; map = true; render(); return; }
    const i = Number(b.dataset.stage);
    const key = activeRoute()[i];
    const hint = d.querySelector("[data-loot]") || d.querySelector("footer");
    if (!unlocked(data,key)) hint.textContent = "请先通关第" + numerals[i-1] + "关";
    else if ((hard || volume === 1 || i) && !ready) hint.textContent = "请先编队上阵主将";
    else if (!remaining(data,key,today())) hint.textContent = "今日次数已用完　ⓘ";
    else if (staminaAt(data.stamina,Date.now()).value < staminaCost(key)) hint.textContent = "体力不足，需 " + staminaCost(key) + " 点";
    else { d.close(); enter(key); }
  };
  render();
  d.showModal();
}

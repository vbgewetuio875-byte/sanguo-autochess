import { ROUTE, remaining, unlocked } from "../core/stages.js";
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

export const titles = ["陌路初逢", "追兵再至", "黄巾术士", "黄巾统领"];
const portraits = ["yellow_a", "yellow_b", "yellow_mage", "yellowchief"];
const numerals = "一二三四";
const lock = '<svg class="seal-lock" viewBox="0 0 24 24" aria-label="未解锁"><path d="M6 10V7a6 6 0 0 1 12 0v3h2v12H4V10zm3 0h6V7a3 3 0 0 0-6 0zm2 4v5h2v-5z" fill="currentColor"/></svg>';

export function stageMenu({ data, today, ready, enter, close }) {
  const d = document.createElement("dialog");
  d.className = "chronicle";
  const guidedIndex = data.guide === "fourth" ? 3 : data.guide === "third" ? 2 : 1;
  const guide = ready && ["story", "third", "fourth"].includes(data.guide);
  const cleared = ROUTE.filter(k => data.stages[k]?.cleared).length;
  const progress = "通关 " + cleared + " / " + ROUTE.length;
  let map = false;
  document.body.append(d);
  function render() {
    d.classList.toggle("road-map", map);
    d.setAttribute("aria-label", map ? "序章 · 初临三国" : "剧情模式");
    d.innerHTML = `<header><button data-back ${guide ? "hidden" : ""}>${map ? "‹ 章节" : "‹ 首页"}</button>
      <h2>${map ? "序章 · 初临三国" : "剧情模式"}</h2>
      <span>${map ? progress : ""}</span></header>
      ${map ? route() : `<div class="volumes">
        <button class="volume" data-volume="0"><small>序章</small><b>初临三国</b><span>${progress}</span></button>
        <button class="volume" data-volume="1" disabled><small>第一章</small><b>黄巾之乱</b><span>${lock}未开放</span></button>
      </div>`}
      <footer role="status">${guide ? (map ? (guidedIndex === 3 ? "卢植　「随我迎战黄巾统领！」" : guidedIndex === 2 ? "卢植　「准备妥当了，随我去第三关！」" : "卢植　「追兵来了，快进入第二关！」") : "请选择序章「初临三国」") :
        map ? "战胜前一关后，可挑战下一关" : "选择章节"}</footer>`;
    if (guide) d.querySelector(map ? `[data-stage="${guidedIndex}"]` : "[data-volume]").classList.add("guide-target");
  }
  function route() {
    return `<div class="journey">
      <svg class="trail" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M12 58 C23 58 25 26 37 26 S50 53 62 53 S75 23 87 23" vector-effect="non-scaling-stroke"/>
        <path class="tall-trail" d="M27 77 C53 77 47 57 73 57 S1 35 27 35 S49 15 73 15" vector-effect="non-scaling-stroke"/>
      </svg>
      ${ROUTE.map((key,i) => {
        const done = data.stages[key]?.cleared;
        const locked = !unlocked(data,key);
        return `<button data-stage="${i}" ${i === 0 ? "data-first" : i === 1 ? "data-second" : ""}
          class="checkpoint ${locked ? "locked" : done ? "won" : "next"}"
          ${guide && i !== guidedIndex ? "disabled" : ""} aria-label="第${numerals[i]}关 ${titles[i]}${locked ? " 未解锁" : ""}">
          <span class="enemy-face"><img src="${getPortraitUrl(portraits[i])}" alt="${["黄巾兵","黄巾兵","黄巾术士","黄巾统领"][i]}">
            ${locked ? lock : done ? '<i>✓</i>' : ""}${i === 3 ? "<em>精英</em>" : ""}</span>
          <b>第${numerals[i]}关</b><small>${titles[i]}</small></button>`;
      }).join("")}</div>`;
  }
  function back() {
    if (guide) return;
    if (map) { map = false; render(); }
    else { d.close(); close(); }
  }
  d.oncancel = e => { e.preventDefault(); back(); };
  d.onclose = () => d.remove();
  d.onclick = e => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    if (b.hasAttribute("data-back")) return back();
    if (b.dataset.volume === "0") { map = true; render(); return; }
    const i = Number(b.dataset.stage);
    const key = ROUTE[i];
    const hint = d.querySelector("footer");
    if (!unlocked(data,key)) hint.textContent = "请先通关第" + numerals[i-1] + "关";
    else if (i && !ready) hint.textContent = "请先回首页，在武将编队中上阵主将";
    else if (!remaining(data,key,today())) hint.textContent = "今日挑战次数已用完";
    else { d.close(); enter(key); }
  };
  render();
  d.showModal();
}

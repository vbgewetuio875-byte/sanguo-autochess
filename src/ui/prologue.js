
const lines = [
  ["林川", "刚才还在赶末班地铁，怎么一脚踩进了泥里？", "road"],
  ["林川", "手机上还是 2026 年。没信号……连刚才站在我旁边的人也不见了。", "road"],
  ["黄巾兵", "那边有个人！穿得古里古怪的，别让他跑了！", "yellow"],
  ["林川", "两个人裹着黄头巾，直冲我来了。这到底是哪儿？", "yellow"],
  ["？？？", "低头！往车后躲，快！", "sage"],
  ["林川", "多谢！你是谁？他们为什么追我？", "sage"],
  ["诸葛亮", "在下诸葛亮，字孔明。那两人是黄巾余部，近来常在隆中抓壮丁。", "sage"],
  ["林川", "诸葛亮？！卧龙先生？！可、可诸葛亮怎么会是个女生啊？！", "sage"],
  ["诸葛亮", "哦？你竟认得我。看来这回没召错人。", "sage"],
  ["林川", "等等……你说“召”？", "sage"],
  ["诸葛亮", "不错。正是我施法将你召到此地的。", "sage"],
  ["林川", "是你把我从地铁站弄到这儿的？！可你为什么偏偏选中我——", "sage"],
  ["黄巾兵", "在车后头！堵住他们，别让他们跑了！", "yellow"],
  ["诸葛亮", "来不及细说了！退到我身后，我用火计逼退他们！", "sage"]
];

export function showPrologue(start, cleared, attemptsLeft, playerName = "林川", exit, required = false, exitLabel = null) {
  const d = document.createElement("dialog");
  d.className = "story";
  d.setAttribute("aria-label", "序章第一关 · 陌路初逢");
  document.body.append(d);
  d.addEventListener("close", () => d.remove());
  d.oncancel = e => { if (required) e.preventDefault(); else exit?.(); };
  let page = 0;
  let lastLeft;
  function render() {
    const [name, text, scene] = lines[page];
    const left = attemptsLeft();
    lastLeft = left;
    const last = page === lines.length - 1;
    const button = last ? (left ? "开始战斗" : "今日已达上限") : "继续　›";
    d.innerHTML = `
      <header><div><small>序章　·　第一关 ${cleared ? "　已通关" : ""}</small><h2>陌路初逢</h2></div>
        <button data-exit>${exitLabel || (required ? "返回存档" : "返回首页")}</button></header>
      <img class="actor left ${name === "林川" ? "" : "quiet"}" src="./assets/story/lin.png" alt="林川">
        ${scene === "road" ? "" : `<img class="actor right ${name === "林川" ? "quiet" : ""}" src="${scene === "yellow" ? "./assets/story/yellow.png" : "./assets/portraits/zhugeliang.png"}" alt="${scene === "yellow" ? "黄巾兵" : "诸葛亮"}">`}
      <section class="speech" aria-live="polite">
        <div><b>${name}</b><small>${page + 1} / ${lines.length}</small></div>
        <p>${text}</p>
        <footer>
          <button data-prev ${page === 0 ? "disabled" : ""}>上一步</button>
          <button data-skip ${!left ? "disabled" : ""}>跳过剧情</button>
          <button data-next ${last && !left ? "disabled" : ""}>${button}</button>
        </footer>
      </section>`;
    d.querySelector(".actor.left").alt = playerName;
    if (name === "林川") d.querySelector(".speech b").textContent = playerName;
    d.querySelector("[data-next]").focus({ preventScroll: true });
  }
  d.onclick = e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-exit")) { d.close(); exit?.(); return; }
    if (b.disabled || !d.open) return;
    if (b.hasAttribute("data-prev")) page--;
    else if (b.hasAttribute("data-skip") || page === lines.length - 1) {
      if (attemptsLeft()) { d.close(); start(); return; }
    } else page++;
    render();
  };
  const timer = setInterval(() => {
    if (lastLeft !== attemptsLeft()) render();
  }, 1000);
  d.addEventListener("close", () => clearInterval(timer));
  render();
  d.showModal();
}

export function showResult({ story, chapterTitle = "初临三国", stageTitle, titleLabel = null, retry, winner, notice, back, backLabel = "返回主页", showNext = true, next, blocked, log }) {
  const d = document.createElement("dialog");
  const victory = winner === "player";
  const guide = story && victory && !stageTitle;
  d.className = "lesson-win battle-result";
  d.innerHTML = `<small>${titleLabel || (stageTitle ? chapterTitle + " · " + stageTitle : story ? "序章 · 陌路初逢" : "自由战斗")}</small>
    <h2>${guide ? "第一关通关" : victory ? "战斗胜利" : winner === "enemy" ? "战斗失败" : "平局"}</h2>
    <strong></strong>

    <details><summary>查看战报</summary></details>
    <p role="alert" hidden></p>
    <footer><button data-close>${backLabel}</button><button data-retry>再战一次</button>
      ${showNext ? `<button data-next ${next ? "" : "disabled"}>下一关</button>` : ""}</footer>`;
  d.querySelector("strong").textContent = notice;
  const report = log.cloneNode(true);
  report.removeAttribute("id");
  d.querySelector("details").append(report);
  document.body.append(d);
  d.onclose = () => {
    d.remove();
    if (d.returnValue === "retry") retry();
    else if (d.returnValue === "next") next();
    else back();
  };
  d.querySelector("[data-close]").onclick = () => d.close();
  function challenge(advance) {
    if (!d.open) return;
    const message = blocked(advance);
    if (!message) return d.close(advance ? "next" : "retry");
    const alert = d.querySelector("[role=alert]");
    alert.textContent = message;
    alert.hidden = false;
  }
  d.querySelector("[data-retry]").onclick = () => challenge(false);
  const nextBtn = d.querySelector("[data-next]");
  if (nextBtn) nextBtn.onclick = () => challenge(true);
  d.showModal();
}

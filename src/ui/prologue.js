import { renderQualityFrameSvg } from "./portraits.js";
import { PATROL, placeStrategist } from "../core/prologue.js";

const lines = [
  ["林川", "刚才还在赶末班地铁，怎么一脚踩进了泥里？", "road"],
  ["林川", "手机上还是 2026 年。没信号……连刚才站在我旁边的人也不见了。", "road"],
  ["黄巾兵", "那边有个人！穿得古里古怪的，别让他跑了！", "yellow"],
  ["林川", "两个人裹着黄头巾，直冲我来了。这到底是哪儿？", "yellow"],
  ["？？？", "低头！往车后躲，快！", "sage"],
  ["林川", "多谢！你是谁？他们为什么追我？", "sage"],
  ["诸葛亮", "在下诸葛亮，字孔明。近日黄巾余部在隆中一带抓壮丁，你来得可真不巧。", "sage"],
  ["林川", "诸葛亮？！我穿越到三国了？……等等，他们绕过来了！", "sage"],
  ["诸葛亮", "你在高处，看得比我清楚。替我看一眼，他们分开了吗？", "sage"],
  ["林川", "没有！两个人挤在村口，一前一后。", "sage"],
  ["诸葛亮", "好。由我领军，趁他们还没散开，用火计一并逼退。劳你替我布阵。", "sage"]
];

export function showPrologue(hero, start, cleared, attemptsLeft, playerName = "林川") {
  const d = document.createElement("dialog");
  d.className = "story";
  d.setAttribute("aria-label", "序章第一关 · 陌路初逢");
  document.body.append(d);
  d.addEventListener("close", () => d.remove());
  let page = 0;
  let step = 0;

  let lastLeft;
  function render() {
    const briefing = page === lines.length;
    const [name, text, scene] = lines[page] || [];
    const left = attemptsLeft();
    lastLeft = left;
    const action = ["选中诸葛亮", "放入首发主将位", left ? "开始战斗" : "今日已达上限"][step];
    const button = briefing ? action : page === lines.length - 1 ? "前往布阵" : "继续　›";
    d.innerHTML = `
      <header><div><small>序章　·　第一关 ${cleared ? "　已通关" : ""}</small><h2>陌路初逢</h2></div>
        <button data-exit>返回编队</button></header>
      ${briefing ? `
        <section class="lesson">
          <button class="pick" data-place ${step === 2 ? "disabled" : ""}><b>${["武将池 · 点击选择", "首发第一席 · 点击放入", "首发主将 · 已上阵"][step]}</b>
            <span class="rank-picture"><img src="./assets/portraits/zhugeliang.png" alt="诸葛亮">${renderQualityFrameSvg(hero.stars)}</span>
            <strong>诸葛亮　Lv.${hero.level}</strong>
            <span>${step === 1 ? "＋ 空主将位" : "火计　·　全体攻击"}</span>
          </button>
          <div><b>敌方　·　黄巾兵 × 2</b>
            <span class="rank-picture"><img src="./assets/story/yellow.png" alt="黄巾兵">${renderQualityFrameSvg(PATROL.yellow_a.stars)}</span>
            <strong>兵力　${PATROL.yellow_a.stats.troops} / 人</strong>
            <span>猛击　·　单体攻击</span>
          </div>
        </section>` : `
        <img class="actor left ${name === "林川" ? "" : "quiet"}" src="./assets/story/lin.png" alt="林川">
        ${scene === "road" ? "" : `<img class="actor right ${name === "林川" ? "quiet" : ""}" src="${scene === "yellow" ? "./assets/story/yellow.png" : "./assets/portraits/zhugeliang.png"}" alt="${scene === "yellow" ? "黄巾兵" : "诸葛亮"}">`}`}
      <section class="speech" aria-live="polite">
        <div><b>${briefing ? ["布阵一 · 选择武将","布阵二 · 安排主将","布阵完成"][step] : name}</b>
          <small>${briefing ? "今日剩余 " + left + " / 99 次" : (page + 1) + " / " + lines.length}</small></div>
        <p>${briefing ? [
          "先选中诸葛亮。她的火计能同时攻击两名敌人。",
          "已选中诸葛亮。将她放入首发主将位，她的四维属性将决定这支队伍的基础数值。",
          "首发第一席已就位。本场不带副将和后备，观察火计如何同时削减两名敌人的兵力。"
        ][step] : text}</p>
        <footer>
          <button data-prev ${page === 0 ? "disabled" : ""}>上一步</button>
          ${briefing ? "" : '<button data-skip>跳过剧情</button>'}
          <button data-next ${briefing && step === 2 && !left ? "disabled" : ""}>${button}</button>
        </footer>
      </section>`;
    if (!briefing) {
      d.querySelector(".actor.left").alt = playerName;
      if (name === "林川") d.querySelector(".speech b").textContent = playerName;
    }
    d.querySelector("[data-next]").focus({ preventScroll: true });
  }
  d.onclick = e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-exit")) return d.close();
    if (b.hasAttribute("data-skip")) page = lines.length;
    if (b.hasAttribute("data-prev")) {
      if (step) step--; else page--;
    }
    if (b.hasAttribute("data-next") || b.hasAttribute("data-place")) {
      if (page < lines.length) page++;
      else if (step < 2) step++;
      else if (attemptsLeft()) { d.close(); start(placeStrategist()); return; }
    }
    render();
  };
  const timer = setInterval(() => {
    if (page === lines.length && lastLeft !== attemptsLeft()) render();
  }, 1000);
  d.addEventListener("close", () => clearInterval(timer));
  render();
  d.showModal();
}

export function showVictory(reward, train) {
  const d = document.createElement("dialog");
  d.className = "lesson-win";
  d.innerHTML = `<small>序章　·　第一关通关</small>
    <h2>陌路初逢</h2>
    <p>诸葛亮「方才多亏你看清了敌阵。往后的路，还得靠你我一起走。」</p>
    <strong>${reward}</strong>
    <p>打开武将养成，用经验卷提升诸葛亮的四维，用兵书研习火计。升级前可以查看下一级效果。</p>
    <footer><button data-close>查看战报</button><button data-next>培养诸葛亮</button></footer>`;
  document.body.append(d);
  d.onclose = () => d.remove();
  d.querySelector("[data-close]").onclick = () => d.close();
  d.querySelector("[data-next]").onclick = () => { d.close(); train(); };
  d.showModal();
}

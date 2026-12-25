import { DAYS, checkinState } from "../core/checkin.js";
import { GEAR } from "../core/equipment.js";
import { icon } from "./icons.js";
import { after } from "../api/client.js";

function art(reward) {
  if (reward.gold) return `<svg viewBox="0 0 88 66" aria-hidden="true">
    <path fill="#b96413" stroke="#ffdf75" stroke-width="2" d="M5 19Q44 38 83 19L68 51Q44 68 20 51Z"/>
    <path fill="#ffda64" stroke="#fff1a6" stroke-width="2" d="M5 19Q44 7 83 19Q44 58 5 19Z"/>
    <path fill="#ffb72d" stroke="#fff09a" stroke-width="3" d="M23 27C24 1 64 1 65 27Q44 42 23 27Z"/>
    <path fill="#fff7b0" d="M27 23Q32 9 51 13Q34 16 27 23M65 1L68 9L76 12L68 15L65 23L62 15L54 12L62 9Z"/>
  </svg>`;
  if (reward.gear) return reward.gear.map(id => icon(GEAR[id])).join("");
  return `<img alt="" src="./assets/portraits/${reward.hero}.png">`;
}

export function openCheckin({data,today,claim}, refresh) {
  const dialog = document.createElement("dialog");
  dialog.className = "checkin";
  dialog.setAttribute("aria-label","新手七日签到");
  dialog.innerHTML = `<header><div><small>新手活动</small><h2>七日签到</h2></div>
    <button aria-label="关闭">×</button></header>
    <p>每日可领一次 · 北京时间零点刷新 · 漏签不重置</p>
    <div class="daily-grid"></div>
    <footer><div role="status"></div><button data-claim></button></footer>`;
  document.body.append(dialog);
  const button = dialog.querySelector("[data-claim]");
  const grid = dialog.querySelector(".daily-grid");
  let date;
  function draw(message) {
    date = today();
    const {count,ready,done} = checkinState(data(),date);
    grid.innerHTML = DAYS.map((r,i) => {
      const state = i<count ? "taken" : i===count && ready ? "ready" : "later";
      return `<article class="${state}"><small>第 ${i+1} 天</small>
        <div class="reward-art ${r.gear?.length===4 ? "bundle" : ""}">${art(r)}</div>
        <b>${r.label}</b>${state==="taken" ? "<em>已领</em>" : ""}</article>`;
    }).join("");
    button.disabled = !ready;
    button.textContent = done ? "全部领完" : ready ? "领取今日奖励" : "今日已领";
    dialog.querySelector("[role=status]").textContent = message || (done ? "七日签到已完成" :
      "累计签到 " + count + " / 7 天" + (ready ? "" : " · 明日再来"));
    refresh();
  }
  dialog.querySelector("header button").onclick = () => dialog.close();
  button.onclick = () => {
    button.disabled = true;
    after(claim(), msg => {
      if (dialog.isConnected) draw(msg);
    });
  };
  draw();
  dialog.showModal();
  const timer = setInterval(() => { if (date !== today()) draw(); },1000);
  dialog.onclose = () => { clearInterval(timer); dialog.remove(); };
}

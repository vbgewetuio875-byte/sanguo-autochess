import { claimAllDailyChests, claimDailyChest, dailyState, rollDailyDay } from "../core/daily.js";
import { HEROES } from "../core/heroes.js";
import { after } from "../api/client.js";

function chestSvg(status) {
  if (status === "claimed") {
    return `<svg class="chest-svg" viewBox="0 0 64 52" aria-hidden="true">
      <path d="M8 22H56V46H8Z" fill="#594335" stroke="#c8a875" stroke-width="2.5"/>
      <path d="M8 22L14 7H50L56 22Z" fill="#3b2820" stroke="#c8a875" stroke-width="2.5"/>
      <path d="M12 22H52V30H12Z" fill="#1e1514"/>
      <rect x="27" y="21" width="10" height="10" rx="2" fill="#d9b474" stroke="#5b3e1b" stroke-width="1.5"/>
    </svg>`;
  }
  const bodyFill = status === "ready" ? "#d9822b" : "#4b5563";
  const lidFill = status === "ready" ? "#f5b841" : "#64748b";
  const trim = status === "ready" ? "#fff0a6" : "#a3b2c6";
  const glow = status === "ready"
    ? `<circle cx="32" cy="24" r="24" fill="#ffd966" opacity="0.22"/><path d="M32 1L34 8L41 10L34 12L32 19L30 12L23 10L30 8Z" fill="#fff7be"/>`
    : "";
  return `<svg class="chest-svg" viewBox="0 0 64 52" aria-hidden="true">
    ${glow}
    <path d="M8 22Q32 12 56 22V45Q32 49 8 45Z" fill="${bodyFill}" stroke="${trim}" stroke-width="2.5"/>
    <path d="M8 22Q32 7 56 22Q32 28 8 22Z" fill="${lidFill}" stroke="${trim}" stroke-width="2.5"/>
    <rect x="19" y="16" width="5" height="29" rx="1" fill="${trim}" opacity="0.72"/>
    <rect x="40" y="16" width="5" height="29" rx="1" fill="${trim}" opacity="0.72"/>
    <rect x="26" y="22" width="12" height="11" rx="2.5" fill="${trim}" stroke="#5c3110" stroke-width="1.5"/>
    <circle cx="32" cy="27.5" r="2" fill="#5c3110"/>
  </svg>`;
}

export function openDaily({ data, today, commit, jump, claimChest, claimAllChests }, refresh) {
  const dialog = document.createElement("dialog");
  dialog.className = "daily-modal";
  dialog.setAttribute("aria-label", "每日任务");
  dialog.innerHTML = `<header>
      <div><small>每日 00:00 刷新</small><h2>每日任务</h2></div>
      <div class="daily-header-tools">
        <span class="daily-purse">元宝 <b data-daily-gold>0</b></span>
        <button type="button" data-close aria-label="关闭">×</button>
      </div>
    </header>
    <section class="daily-activity" aria-label="每日活跃宝箱">
      <div class="daily-score-row">
        <span>今日活跃值 <b data-daily-score>0</b> / 100</span>
        <small>每完成一项任务 +20 活跃值，每日上限 100</small>
      </div>
      <div class="daily-meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-label="活跃进度">
        <span data-daily-bar></span>
      </div>
      <div class="daily-chests" data-daily-chests></div>
    </section>
    <section class="daily-tasks" aria-label="任务列表" data-daily-tasks></section>
    <footer>
      <div class="daily-status" role="status" aria-live="polite"></div>
      <button type="button" data-claim-all></button>
    </footer>`;
  document.body.append(dialog);

  const goldEl = dialog.querySelector("[data-daily-gold]");
  const scoreEl = dialog.querySelector("[data-daily-score]");
  const meterEl = dialog.querySelector(".daily-meter");
  const barEl = dialog.querySelector("[data-daily-bar]");
  const chestsEl = dialog.querySelector("[data-daily-chests]");
  const tasksEl = dialog.querySelector("[data-daily-tasks]");
  const statusEl = dialog.querySelector("[role=status]");
  const claimAllBtn = dialog.querySelector("[data-claim-all]");
  let currentDay = "";

  function syncDay() {
    const day = today();
    const rolled = rollDailyDay(data(), day);
    if (rolled.changed && commit?.(rolled.next)) {
      refresh?.();
    }
    return day;
  }

  function draw(message = "") {
    currentDay = today();
    const record = data();
    const state = dailyState(record, currentDay);
    goldEl.textContent = String(record.yuanbao ?? 0);
    scoreEl.textContent = String(state.activity);
    meterEl.setAttribute("aria-valuenow", String(state.activity));
    barEl.style.width = `${Math.round((state.activity / state.maxActivity) * 100)}%`;

    chestsEl.innerHTML = state.chests.map((chest) => {
      const mode = chest.claimed ? "claimed" : chest.ready ? "ready" : "locked";
      const aria = `${chest.threshold} 活跃宝箱 · ${chest.yuanbao} 元宝 · ${
        chest.claimed ? "已领取" : chest.ready ? "可领取" : "未达成"
      }`;
      return `<button type="button" class="daily-chest ${mode}" data-chest="${chest.threshold}" aria-label="${aria}">
        <span class="chest-tier">${chest.threshold} 活跃</span>
        ${chestSvg(mode)}
        <b>${chest.yuanbao} 元宝</b>
        ${chest.claimed ? "<em>已领</em>" : chest.ready ? "<em class=\"is-ready\">领取</em>" : ""}
      </button>`;
    }).join("");

    tasksEl.innerHTML = state.tasks.map((task) => {
      const ratio = Math.round((Math.min(task.count, task.target) / task.target) * 100);
      return `<article class="daily-task ${task.done ? "is-done" : ""}" data-task="${task.id}">
        <div class="daily-task-main">
          <div class="daily-task-title">
            <b>${task.title}</b>
            <span class="daily-task-pts">+${task.points} 活跃</span>
          </div>
          <div class="daily-task-progress">
            <div class="daily-task-bar"><span style="width:${ratio}%"></span></div>
            <small>${task.count} / ${task.target}</small>
          </div>
        </div>
        ${task.done
          ? `<button type="button" class="daily-task-btn done" disabled>已完成</button>`
          : `<button type="button" class="daily-task-btn" data-daily-go="${task.action}">${task.actionLabel}</button>`}
      </article>`;
    }).join("");

    claimAllBtn.disabled = !state.claimableCount;
    claimAllBtn.textContent = state.claimableCount
      ? `一键领取（+${state.claimableYuanbao} 元宝）`
      : state.chests.every((c) => c.claimed) ? "今日宝箱已领完" : "暂无可领宝箱";

    statusEl.textContent = message || (
      state.claimableCount
        ? `当前有 ${state.claimableCount} 个活跃宝箱可领取`
        : `已完成 ${state.completedCount} / ${state.tasks.length} 项任务 · 北京时间零点刷新`
    );
    refresh?.();
  }

  dialog.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.close != null) {
      dialog.close();
      return;
    }
    if (button.dataset.chest != null) {
      const threshold = Number(button.dataset.chest);
      const day = syncDay();
      const state = dailyState(data(), day);
      const chest = state.chests.find((item) => item.threshold === threshold);
      if (!chest) return;
      if (chest.claimed) {
        draw(`「${chest.label}」今日已领取`);
        return;
      }
      if (!chest.ready) {
        draw(`活跃值达到 ${chest.threshold} 后可领取（含 ${chest.yuanbao} 元宝）`);
        return;
      }
      if (claimChest) {
        button.disabled = true;
        after(claimChest(threshold), msg => {
          if (dialog.isConnected) draw(msg);
        });
        return;
      }
      const result = claimDailyChest(data(), threshold, day);
      if (!result.ok) {
        draw(result.message);
        return;
      }
      if (!commit?.(result.next)) {
        draw("存档失败，宝箱奖励未领取，请重试");
        return;
      }
      draw(result.message);
      return;
    }
    if (button.dataset.claimAll != null && !button.disabled) {
      const day = syncDay();
      if (claimAllChests) {
        button.disabled = true;
        after(claimAllChests(), msg => {
          if (dialog.isConnected) draw(msg);
        });
        return;
      }
      const result = claimAllDailyChests(data(), day);
      if (!result.ok) {
        draw(result.message);
        return;
      }
      if (!commit?.(result.next)) {
        draw("存档失败，宝箱奖励未领取，请重试");
        return;
      }
      draw(result.message);
      return;
    }
    if (button.dataset.dailyGo) {
      const target = button.dataset.dailyGo;
      if (target === "train") {
        const ownedCount = HEROES.filter((hero) => data().owned?.includes(hero.id)).length;
        if (!ownedCount) {
          draw("请先招募一名武将后再前往养成");
          return;
        }
      }
      dialog.close();
      jump?.(target);
    }
  });

  syncDay();
  draw();
  dialog.showModal();
  const timer = setInterval(() => {
    if (!dialog.open) return;
    const nextDay = today();
    if (nextDay !== currentDay) {
      syncDay();
      draw("已到新的一天，每日任务与活跃宝箱已刷新");
    }
  }, 1000);
  dialog.addEventListener("close", () => {
    clearInterval(timer);
    dialog.remove();
  }, { once: true });
}

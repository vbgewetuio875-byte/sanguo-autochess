import { meter, updateMeter } from "./stamina.js";
import { checkinState } from "../core/checkin.js";
import { dailyState } from "../core/daily.js";
import { dateOpportunity } from "../core/affection.js";
import { openCheckin } from "./checkin.js";
import { openDaily } from "./daily.js";
import { openAffection } from "./affection.js";
import { openFriends } from "./friends.js";
import { getPortraitUrl } from "./portraits.js";
import { icon } from "./icons.js";
import { playerProgress } from "../core/player.js";
import { layout, setLayout } from "./viewport.js";
import { HEROES, HERO_MAP } from "../core/heroes.js";
import { ITEMS, TYPES, RECIPES, bonus, inventory, gearItem, CAPACITY, bagFull, salvageQuote } from "../core/equipment.js";
import { STATS, homeHeroChoices, resolveHomeHero, setHomeHero } from "../core/training.js";
import { BONDS } from "../core/bonds.js";
import { atlasBondText } from "./bonds.js";
import { after, api } from "../api/client.js";

const icons = {
  activity: "M3 9H21V13H3ZM5 13V21H19V13M12 9V21M12 9C1 9 4 -3 12 9C20 -3 23 9 12 9Z",
  daily: "M6 3H18A2 2 0 0 1 20 5V19A2 2 0 0 1 18 21H6A2 2 0 0 1 4 19V5A2 2 0 0 1 6 3ZM8 8H16M8 12H16M8 16H13",
  atlas: "M3 5Q8 3 12 7Q16 3 21 5V19Q16 17 12 21Q8 17 3 19Z M12 7V21M6 9L9 10M15 10L18 9",
  bag: "M8 8L6 3L10 4L12 2L14 4L18 3L16 8Q27 21 15 21H9Q-3 21 8 8ZM7 8H17M12 11L15 15L12 18L9 15Z",
  settings: "M10 2H14L15 5L18 6L21 6L23 10L20 12L22 16L19 19L16 18L14 22H10L8 18L5 19L2 16L4 12L1 10L3 6H6L9 5ZM16 12A4 4 0 1 1 8 12A4 4 0 1 1 16 12",
  formation: "M12 2L17 7L12 12L7 7ZM6 12L10 16L6 20L2 16ZM18 12L22 16L18 20L14 16ZM12 15V22",
  train: "M12 22V8M6 10L12 2L18 10M12 19Q2 20 2 10Q10 11 12 19Q22 20 22 10Q14 11 12 19",
  recruit: "M4 17L17 4L21 8L8 21ZM15 5L18 2L23 7L20 10M2 17L5 14L11 20L8 23ZM3 4H9M6 1V7M16 17H22M19 14V20",
  story: "M5 22V2M5 4C10 0 14 9 21 4V15C15 19 11 10 5 15M2 22H8",
  affection: "M12 20L4.5 12.5C2 10 3 6 6.5 6C8.5 6 10 7.5 12 9.5C14 7.5 15.5 6 17.5 6C21 6 22 10 19.5 12.5Z",
  friends: "M8.5 11A3.5 3.5 0 1 1 8.5 4A3.5 3.5 0 1 1 8.5 11M2.5 19.5C2.5 15.8 5.2 13.5 8.5 13.5C11.8 13.5 14.5 15.8 14.5 19.5M16 10.5A2.8 2.8 0 1 1 16 5A2.8 2.8 0 1 1 16 10.5M15 13.8C18.2 13.8 21 15.6 21 19"
};
const action = (key, title) => `<button data-go="${key}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[key]}"/></svg>${title}</button>`;
const image = id => id ? (getPortraitUrl(id) || "./assets/portraits/" + id + ".png") : "./assets/story/lin.png";
const HOME_HOLD_MS = 400;

export function homePortraitArt(heroId) {
  const id = resolveHomeHero({ homeHero: heroId });
  const hero = HERO_MAP[id];
  const shown = getPortraitUrl(id) || "./assets/portraits/" + id + ".png";
  const plain = getPortraitUrl(id, "./", 0) || shown;
  const full = shown === plain && (hero?.stars || 0) >= 3;
  return {
    id,
    name: hero?.name || "卢植",
    src: full ? "./assets/story/" + id + "-full.png" : shown,
    fallback: shown,
    full
  };
}

function modal(title) {
  const d = document.createElement("dialog");
  d.className = "training court";
  d.setAttribute("aria-label", title);
  d.innerHTML = `<header><h2>${title}</h2><button aria-label="关闭">×</button></header><main></main>`;
  document.body.append(d);
  d.querySelector("button").onclick = () => d.close();
  d.onclose = () => d.remove();
  d.showModal();
  return d;
}

export function ownedHeroes(data) {
  return HEROES.filter(h => data.owned.includes(h.id));
}

export function ownedItems(data) {
  const seen = new Set([...(data.discovered || []), ...inventory(data).map(item => item.template)]);
  return ITEMS.filter(item => seen.has(item.id));
}

function collection(options, bag, cleanup = false) {
  const d = modal(bag ? "背包" : "图鉴");
  const main = d.querySelector("main");
  main.innerHTML = `<nav><button>${bag ? "材料" : "武将图鉴"}</button><button>${bag ? "装备" : "装备图鉴"}</button></nav><p role="status"></p><div class="shelves"></div>`;
  const shelves = main.querySelector(".shelves");
  const tabs = main.querySelectorAll("nav button");
  const status = main.querySelector("[role=status]");
  function draw(index, message = "") {
    const data = options.data();
    if (bag) tabs[1].textContent = "装备 " + Object.keys(data.gear).length + "/" + CAPACITY;
    status.textContent = message || (bag && index ? (bagFull(data)
      ? "装备背包已满，无法闯关。请先分解闲置装备。"
      : "已穿戴装备也占用容量，卸下后才可分解。") : "");
    tabs.forEach((b, i) => b.setAttribute("aria-pressed", i === index));
    if (index) {
      shelves.innerHTML = (bag ? inventory(data) : ownedItems(data)).map(item => {
        const { owner, level } = data.gear[item.id] || {};
        return `<article>${icon(item)}<small>${item.quality} · ${TYPES[item.type].name}</small>
          <b>${item.name}${bag ? " · #" + item.serial : ""}</b>          <span>${STATS[item.stat]} +${bonus(item, bag ? level : 1)}</span>
          ${item.effect ? `<span class="gear-effect">${item.effect}</span>` : ""}
          <span>${bag ? "Lv." + level + " · " + (HERO_MAP[owner]?.name ?? "未穿戴") : "强化材料 · " + TYPES[item.type].material}</span>
          ${bag ? `<button data-salvage="${item.id}" ${owner ? "disabled" : ""}>${owner ? "已穿戴" : "分解"}</button>` : ""}</article>`;
      }).join("");
    } else if (bag) {
      const rows = [["经验卷", data.scrolls], ["兵书", data.books],
        ...Object.entries(TYPES).map(([key,t]) => [t.material, data.materials[key]]),
        ...HEROES.filter(h => data.shards[h.id]).map(h => [h.name + "碎片", data.shards[h.id]])];
      shelves.innerHTML = Object.entries(RECIPES).map(([kind,recipe]) => {
        const amount = data.fragments[kind];
        return `<article class="recipe ${kind}"><b>${recipe.name}碎片</b><small>${amount} / ${recipe.cost}</small>
          <button data-craft="${kind}" ${amount < recipe.cost ? "disabled" : ""}>合成随机${recipe.name}</button></article>`;
      }).join("") + rows.map(([label,n]) => `<article><b>${label}</b><small>× ${n}</small></article>`).join("");
    } else {
      shelves.innerHTML = ownedHeroes(data).map(h => {
        const bonds = BONDS[h.id] || [];
        const bondLine = atlasBondText(h.id, bonds);
        return `<article>
        <img alt="${h.name}" src="${image(h.id)}"><b>${h.name} · ${h.faction}</b>
        <small>${icon(h.skill)}${h.stars}星 · ${h.skill.name}</small><span>${h.skill.description.replace("（占位）", "")}</span>
        ${bondLine ? `<span class="atlas-bonds">${bondLine}</span>` : ""}</article>`;
      }).join("");
    }
    if (!shelves.childElementCount) shelves.textContent = "尚未获得";
  }
  tabs.forEach((b,i) => b.onclick = () => draw(i));
  shelves.onclick = e => {
    const craft = e.target.closest("[data-craft]");
    if (craft && !craft.disabled) {
      const kind = craft.dataset.craft;
      const recipe = RECIPES[kind];
      if (bagFull(options.data())) return draw(0,"装备已满，请先清理背包");
      const confirm = modal("合成" + recipe.name);
      confirm.querySelector("main").innerHTML = `<p>消耗 ${recipe.cost} 个${recipe.name}碎片，随机获得一件${recipe.name}。可能获得已有装备。</p>
        <nav><button data-cancel>取消</button><button data-confirm>确认合成</button></nav>`;
      confirm.querySelector("[data-cancel]").onclick = () => confirm.close();
      confirm.querySelector("[data-confirm]").onclick = event => {
        event.currentTarget.disabled = true;
        after(options.craft(kind), msg => {
          confirm.close();
          if (d.isConnected) draw(0, msg);
        });
      };
      return;
    }
    const id = e.target.closest("[data-salvage]")?.dataset.salvage;
    if (!id) return;
    const data = options.data();
    const reward = salvageQuote(data, id);
    if (!reward) return;
    const item = gearItem(id);
    const confirm = modal("确认分解");
    const returns = "银两 +" + reward.silver + " · " + TYPES[reward.type].material + " +" + reward.material;
    confirm.querySelector("main").innerHTML = `
      <h3>${icon(item)} ${item.quality} · ${item.name} #${item.serial}　Lv.${data.gear[id].level}</h3>
      <p>${returns}</p>
      <p>含装备基础价值和 60% 的累计强化消耗，逐项向下取整。分解后无法恢复。</p>
      <nav><button data-cancel>取消</button><button data-confirm>确认分解</button></nav>`;
    confirm.querySelector("[data-cancel]").onclick = () => confirm.close();
    confirm.querySelector("[data-confirm]").onclick = event => {
      event.currentTarget.disabled = true;
      after(options.salvage(id), ok => {
        confirm.close();
        if (!d.isConnected) return;
        draw(1, ok ? "已分解" + item.name + " · " + returns : "存档写入失败，装备已保留。");
        status.scrollIntoView({ block:"nearest" });
      });
    };
  };
  draw(cleanup ? 1 : 0);
}

function edit(name, avatar, heroes, save) {
  const d = modal("主角资料");
  const main = d.querySelector("main");
  main.innerHTML = `<form><label>主角姓名<input required autocomplete="off"></label>
    <div class="faces"></div><p role="alert"></p><button>保存修改</button></form>`;
  const input = main.querySelector("input");
  input.value = name;
  const faces = main.querySelector(".faces");
  for (const h of [{id:"", name:"主角"}, ...heroes]) {
    const b = document.createElement("button");
    b.type = "button";
    b.innerHTML = `<img src="${image(h.id)}" alt="">${h.name}`;
    b.setAttribute("aria-pressed", avatar === h.id);
    b.onclick = () => {
      avatar = h.id;
      for (const other of faces.children) other.setAttribute("aria-pressed", b === other);
    };
    faces.append(b);
  }
  main.querySelector("form").onsubmit = e => {
    e.preventDefault();
    const btn = main.querySelector("form > button");
    try {
      const res = save(input.value, avatar);
      if (res && typeof res.then === "function") {
        btn.disabled = true;
        res.then(
          () => d.close(),
          error => { btn.disabled = false; main.querySelector("p").textContent = error.message; }
        );
      } else {
        d.close();
      }
    } catch (error) { main.querySelector("p").textContent = error.message; }
  };
}

function settings({sfx, soundChanged, profileId, onlineUser, onLogout, onExport}) {
  const d = modal("设置");
  const main = d.querySelector("main");
  const state = sfx.getState();
  main.innerHTML = `${onlineUser ? `<p>当前云端账号：<b></b></p>` : ""}
    <p>屏幕方向</p><nav><button value="landscape">横屏</button><button value="portrait">竖屏</button><button value="auto">自动</button></nav>
    <small role="status"></small><label>音量 <b></b><input type="range" min="0" max="100"></label>
    ${onlineUser ? "" : `<button data-slots>返回存档界面</button>`}
    ${onlineUser && onExport ? `<button data-export>导出存档备份</button>` : ""}
    ${onlineUser && onLogout ? `<button data-logout>退出账号登录</button>` : ""}`;
  if (onlineUser) main.querySelector("p b").textContent = onlineUser.username;
  const slider = main.querySelector("input");
  slider.value = state.muted ? 0 : Math.round(state.volume * 100);
  const showVolume = () => main.querySelector("label b").textContent = slider.value + "%";
  showVolume();
  slider.oninput = () => {
    sfx.setMuted(false);
    sfx.setVolume(Number(slider.value) / 100);
    soundChanged();
    showVolume();
  };
  const slotsBtn = main.querySelector("[data-slots]");
  if (slotsBtn) slotsBtn.onclick = () => location.reload();
  const exportBtn = main.querySelector("[data-export]");
  if (exportBtn) {
    exportBtn.onclick = () => {
      exportBtn.disabled = true;
      after(onExport(), msg => {
        if (!d.isConnected) return;
        exportBtn.disabled = false;
        main.querySelector("[role=status]").textContent = msg || "已导出存档备份。";
      });
    };
  }
  const logoutBtn = main.querySelector("[data-logout]");
  if (logoutBtn) logoutBtn.onclick = () => { logoutBtn.disabled = true; onLogout(); };
  const buttons = main.querySelectorAll("nav button");
  const sync = () => buttons.forEach(b => b.setAttribute("aria-pressed", layout() === b.value));
  sync();
  for (const b of buttons) b.onclick = () => {
    try {
      setLayout(b.value, profileId);
      sync();
    } catch {
      main.querySelector("[role=status]").textContent = "无法保存屏幕方向，请检查浏览器存储权限。";
    }
  };
}

export function createHome(options) {
  const {data} = options;
  let name = options.name;
  let avatar = ownedHeroes(data()).find(h => h.id === options.avatar)?.id ?? "";
  const root = document.createElement("main");
  root.id = "capital";
  root.hidden = true;
  root.innerHTML = `<header><button data-go="profile" aria-label="编辑主角资料"><img alt=""><div><strong></strong><small></small></div><span>✎</span></button>
    <div class="purse"><span>银两 <b></b></span><span>元宝 <b></b></span>${meter}</div></header>
    <div class="home-rail">${action("activity","活动")}${action("daily","每日任务")}${action("affection","红颜阁")}${action("friends","好友")}</div>
    <button type="button" class="home-showcase" data-home-hero aria-label="主页武将立绘，长按更换">
      <img alt="" draggable="false">
    </button>
    <aside>${action("atlas","图鉴")}${action("bag","背包")}${action("settings","设置")}</aside>
    <footer>${action("story","剧情模式")}
    <nav>${action("formation","武将编队")}${action("train","武将养成")}${action("recruit","武将招募")}</nav></footer>`;
  document.body.append(root);
  const shell = document.querySelector(".app-shell");
  function refresh() {
    root.querySelector("strong").textContent = name;
    root.querySelector("header small").textContent = playerProgress(data()).label;
    root.querySelector("[data-go=profile] img").src = image(avatar);
    refreshShowcase();
    const [silver, gold] = root.querySelectorAll(".purse b");
    silver.textContent = data().silver;
    gold.textContent = data().yuanbao;
    updateMeter(root, data(), options.now?.() ?? Date.now());
    refreshActivity();
    refreshDaily();
    refreshAffection();
  }
  const showcase = root.querySelector("[data-home-hero]");
  const showcaseImg = showcase.querySelector("img");
  function refreshShowcase() {
    const art = homePortraitArt(resolveHomeHero(data()));
    showcase.dataset.hero = art.id;
    showcase.setAttribute("aria-label", art.name + "，长按更换主页武将");
    showcaseImg.alt = art.name;
    showcaseImg.className = art.full ? "full" : "bust";
    showcaseImg.src = art.src;
    const fallback = () => {
      if (showcaseImg.dataset.fallback === "1") return;
      showcaseImg.dataset.fallback = "1";
      showcaseImg.className = "bust";
      showcaseImg.src = art.fallback;
    };
    showcaseImg.dataset.fallback = "";
    showcaseImg.onerror = fallback;
    if (showcaseImg.complete && showcaseImg.getAttribute("src") && !showcaseImg.naturalWidth) fallback();
  }
  function chooseHomeHero() {
    const current = resolveHomeHero(data());
    const choices = homeHeroChoices(data());
    const d = modal("更换主页武将");
    const main = d.querySelector("main");
    if (!choices.length) {
      main.innerHTML = `<p class="home-hero-empty" role="status">尚未拥有四星或五星武将，暂无法更换主页立绘。</p>`;
      return;
    }
    main.innerHTML = `<p class="home-hero-hint">仅可选择已拥有的四星或五星武将</p>
      <div class="home-hero-pick">${choices.map(hero => `<button type="button" data-pick="${hero.id}" aria-pressed="${hero.id === current}">
        <img alt="" src="${image(hero.id)}"><b>${hero.name}</b><small>${hero.stars}星${hero.id === current ? " · 展示中" : ""}</small>
      </button>`).join("")}</div>
      <p role="alert"></p>`;
    main.onclick = event => {
      const button = event.target.closest("[data-pick]");
      if (!button || button.disabled) return;
      const heroId = button.dataset.pick;
      if (options.setHomeHero) {
        button.disabled = true;
        after(options.setHomeHero(heroId), ok => {
          if (!d.isConnected) return;
          if (!ok) {
            button.disabled = false;
            main.querySelector("[role=alert]").textContent = "存档失败，主页武将未更换。";
            return;
          }
          d.close();
          refresh();
        });
        return;
      }
      const next = setHomeHero(data(), heroId);
      if (next === data()) {
        d.close();
        return;
      }
      if (!options.commit?.(next)) {
        main.querySelector("[role=alert]").textContent = "存档失败，主页武将未更换。";
        return;
      }
      d.close();
      refresh();
    };
  }
  let holdTimer = 0;
  let holdPointer = null;
  let holdOrigin = null;
  let held = false;
  const stopHold = () => {
    clearTimeout(holdTimer);
    holdTimer = 0;
    holdPointer = null;
    holdOrigin = null;
  };
  showcase.oncontextmenu = event => event.preventDefault();
  showcase.ondragstart = event => event.preventDefault();
  showcase.onpointerdown = event => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    held = false;
    stopHold();
    holdPointer = event.pointerId;
    holdOrigin = { x: event.clientX, y: event.clientY };
    try { showcase.setPointerCapture(event.pointerId); } catch { /* 测试节点可能尚未挂入文档 */ }
    holdTimer = setTimeout(() => {
      if (!showcase.isConnected) return;
      held = true;
      chooseHomeHero();
    }, HOME_HOLD_MS);
  };
  showcase.onpointermove = event => {
    if (holdPointer == null || event.pointerId !== holdPointer || !holdOrigin) return;
    if (Math.hypot(event.clientX - holdOrigin.x, event.clientY - holdOrigin.y) > 12) stopHold();
  };
  const endHold = event => {
    if (holdPointer != null && event.pointerId !== holdPointer) return;
    stopHold();
  };
  showcase.onpointerup = endHold;
  showcase.onpointercancel = endHold;
  showcase.onlostpointercapture = endHold;
  showcase.onclick = event => {
    if (held) {
      event.preventDefault();
      held = false;
    }
  };
  const activity = root.querySelector("[data-go=activity]");
  function refreshActivity() {
    const {unlocked,ready} = checkinState(data(),options.today());
    activity.hidden = !unlocked;
    activity.classList.toggle("available",ready);
    activity.setAttribute("aria-label",ready ? "活动 · 签到可领取" : "活动");
  }
  const daily = root.querySelector("[data-go=daily]");
  function refreshDaily() {
    const state = dailyState(data(), options.today());
    daily.classList.toggle("available", state.ready);
    daily.setAttribute("aria-label", state.ready ? "每日任务 · 活跃宝箱可领取" : "每日任务");
  }
  const affection = root.querySelector("[data-go=affection]");
  function refreshAffection() {
    const ready = dateOpportunity(data(), options.today()).ready;
    affection.classList.toggle("available", ready);
    affection.setAttribute("aria-label", ready ? "红颜阁 · 今日可约会" : "红颜阁");
  }
  const friendsBtn = root.querySelector("[data-go=friends]");
  const friendsApi = options.friendsApi || api;
  function applyFriendsBadge(summary) {
    const badge = Number(summary?.totalBadge || 0);
    friendsBtn.classList.toggle("available", badge > 0);
    friendsBtn.setAttribute(
      "aria-label",
      badge > 0 ? `好友 · 有 ${badge} 条新消息或申请` : "好友"
    );
  }
  let friendsPollBusy = false;
  async function pollFriendsSummary() {
    if (!options.isOnline || friendsPollBusy) return;
    friendsPollBusy = true;
    try {
      const summary = await friendsApi.friendsSummary();
      applyFriendsBadge(summary);
    } catch {
      // ignore transient poll error
    } finally {
      friendsPollBusy = false;
    }
  }
  function showFriends(friendUserId = null, flashMessage = "") {
    openFriends({
      isOnline: Boolean(options.isOnline),
      currentUserId: options.onlineUser?.id || "",
      initialFriendId: friendUserId,
      initialMessage: flashMessage,
      friendsApi,
      onSpar: options.onSpar,
      onBadgeChange: applyFriendsBadge
    });
  }
  window.addEventListener("focus",refreshActivity);
  window.addEventListener("focus", refreshDaily);
  window.addEventListener("focus", refreshAffection);
  window.addEventListener("focus", pollFriendsSummary);
  setInterval(() => { if (!root.hidden) updateMeter(root, data(), options.now?.() ?? Date.now()); },1000);
  setInterval(() => {
    if (!root.hidden) {
      refreshActivity();
      refreshDaily();
      refreshAffection();
      pollFriendsSummary();
    }
  }, 10000);
  function hide() {
    root.hidden = true;
    shell.hidden = false;
  }
  const actions = {
    profile: () => edit(name, avatar, ownedHeroes(data()), (input,id) => after(options.save(input, id), savedName => {
      name = savedName;
      avatar = id;
      refresh();
    })),
    story: () => { hide(); options.story(); },
    formation: () => { hide(); options.formation(); },
    train: options.train,
    recruit: options.recruit,
    activity: () => openCheckin(options,refresh),
    daily: () => openDaily({ ...options, jump: key => actions[key]?.() }, refresh),
    affection: () => openAffection({ ...options, playerName: () => name }, refresh),
    friends: () => showFriends(),
    atlas: () => collection(options, false),
    bag: () => collection(options, true),
    settings: () => settings(options)
  };
  root.onclick = e => {
    const button = e.target.closest("[data-go]");
    if (button) actions[button.dataset.go]();
  };
  refreshShowcase();
  return { refresh, hide, openFriends: showFriends, applyFriendsBadge, cleanup: () => collection(options, true, true), show() {
    refresh();
    pollFriendsSummary();
    shell.hidden = true;
    root.hidden = false;
    window.scrollTo(0,0);
  }};
}

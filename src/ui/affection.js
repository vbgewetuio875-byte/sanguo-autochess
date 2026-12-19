import { BOND_CHAPTERS } from "../core/affection-stories.js";
import { HERO_MAP } from "../core/heroes.js";
import { getPortraitUrl } from "./portraits.js";
import {
  AFFECTION_HERO_IDS,
  GIFTS,
  HEROINE_NAMES,
  TIER_NAMES,
  TIER_THEMES,
  affectionProgress,
  affectionTier,
  buyGift,
  completeDate,
  dateState,
  giveGift,
  isFavoriteGift,
  pickDateStory,
  rollAffectionDay,
  selectPortraitTier,
  storiesFor
} from "../core/affection.js";

function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function openAffection({ data, today, commit, rng }, refresh = () => {}) {
  const dialog = document.createElement("dialog");
  dialog.className = "affection-hall";
  dialog.setAttribute("aria-label", "红颜阁");
  let heroId = AFFECTION_HERO_IDS.find((id) => data().owned.includes(id)) || AFFECTION_HERO_IDS[0];
  let tab = "date";
  let toast = "";
  let banner = "";
  let story = null;

  function purse() {
    return data();
  }

  function syncDay() {
    const rolled = rollAffectionDay(purse(), today());
    if (!rolled.changed) return;
    if (commit(rolled.next)) refresh();
    else toast = "跨日刷新未能写入存档";
  }

  function flash(text) {
    toast = text;
  }

  function apply(result, keepStory = false) {
    if (!result.ok) {
      flash(result.message);
      draw();
      return;
    }
    if (!commit(result.next)) {
      flash("存档失败，请重试");
      draw();
      return;
    }
    banner = result.breakthrough?.text || "";
    flash(result.message);
    if (!keepStory) story = result.tierUp && BOND_CHAPTERS[heroId] ? {memory:result.tier} : null;
    refresh();
    draw();
  }

  function draw() {
    const record = purse();
    const hero = HERO_MAP[heroId];
    const bond = record.affection.heroes[heroId];
    const progress = affectionProgress(bond.xp);
    const unlocked = affectionTier(bond.xp);
    const known = record.owned.includes(heroId);
    const day = today();
    const visit = dateState(record.affection, day, heroId);
    const global = dateState(record.affection, day);
    const seen = record.affection.seenStories[heroId] || [];
    const portrait = getPortraitUrl(heroId, "./", bond.selectedTier) || getPortraitUrl(heroId, "./", 0);
    const stories = storiesFor(heroId);
    const gallery = TIER_NAMES.map((name, tier) => {
      const open = tier <= unlocked;
      const src = open ? getPortraitUrl(heroId, "./", tier) : "";
      const pressed = bond.selectedTier === tier;
      return `<button type="button" data-tier="${tier}" aria-pressed="${pressed}" aria-label="${escapeHtml(name)}${open ? "" : " 未解锁"}">
        ${src ? `<img alt="" src="${escapeHtml(src)}" draggable="false">` : `<span class="tier-lock">锁</span>`}
        <small>${escapeHtml(name)}</small>
      </button>`;
    }).join("");
    const storyList = stories.map((item) => {
      const done = seen.includes(item.id);
      return `<li class="${done ? "seen" : ""}">${escapeHtml(item.title)}${done ? " · 已体验" : ""}</li>`;
    }).join("");
    const gifts = GIFTS.map((gift) => {
      const favorite = isFavoriteGift(heroId, gift.id);
      const count = record.affection.gifts[gift.id];
      const price = `${gift.price} ${gift.currency === "yuanbao" ? "元宝" : "银两"}`;
      const full = bond.xp >= 1000;
      return `<article class="${favorite ? "favorite" : ""}">
        <header><b>${escapeHtml(gift.name)}</b>${favorite ? "<em>心仪</em>" : ""}</header>
        <p>${escapeHtml(gift.blurb)}</p>
        <small>好感 +${gift.xp}${favorite ? " · 心仪 ×1.5" : ""} · 持有 ${count}</small>
        <div>
          <button type="button" data-buy="${gift.id}">购买 · ${price}</button>
          <button type="button" data-give="${gift.id}" ${!known || count < 1 || full ? "disabled" : ""}>${full ? "好感已满（至死不渝）" : "赠送"}</button>
        </div>
      </article>`;
    }).join("");
    const rail = AFFECTION_HERO_IDS.map((id) => {
      const card = HERO_MAP[id];
      const mine = record.owned.includes(id);
      const face = getPortraitUrl(id) || getPortraitUrl(id, "./", 0);
      return `<button type="button" data-hero="${id}" aria-pressed="${id === heroId}" style="--accent:${escapeHtml(card.color)}">
        <img alt="" src="${escapeHtml(face)}" draggable="false">
        <span><b>${escapeHtml(card.name)}</b><small>${mine ? TIER_NAMES[affectionTier(record.affection.heroes[id].xp)] : "未结识"}</small></span>
      </button>`;
    }).join("");
    const datePanel = `<section class="date-panel">
      <p>今日还可约会 <b>${global.remaining}</b> / ${global.limit} 次 · 每人每日一次</p>
      ${known ? "" : "<p class=\"meet\">尚未结识，招募后方可约会、赠礼。</p>"}
      <ul>${storyList}</ul>
      <button type="button" data-date ${!known || !visit.available || progress.maxed ? "disabled" : ""}>${
        !known ? "尚未结识" : progress.maxed ? "好感已满（至死不渝）" : visit.dated ? "今日已赴约" : global.remaining < 1 ? "今日次数已用完" : "开始今日约会"
      }</button>
    </section>`;
    const chapters = BOND_CHAPTERS[heroId];
    const memories = chapters?.map(([title],i)=>`
      <button type="button" data-chapter="${i}" ${known && unlocked>i ? "" : "disabled"}>
        <small>${TIER_NAMES[i+1]}</small>　${escapeHtml(title)} ${known && unlocked>i ? "›" : "· 待解锁"}
      </button>`).join("");
    const veil = story ? renderStory(story) : "";
    const oldRail = dialog.querySelector(".heroine-rail");
    const scroll = [oldRail?.scrollLeft || 0, oldRail?.scrollTop || 0];
    dialog.innerHTML = `<header>
      <div><small>红尘相逢</small><h2>红颜阁</h2></div>
      <span class="affection-purse">银两 <b>${record.silver}</b>　元宝 <b>${record.yuanbao}</b></span>
      <button type="button" data-close aria-label="关闭">×</button>
    </header>
    ${banner ? `<p class="affection-banner ${banner.includes("花嫁") ? "bridal" : ""}" role="status">${escapeHtml(banner)}</p>` : ""}
    <div class="affection-layout" style="--accent:${escapeHtml(hero.color)}">
      <nav class="heroine-rail" aria-label="红颜">${rail}</nav>
      <section class="affection-stage">
        <button type="button" data-enlarge aria-label="查看大图"><img class="affection-portrait" alt="${escapeHtml(hero.name)}" src="${escapeHtml(portrait)}" draggable="false"></button>
        <div class="affection-name"><b>${escapeHtml(HEROINE_NAMES[heroId])}</b><span>${escapeHtml(hero.faction)} · ${escapeHtml(hero.roleTag)} · ${hero.stars}星</span></div>
        <p class="affection-level">${escapeHtml(progress.name)} · ${escapeHtml(progress.theme)}${progress.maxed ? "" : ` · ${progress.xp} / ${progress.ceil}`}</p>
        <div class="affection-meter" role="meter" aria-valuemin="0" aria-valuemax="1000" aria-valuenow="${progress.xp}" aria-label="好感 ${progress.xp}">
          <span style="width:${Math.round(progress.ratio * 100)}%"></span>
        </div>
        <div class="tier-gallery" aria-label="立绘">${gallery}</div>
      </section>
      <section class="affection-side">
        <nav class="affection-tabs">
          <button type="button" data-tab="date" aria-pressed="${tab === "date"}">每日约会</button>
          <button type="button" data-tab="gift" aria-pressed="${tab === "gift"}">赠送礼物</button>
          ${chapters ? `<button type="button" data-tab="memory" aria-pressed="${tab === "memory"}">好感剧情</button>` : ""}
        </nav>
        ${tab === "memory" && chapters ? `<section class="date-panel bond-memories">${memories}</section>` : tab === "date" ? datePanel : `<div class="gift-list">${gifts}</div>`}
      </section>
    </div>
    <p class="affection-toast" role="status">${escapeHtml(toast)}</p>
    ${veil}`;
    dialog.querySelector(".heroine-rail").scrollTo(...scroll);
  }

  function renderStory(session) {
    if (session.memory) {
      const [title,body] = BOND_CHAPTERS[heroId][session.memory-1];
      return `<div class="date-veil" role="dialog" aria-label="${escapeHtml(title)}"><article>
        <img class="memory-art" alt="" src="${escapeHtml(getPortraitUrl(heroId,"./",session.memory))}">
        <small>${HEROINE_NAMES[heroId]} · ${TIER_NAMES[session.memory]}</small>
        <h3>${escapeHtml(title)}</h3><p>${escapeHtml(body)}</p>
        <button type="button" data-story-close>收起回忆</button>
      </article></div>`;
    }
    const item = session.story;
    if (session.result) {
      return `<div class="date-veil" role="dialog" aria-modal="true" aria-label="${escapeHtml(item.title)}">
        <article>
          <small>${escapeHtml(item.place)}</small>
          <h3>${escapeHtml(item.title)}</h3>
          <p class="date-reply">${escapeHtml(session.result.choice.reply)}</p>
          <p>好感 +${session.result.gained}${session.result.tierUp ? " · 情谊更进一步" : ""}</p>
          <button type="button" data-story-close>回到红颜阁</button>
        </article>
      </div>`;
    }
    return `<div class="date-veil" role="dialog" aria-modal="true" aria-label="${escapeHtml(item.title)}">
      <article>
        <small>${escapeHtml(item.place)}</small>
        <h3>${escapeHtml(item.title)}</h3>
        <p>${escapeHtml(item.opening)}</p>
        <div class="date-choices">${item.choices.map((choice, index) =>
          `<button type="button" data-choice="${index}"><span>${escapeHtml(choice.label)}</span><small>好感 +${choice.xp}</small></button>`
        ).join("")}</div>
        <button type="button" class="date-leave" data-story-close>改日再约</button>
      </article>
    </div>`;
  }

  dialog.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    if (button.dataset.close != null) {
      dialog.close();
      return;
    }
    if (button.dataset.enlarge != null) {
      const viewer = document.createElement("dialog");
      viewer.className = "bond-viewer";
      const close = document.createElement("button");
      close.setAttribute("aria-label","关闭大图");
      close.append(dialog.querySelector(".affection-portrait").cloneNode(true));
      viewer.append(close);
      viewer.addEventListener("click",()=>viewer.close());
      viewer.addEventListener("close",()=>viewer.remove(),{once:true});
      dialog.append(viewer);
      viewer.showModal();
      return;
    }
    if (button.dataset.hero) {
      heroId = button.dataset.hero;
      if (tab === "memory" && !BOND_CHAPTERS[heroId]) tab="date";
      story = null;
      banner = "";
      toast = "";
      draw();
      return;
    }
    if (button.dataset.chapter != null) {
      const memory = Number(button.dataset.chapter)+1;
      if (BOND_CHAPTERS[heroId]?.[memory-1] && purse().owned.includes(heroId) &&
          memory<=affectionTier(purse().affection.heroes[heroId].xp)) {
        story = {memory};
        draw();
      }
      return;
    }
    if (button.dataset.tab) {
      tab = button.dataset.tab;
      draw();
      return;
    }
    if (button.dataset.tier != null) {
      const tier = Number(button.dataset.tier);
      const unlocked = affectionTier(purse().affection.heroes[heroId].xp);
      if (tier > unlocked) {
        flash(tier === 4 ? "抵达「至死不渝」后解锁花嫁立绘" : `好感达到「${TIER_NAMES[tier]}」后解锁这张立绘`);
        draw();
        return;
      }
      apply(selectPortraitTier(purse(), heroId, tier));
      return;
    }
    if (button.dataset.buy) {
      apply(buyGift(purse(), button.dataset.buy));
      return;
    }
    if (button.dataset.give) {
      apply(giveGift(purse(), heroId, button.dataset.give));
      return;
    }
    if (button.dataset.date != null) {
      const record = purse();
      if (!record.owned.includes(heroId)) {
        flash("尚未结识，招募后方可约会");
        draw();
        return;
      }
      const visit = dateState(record.affection, today(), heroId);
      if (!visit.available) {
        flash(visit.dated ? "今日已与她赴约" : "今日约会次数已用完");
        draw();
        return;
      }
      const picked = pickDateStory(record.affection, heroId, rng());
      story = { story: picked, result: null };
      toast = "";
      draw();
      dialog.querySelector("[data-choice]")?.focus();
      return;
    }
    if (button.dataset.choice != null && story?.story && !story.result) {
      const result = completeDate(purse(), heroId, Number(button.dataset.choice), today(), story.story.id);
      if (!result.ok) {
        story = null;
        flash(result.message);
        draw();
        return;
      }
      if (!commit(result.next)) {
        flash("存档失败，这次约会没有记下");
        draw();
        return;
      }
      story = { story: result.story, result };
      banner = result.breakthrough?.text || "";
      toast = result.message;
      refresh();
      draw();
      return;
    }
    if (button.dataset.storyClose != null) {
      const level = story?.result?.tierUp && story.result.tier;
      story = level && BOND_CHAPTERS[heroId] ? {memory:level} : null;
      draw();
    }
  });

  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  syncDay();
  draw();
  dialog.showModal();
  const timer = setInterval(() => {
    if (!dialog.open) return;
    const before = purse().affection.dateDay;
    syncDay();
    if (purse().affection.dateDay !== before) draw();
  }, 1000);
  dialog.addEventListener("close", () => clearInterval(timer));
}

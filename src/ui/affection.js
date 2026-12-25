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
import { after } from "../api/client.js";

function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function openAffection({ data, today, commit, rng, name, playerName, affectionActions }, refresh = () => {}) {
  const dialog = document.createElement("dialog");
  dialog.className = "affection-hall";
  dialog.setAttribute("aria-label", "红颜阁");
  let heroId = AFFECTION_HERO_IDS.find((id) => data().owned.includes(id)) || AFFECTION_HERO_IDS[0];
  let tab = "date";
  let toast = "";
  let banner = "";
  let story = null;

  function currentPlayerName() {
    const raw = typeof playerName === "function" ? playerName() : (playerName ?? name);
    const text = typeof raw === "string" ? raw.trim() : "";
    return text || "主角";
  }

  function formatLine(text) {
    return String(text ?? "").replaceAll("{name}", currentPlayerName());
  }

  function speakerLabel(speaker) {
    if (speaker === "player") return currentPlayerName();
    if (speaker === "heroine") return HEROINE_NAMES[heroId] || HERO_MAP[heroId]?.name || "红颜";
    return "旁白";
  }

  function purse() {
    return data();
  }

  function syncDay() {
    if (affectionActions) return;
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
    if (!affectionActions && !commit(result.next)) {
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
    const totalSegs = item.segments.length;
    const seg = item.segments[Math.min(session.segIndex, totalSegs - 1)];
    const pName = currentPlayerName();
    const hName = HEROINE_NAMES[heroId] || HERO_MAP[heroId]?.name || "";
    const heroineFallback = getPortraitUrl(heroId, "./", 0) || `./assets/portraits/${heroId}.png`;
    let activeSpeaker = "narrator";
    let bodyHtml = "";
    const isDone = session.phase === "done" && session.result;

    if (isDone) {
      const totalXp = session.result.totalXp ?? session.result.gained;
      const resonance = totalXp === 60 ? "心意相通" : totalXp >= 45 ? "情意绵绵" : "温情相伴";
      bodyHtml = `
        <div class="date-speaker"><b>${escapeHtml(hName)} · 心意结算</b><span class="date-progress">${resonance}</span></div>
        <p class="date-reply">${escapeHtml(formatLine(item.closing))}</p>
        <p class="date-summary">本次约会累计好感 <b>+${session.result.gained}</b>${session.result.tierUp ? ` · 突破至「${escapeHtml(TIER_NAMES[session.result.tier])}」` : ""}</p>
        <footer class="date-actions"><button type="button" class="date-primary" data-story-close>回到红颜阁</button></footer>`;
    } else if (session.phase === "choice") {
      bodyHtml = `
        <div class="date-speaker"><b>心意抉择 · ${session.segIndex + 1} / ${totalSegs}</b><span class="date-progress">请凭心意回应</span></div>
        <p class="date-prompt">${escapeHtml(formatLine(seg.prompt))}</p>
        <div class="date-choices">${seg.choices.map((choice, index) =>
          `<button type="button" data-choice="${index}"><em class="choice-tag">${"甲乙丙"[index] || index + 1}</em><span>${escapeHtml(formatLine(choice.label))}</span></button>`
        ).join("")}</div>`;
    } else {
      const isReply = session.phase === "reply";
      const chosen = isReply ? seg.choices[session.picks[session.segIndex]] : null;
      const lines = isReply ? (chosen?.reply || []) : seg.lines;
      const idx = Math.max(0, Math.min(session.lineIndex, Math.max(0, lines.length - 1)));
      const [speaker, text] = lines[idx] || ["narrator", ""];
      activeSpeaker = speaker;
      const isLastSeg = session.segIndex + 1 >= totalSegs;
      const isLastLine = idx + 1 >= lines.length;
      const skipLabel = isReply ? (isLastSeg ? "直接结算" : "下一幕") : "跳至选项";
      const nextLabel = isReply && isLastSeg && isLastLine ? "完成约会　›" : "继续　›";
      bodyHtml = `
        <div class="date-speaker"><b>${escapeHtml(speakerLabel(speaker))}</b><span class="date-progress">${idx + 1} / ${lines.length}</span></div>
        <p class="date-line">${escapeHtml(formatLine(text))}</p>
        <footer class="date-actions">
          <button type="button" data-date-prev ${idx === 0 ? "disabled" : ""}>上一步</button>
          <button type="button" data-date-skip>${skipLabel}</button>
          <button type="button" class="date-primary" data-date-next>${nextLabel}</button>
        </footer>`;
    }

    const leftState = activeSpeaker === "heroine" ? "listening" : "speaking";
    const rightState = activeSpeaker === "player" ? "listening" : "speaking";
    const stepText = isDone ? "约会圆满" : `第 ${session.segIndex + 1} / ${totalSegs} 幕`;

    return `<div class="date-veil" role="dialog" aria-modal="true" aria-label="${escapeHtml(item.title)}">
      <article class="date-theater">
        <header class="date-header">
          <div><small>${escapeHtml(item.place)}</small><h3>${escapeHtml(item.title)}</h3></div>
          <div class="date-header-side">
            <span class="date-step">${stepText}</span>
            ${isDone ? "" : `<button type="button" class="date-leave" data-story-close>改日再约</button>`}
          </div>
        </header>
        <div class="date-actors" aria-hidden="true">
          <figure class="date-actor left ${leftState}">
            <img src="./assets/story/lin.png" alt="${escapeHtml(pName)}" draggable="false">
          </figure>
          <figure class="date-actor right ${rightState}">
            <img src="./assets/story/${escapeHtml(heroId)}-full.png" data-fallback="${escapeHtml(heroineFallback)}" alt="${escapeHtml(hName)}" draggable="false">
          </figure>
        </div>
        <section class="date-speech" aria-live="polite">${bodyHtml}</section>
      </article>
    </div>`;
  }

  function settleDateSession() {
    if (!story?.story) return;
    const finish = result => {
      if (!dialog.isConnected) return;
      if (!result.ok) {
        story = null;
        flash(result.message);
        draw();
        return;
      }
      if (!affectionActions && !commit(result.next)) {
        flash("存档失败，这次约会没有记下");
        draw();
        return;
      }
      story = { ...story, phase: "done", result };
      banner = result.breakthrough?.text || "";
      toast = result.message;
      refresh();
      draw();
      dialog.querySelector(".date-theater [data-story-close]")?.focus();
    };
    if (affectionActions) {
      after(affectionActions.completeDate(story.dateId, heroId, story.picks), finish);
    } else {
      finish(completeDate(purse(), heroId, story.picks, today(), story.story.id));
    }
  }

  dialog.addEventListener("error", (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || !img.dataset.fallback || img.dataset.fallbackApplied === "1") return;
    img.dataset.fallbackApplied = "1";
    img.src = img.dataset.fallback;
    img.closest(".date-actor")?.classList.add("is-bust");
  }, true);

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
      if (affectionActions) {
        button.disabled = true;
        after(affectionActions.selectPortrait(heroId, tier), res => dialog.isConnected && apply(res));
      } else {
        apply(selectPortraitTier(purse(), heroId, tier));
      }
      return;
    }
    if (button.dataset.buy) {
      if (affectionActions) {
        button.disabled = true;
        after(affectionActions.buyGift(button.dataset.buy), res => dialog.isConnected && apply(res));
      } else {
        apply(buyGift(purse(), button.dataset.buy));
      }
      return;
    }
    if (button.dataset.give) {
      if (affectionActions) {
        button.disabled = true;
        after(affectionActions.giveGift(heroId, button.dataset.give), res => dialog.isConnected && apply(res));
      } else {
        apply(giveGift(purse(), heroId, button.dataset.give));
      }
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
      if (affectionActions) {
        button.disabled = true;
        after(affectionActions.startDate(heroId), res => {
          if (!dialog.isConnected) return;
          if (!res.ok) {
            flash(res.message);
            draw();
            return;
          }
          story = { dateId: res.dateId, story: res.story, segIndex: 0, phase: "lines", lineIndex: 0, picks: [], result: null };
          toast = "";
          draw();
          dialog.querySelector("[data-date-next]")?.focus();
        });
        return;
      }
      const picked = pickDateStory(record.affection, heroId, rng());
      story = { story: picked, segIndex: 0, phase: "lines", lineIndex: 0, picks: [], result: null };
      toast = "";
      draw();
      dialog.querySelector("[data-date-next]")?.focus();
      return;
    }
    if (button.dataset.datePrev != null && story?.story && (story.phase === "lines" || story.phase === "reply")) {
      if (story.lineIndex > 0) {
        story.lineIndex -= 1;
        draw();
        dialog.querySelector("[data-date-next]")?.focus();
      }
      return;
    }
    if (button.dataset.dateSkip != null && story?.story) {
      if (story.phase === "lines") {
        story.phase = "choice";
        story.lineIndex = 0;
        draw();
        dialog.querySelector("[data-choice]")?.focus();
      } else if (story.phase === "reply") {
        if (story.segIndex + 1 < story.story.segments.length) {
          story.segIndex += 1;
          story.phase = "lines";
          story.lineIndex = 0;
          draw();
          dialog.querySelector("[data-date-next]")?.focus();
        } else {
          settleDateSession();
        }
      }
      return;
    }
    if (button.dataset.dateNext != null && story?.story) {
      const seg = story.story.segments[story.segIndex];
      if (story.phase === "lines") {
        if (story.lineIndex + 1 < seg.lines.length) {
          story.lineIndex += 1;
          draw();
          dialog.querySelector("[data-date-next]")?.focus();
        } else {
          story.phase = "choice";
          story.lineIndex = 0;
          draw();
          dialog.querySelector("[data-choice]")?.focus();
        }
      } else if (story.phase === "reply") {
        const chosen = seg.choices[story.picks[story.segIndex]];
        const replyLines = chosen?.reply || [];
        if (story.lineIndex + 1 < replyLines.length) {
          story.lineIndex += 1;
          draw();
          dialog.querySelector("[data-date-next]")?.focus();
        } else if (story.segIndex + 1 < story.story.segments.length) {
          story.segIndex += 1;
          story.phase = "lines";
          story.lineIndex = 0;
          draw();
          dialog.querySelector("[data-date-next]")?.focus();
        } else {
          settleDateSession();
        }
      }
      return;
    }
    if (button.dataset.choice != null && story?.story && story.phase === "choice") {
      const idx = Number(button.dataset.choice);
      const seg = story.story.segments[story.segIndex];
      if (!Number.isInteger(idx) || !seg?.choices?.[idx]) return;
      story.picks[story.segIndex] = idx;
      story.phase = "reply";
      story.lineIndex = 0;
      draw();
      dialog.querySelector("[data-date-next]")?.focus();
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

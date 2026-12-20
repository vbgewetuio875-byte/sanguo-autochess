// 好感纯逻辑：等级、礼物、每日约会与立绘档位。禁止 DOM、localStorage、Date 与 Math.random。

import { DATE_STORIES, GIFT_LINES, storiesFor } from "./affection-stories.js";
import { recordDailyTask } from "./daily.js";

export const AFFECTION_HERO_IDS = Object.freeze([
  "dongbai", "hetaihou", "diaochan", "zhenji", "daqiao", "xiaoqiao", "huangyueying", "caiwenji", "lvlingqi"
]);

export const HEROINE_NAMES = Object.freeze({
  huangyueying: "黄月英", caiwenji: "蔡文姬", lvlingqi: "吕玲绮",
  dongbai: "董白",
  hetaihou: "何太后",
  diaochan: "貂蝉",
  zhenji: "甄姬",
  daqiao: "大乔",
  xiaoqiao: "小乔"
});

export const AFFECTION_TIERS = Object.freeze([0, 100, 300, 600, 1000]);
export const MAX_AFFECTION_XP = 1000;
export const TIER_NAMES = Object.freeze(["陌生", "亲近", "熟悉", "亲密", "至死不渝"]);
export const TIER_THEMES = Object.freeze(["原立绘", "庭院日光", "月下灯火", "烛光闺房", "花嫁誓约"]);
export const DAILY_DATE_LIMIT = 3;

export const GIFTS = Object.freeze([
  Object.freeze({ id: "tea_cake", name: "桂花茶点", currency: "silver", price: 200, xp: 15, blurb: "江南酥点配新焙桂花茶，清甜可口。" }),
  Object.freeze({ id: "silk_fan", name: "锦绣团扇", currency: "silver", price: 500, xp: 30, blurb: "苏绣丝绢团扇，轻摇间暗香浮动。" }),
  Object.freeze({ id: "jade_hairpin", name: "碧玉步摇", currency: "silver", price: 1200, xp: 60, blurb: "羊脂碧玉雕琢步摇，流苏摇曳生姿。" }),
  Object.freeze({ id: "west_perfume", name: "西域沉香", currency: "yuanbao", price: 60, xp: 90, blurb: "异域进贡名贵香料，余韵幽长。" }),
  Object.freeze({ id: "phoenix_brooch", name: "金凤锦钗", currency: "yuanbao", price: 150, xp: 160, blurb: "赤金镶宝凤钗，华贵典雅。" }),
  Object.freeze({ id: "eternal_ring", name: "同心誓约戒", currency: "yuanbao", price: 300, xp: 260, blurb: "镌刻双鲤同心纹的誓约指环，情比金坚。" })
]);

export const FAVORITE_GIFTS = Object.freeze({
  huangyueying: Object.freeze(["tea_cake","silk_fan"]),
  caiwenji: Object.freeze(["jade_hairpin","tea_cake"]),
  lvlingqi: Object.freeze(["west_perfume","eternal_ring"]),
  dongbai: Object.freeze(["west_perfume", "jade_hairpin"]),
  hetaihou: Object.freeze(["phoenix_brooch", "west_perfume"]),
  diaochan: Object.freeze(["silk_fan", "eternal_ring"]),
  zhenji: Object.freeze(["jade_hairpin", "tea_cake"]),
  daqiao: Object.freeze(["tea_cake", "phoenix_brooch"]),
  xiaoqiao: Object.freeze(["silk_fan", "tea_cake"])
});

const GIFT_IDS = Object.freeze(GIFTS.map((gift) => gift.id));
const GIFT_MAP = Object.freeze(Object.fromEntries(GIFTS.map((gift) => [gift.id, gift])));
const STARTER_GIFTS = Object.freeze({ tea_cake: 2, silk_fan: 1 });
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function isFavoriteGift(heroId, giftId) {
  return (FAVORITE_GIFTS[heroId] || []).includes(giftId);
}

export function affectionTier(xp) {
  const value = clampXp(xp);
  let tier = 0;
  for (let i = 0; i < AFFECTION_TIERS.length; i += 1) {
    if (value >= AFFECTION_TIERS[i]) tier = i;
  }
  return tier;
}

export function affectionProgress(xp) {
  const value = clampXp(xp);
  const tier = affectionTier(value);
  const floor = AFFECTION_TIERS[tier];
  const maxed = value >= MAX_AFFECTION_XP;
  const ceil = maxed ? MAX_AFFECTION_XP : AFFECTION_TIERS[tier + 1];
  const span = Math.max(1, ceil - floor);
  return {
    xp: value,
    tier,
    name: TIER_NAMES[tier],
    theme: TIER_THEMES[tier],
    floor,
    ceil,
    into: value - floor,
    ratio: maxed ? 1 : (value - floor) / span,
    maxed
  };
}

function clampXp(value) {
  if (!Number.isSafeInteger(value)) return 0;
  return Math.min(MAX_AFFECTION_XP, Math.max(0, value));
}

function validDay(day) {
  return typeof day === "string" && DAY.test(day);
}

function giftCounts(source, starter) {
  const counts = {};
  for (const id of GIFT_IDS) {
    const value = starter ? (STARTER_GIFTS[id] || 0) : source?.[id];
    counts[id] = Number.isSafeInteger(value) && value > 0 ? value : 0;
  }
  return counts;
}

function sanitizeDated(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const id of list) {
    if (!AFFECTION_HERO_IDS.includes(id) || out.includes(id)) continue;
    out.push(id);
    if (out.length === DAILY_DATE_LIMIT) break;
  }
  return out;
}

function sanitizeSeen(heroId, list) {
  if (!Array.isArray(list)) return [];
  const valid = new Set(storiesFor(heroId).map((item) => item.id));
  const out = [];
  for (const id of list) {
    if (!valid.has(id)) continue;
    const at = out.indexOf(id);
    if (at >= 0) out.splice(at, 1);
    out.push(id);
  }
  return out;
}

export function normalizeAffection(raw) {
  const fresh = raw == null;
  const source = !fresh && raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const heroes = {};
  const heroSource = source.heroes && typeof source.heroes === "object" ? source.heroes : {};
  for (const id of AFFECTION_HERO_IDS) {
    const record = Object.prototype.hasOwnProperty.call(heroSource, id) ? heroSource[id] : null;
    const xp = clampXp(record?.xp);
    const requested = record?.selectedTier;
    const unlocked = affectionTier(xp);
    const selectedTier = Number.isInteger(requested) && requested > 0 ? Math.min(unlocked, requested) : 0;
    heroes[id] = { xp, selectedTier };
  }
  const seenStories = {};
  const seenSource = source.seenStories && typeof source.seenStories === "object" ? source.seenStories : {};
  for (const id of AFFECTION_HERO_IDS) {
    const seen = sanitizeSeen(id, seenSource[id]);
    if (seen.length) seenStories[id] = seen;
  }
  const dateOk = validDay(source.dateDay);
  return {
    heroes,
    gifts: giftCounts(fresh ? null : source.gifts, fresh),
    dateDay: dateOk ? source.dateDay : "",
    datedToday: dateOk ? sanitizeDated(source.datedToday) : [],
    seenStories
  };
}

function copyHeroes(heroes) {
  return Object.fromEntries(AFFECTION_HERO_IDS.map((id) => [id, { ...heroes[id] }]));
}

function stamp(data, affection) {
  return { ...data, affection };
}

function refuse(data, message) {
  return { ok: false, next: data, message };
}

function owned(data, heroId) {
  return Array.isArray(data?.owned) && data.owned.includes(heroId);
}

export function portraitTierMap(affection) {
  const normalized = normalizeAffection(affection);
  const map = {};
  for (const id of AFFECTION_HERO_IDS) {
    const tier = normalized.heroes[id].selectedTier;
    if (tier >= 1 && tier <= 4) map[id] = tier;
  }
  return map;
}

export function selectPortraitTier(data, heroId, tier) {
  const affection = normalizeAffection(data?.affection);
  if (!AFFECTION_HERO_IDS.includes(heroId)) return refuse(data, "这位武将暂未开放好感");
  const hero = affection.heroes[heroId];
  const unlocked = affectionTier(hero.xp);
  if (!Number.isInteger(tier) || tier < 0 || tier > unlocked) return refuse(data, "该立绘尚未解锁");
  const heroes = copyHeroes(affection.heroes);
  heroes[heroId] = { ...hero, selectedTier: tier };
  return {
    ok: true,
    tier,
    next: stamp(data, { ...affection, heroes }),
    message: tier === 0 ? "已换回最初的模样" : `已换上「${TIER_NAMES[tier]}」立绘`
  };
}

export function buyGift(data, giftId, count = 1) {
  const gift = GIFT_MAP[giftId];
  const qty = count;
  if (!gift || !Number.isInteger(qty) || qty < 1 || qty > 99) return refuse(data, "无法购买该礼物");
  const cost = gift.price * qty;
  if (!Number.isSafeInteger(cost)) return refuse(data, "无法购买该礼物");
  const purse = gift.currency;
  const balance = Number.isSafeInteger(data?.[purse]) ? data[purse] : 0;
  if (balance < cost) return refuse(data, purse === "yuanbao" ? "元宝不足" : "银两不足");
  const affection = normalizeAffection(data?.affection);
  const gifts = { ...affection.gifts, [giftId]: affection.gifts[giftId] + qty };
  return {
    ok: true,
    cost,
    currency: purse,
    next: { ...data, [purse]: balance - cost, affection: { ...affection, gifts } },
    message: `购得${gift.name} ×${qty}`
  };
}

function applyXp(hero, amount) {
  const previousTier = affectionTier(hero.xp);
  const xp = Math.min(MAX_AFFECTION_XP, hero.xp + amount);
  const tier = affectionTier(xp);
  const tierUp = tier > previousTier;
  return {
    xp,
    selectedTier: tierUp ? tier : hero.selectedTier,
    gained: xp - hero.xp,
    tier,
    previousTier,
    tierUp
  };
}

function breakthrough(heroId, previousTier, tier) {
  if (tier <= previousTier) return null;
  const name = HEROINE_NAMES[heroId];
  return {
    tier,
    previousTier,
    bridal: tier === 4,
    text: tier === 4
      ? `${name}与你立下花嫁之约。至死不渝，此生不负。`
      : `${name}的好感突破至「${TIER_NAMES[tier]}」，新的立绘已经解锁。`
  };
}

export function giveGift(data, heroId, giftId) {
  const gift = GIFT_MAP[giftId];
  const affection = normalizeAffection(data?.affection);
  if (!gift || !AFFECTION_HERO_IDS.includes(heroId)) return refuse(data, "无法赠送这份礼物");
  if (!owned(data, heroId)) return refuse(data, "尚未结识，招募后方可赠礼");
  const hero = affection.heroes[heroId];
  if (hero.xp >= MAX_AFFECTION_XP) return refuse(data, "好感已满（至死不渝）");
  if (affection.gifts[giftId] < 1) return refuse(data, "背包里还没有这份礼物");
  const favorite = isFavoriteGift(heroId, giftId);
  const amount = favorite ? Math.round(gift.xp * 1.5) : gift.xp;
  const gained = applyXp(hero, amount);
  const heroes = copyHeroes(affection.heroes);
  heroes[heroId] = { xp: gained.xp, selectedTier: gained.selectedTier };
  const reaction = favorite ? GIFT_LINES[heroId].favorite : GIFT_LINES[heroId].normal;
  return {
    ok: true,
    favorite,
    gained: gained.gained,
    tier: gained.tier,
    previousTier: gained.previousTier,
    tierUp: gained.tierUp,
    breakthrough: breakthrough(heroId, gained.previousTier, gained.tier),
    reaction,
    next: stamp(data, {
      ...affection,
      heroes,
      gifts: { ...affection.gifts, [giftId]: affection.gifts[giftId] - 1 }
    }),
    message: `${reaction}（好感 +${gained.gained}）`
  };
}

function withDay(affection, day) {
  const base = normalizeAffection(affection);
  if (!validDay(day) || !(day > base.dateDay)) return base;
  return { ...base, dateDay: day, datedToday: [] };
}

export function rollAffectionDay(data, day) {
  const affection = normalizeAffection(data?.affection);
  const rolled = withDay(affection, day);
  if (rolled.dateDay === affection.dateDay && rolled.datedToday.length === affection.datedToday.length) {
    return { changed: false, affection, next: data };
  }
  return { changed: true, affection: rolled, next: stamp(data, rolled) };
}

export function dateState(affection, day, heroId = null) {
  const current = withDay(affection, day);
  const datedToday = current.datedToday.slice();
  const remaining = Math.max(0, DAILY_DATE_LIMIT - datedToday.length);
  const known = typeof heroId === "string" && AFFECTION_HERO_IDS.includes(heroId);
  const dated = known && datedToday.includes(heroId);
  return {
    day: validDay(day) ? day : "",
    dateDay: current.dateDay,
    datedToday,
    remaining,
    limit: DAILY_DATE_LIMIT,
    dated,
    available: known && validDay(day) && !dated && remaining > 0
  };
}

export function dateOpportunity(data, day) {
  const state = dateState(data?.affection, day);
  const ownedIds = Array.isArray(data?.owned) ? data.owned : [];
  const open = AFFECTION_HERO_IDS.filter((id) => ownedIds.includes(id) && !state.datedToday.includes(id));
  return { ...state, open, ready: Boolean(state.day && state.remaining > 0 && open.length) };
}

export function pickDateStory(affection, heroId, rng = null) {
  const stories = storiesFor(heroId);
  if (!stories.length) return null;
  const seen = normalizeAffection(affection).seenStories[heroId] || [];
  const unseen = stories.filter((item) => !seen.includes(item.id));
  const pool = unseen.length ? unseen : stories;
  let index = 0;
  if (rng && typeof rng.next === "function") {
    const roll = Number(rng.next());
    if (Number.isFinite(roll)) {
      const picked = Math.floor(roll * pool.length);
      index = picked >= 0 && picked < pool.length ? picked : 0;
    }
  } else if (!unseen.length) {
    const last = seen[seen.length - 1];
    const lastIndex = stories.findIndex((item) => item.id === last);
    index = lastIndex >= 0 ? (lastIndex + 1) % stories.length : 0;
  }
  return pool[index];
}

function remember(seen, storyId) {
  const next = (seen || []).filter((id) => id !== storyId);
  next.push(storyId);
  return next;
}

export function bestChoicesFor(story) {
  if (!Array.isArray(story?.segments)) return [];
  return story.segments.map((segment) => {
    let bestIndex = 0;
    let bestXp = -Infinity;
    segment.choices.forEach((choice, index) => {
      if (choice.xp > bestXp) {
        bestXp = choice.xp;
        bestIndex = index;
      }
    });
    return bestIndex;
  });
}

export function completeDate(data, heroId, choiceIndices, day, storyId = null) {
  if (!AFFECTION_HERO_IDS.includes(heroId)) return refuse(data, "这位武将暂未开放好感");
  if (!owned(data, heroId)) return refuse(data, "尚未结识，招募后方可约会");
  const affection = withDay(data?.affection, day);
  const state = dateState(affection, day, heroId);
  if (!state.available) {
    if (!validDay(day)) return refuse(data, "今日日期无效");
    if (state.dated) return refuse(data, "今日已与她赴约");
    return refuse(data, "今日约会次数已用完");
  }
  const story = storyId
    ? DATE_STORIES.find((item) => item.id === storyId && item.heroId === heroId) || null
    : pickDateStory(affection, heroId);
  if (!story || !Array.isArray(story.segments) || !story.segments.length) return refuse(data, "请选择一句回应");
  if (!Array.isArray(choiceIndices) || choiceIndices.length !== story.segments.length) {
    return refuse(data, "请完成全部回应选择");
  }
  const choices = [];
  let totalXp = 0;
  for (let i = 0; i < story.segments.length; i += 1) {
    const idx = choiceIndices[i];
    const choice = Number.isInteger(idx) ? story.segments[i].choices?.[idx] : null;
    if (!choice) return refuse(data, "请选择一句回应");
    choices.push(choice);
    totalXp += choice.xp;
  }
  const hero = affection.heroes[heroId];
  if (hero.xp >= MAX_AFFECTION_XP) return refuse(data, "好感已满（至死不渝）");
  const gained = applyXp(hero, totalXp);
  const heroes = copyHeroes(affection.heroes);
  heroes[heroId] = { xp: gained.xp, selectedTier: gained.selectedTier };
  const seenStories = { ...affection.seenStories, [heroId]: remember(affection.seenStories[heroId], story.id) };
  return {
    ok: true,
    story,
    choices,
    totalXp,
    gained: gained.gained,
    tier: gained.tier,
    previousTier: gained.previousTier,
    tierUp: gained.tierUp,
    breakthrough: breakthrough(heroId, gained.previousTier, gained.tier),
    next: recordDailyTask(stamp(data, {
      ...affection,
      heroes,
      seenStories,
      dateDay: day,
      datedToday: [...affection.datedToday, heroId]
    }), "date", day, 1),
    message: `${story.closing}（好感 +${gained.gained}）`
  };
}

export { DATE_STORIES, storiesFor, GIFT_LINES };

import { normalizeRoster } from "./recruit.js";
import { normalizeStages, PROLOGUE } from "./stages.js";
import { normalizeEquipment, ITEMS, bonus } from "./equipment.js";
import { HEROES, HERO_MAP } from "./heroes.js";

export const LIMIT = { level: 60, skill: 10 };
export const STATS = { might: "武力", intellect: "智力", command: "统率", troops: "兵力" };

// 每级武、智、统、兵；各技能效果每级增加的百分点。触发率和自损比例不变。
const curves = {
  yellowchief: [[2, 1, 1, 24], { multiplier: 6 }],
  luzhi:      [[1, 2, 3, 21], { damageMultiplier: 4, dealPenaltyRatio: 3 }],
  guanyu:     [[3, 1, 2, 23], { baseMultiplier: 6, bonusMultiplier: 8 }],
  zhangfei:   [[3, 1, 1, 33], { multiplier: 3 }],
  zhugeliang: [[1, 3, 2, 19], { multiplier: 5 }],
  dianwei:    [[3, 1, 1, 36], { multiplier: 10 }],
  zhaoyun:    [[3, 2, 2, 17], { dealBonusRatio: 4, takenReductionRatio: 3 }],
  zhouyu:     [[1, 3, 2, 21], { damageMultiplier: 5, dealPenaltyRatio: 3 }],
  huanggai:   [[2, 1, 2, 32], { dealBonusRatio: 4 }],
  liubei:     [[1, 2, 3, 26], { healRatio: 5, allyDealBonusRatio: 4 }],
  guojia:     [[1, 3, 2, 18], { takenReductionRatio: 4 }],
  xiahoudun:  [[2, 1, 3, 28], { damageMultiplier: 6 }],
  caocao:     [[2, 2, 3, 18], { enemyDealPenaltyRatio: 3, selfDealBonusRatio: 4 }],
  sunquan:    [[1, 2, 3, 27], { bonusRatio: 1 }]
};

export function normalizeTraining(data) {
  const count = (v, fallback) => Number.isSafeInteger(v) && v >= 0 ? v : fallback;
  const ranks = {};
  for (const { id } of HEROES) {
    const rank = data?.ranks?.[id];
    ranks[id] = {
      level: Math.min(LIMIT.level, count(rank?.level, 1) || 1),
      skill: Math.min(LIMIT.skill, count(rank?.skill, 1) || 1)
    };
  }
  const progress = normalizeStages(data);
  return { ...normalizeRoster(data), ...progress, ...normalizeEquipment(data), silver: count(data?.silver, 5000),
    prologueCleared: progress.stages[PROLOGUE]?.cleared === true, scrolls: count(data?.scrolls, 30), books: count(data?.books, 12), ranks };
}

export function trainedHero(id, { level, skill: rank }) {
  const base = HERO_MAP[id];
  const [growth, effects] = curves[id];
  const stats = { ...base.stats };
  Object.keys(STATS).forEach((k, i) => { stats[k] += growth[i] * (level - 1); });
  const skill = { ...base.skill, level: rank };
  const values = Object.entries(effects).map(([key, step]) => {
    const pct = Math.round(base.skill[key] * 100) + step * (rank - 1);
    skill[key] = pct / 100;
    return pct;
  });
  // 仅更新倍率，保留描述里的触发率、自损和连击概率。
  skill.description = skill.description.replace("（占位）", "").replace(
    id === "sunquan" ? /15%/ : /×\d+%/g,
    match => (match.startsWith("×") ? "×" : "") + values.shift() + "%"
  );
  return { ...base, level, growth, stats, skill };
}

export function trainingMap(data) {
  const map = Object.fromEntries(HEROES.filter(h => data.owned.includes(h.id)).map(({ id }) => [id, trainedHero(id, data.ranks[id])]));
  for (const item of ITEMS) {
    const record = data.gear[item.id];
    if (record.owner && map[record.owner]) map[record.owner].stats[item.stat] += bonus(item, record.level);
  }
  return map;
}

export function quote(data, id, type) {
  const current = data.ranks[id][type];
  const item = type === "level" ? "scrolls" : "books";
  const cost = type === "level" ? Math.ceil(current / 10) : current;
  const max = current >= LIMIT[type];
  const silver = current * (type === "level" ? 10 : 100);
  return { item, cost, silver, max, available: !max && data[item] >= cost && data.silver >= silver };
}

export function upgrade(data, id, type) {
  if (!Object.hasOwn(data.ranks, id) || !Object.hasOwn(LIMIT, type)) return data;
  const { item, cost, silver, available } = quote(data, id, type);
  if (!available) return data;
  const rank = data.ranks[id];
  return { ...data, silver: data.silver - silver, [item]: data[item] - cost,
    ranks: { ...data.ranks, [id]: { ...rank, [type]: rank[type] + 1 } } };
}

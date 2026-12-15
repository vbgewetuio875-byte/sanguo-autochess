import { normalizeCheckin } from "./checkin.js";
import { normalizeRoster } from "./recruit.js";
import { normalizeStages, PROLOGUE, SORCERY, ELITE } from "./stages.js";
import { normalizeEquipment, inventory, bonus, BRONZE, grantBronze, equip, equipped, enhance } from "./equipment.js";
import { HEROES, HERO_MAP } from "./heroes.js";

export const LIMIT = { level: 60, skill: 10 };
export const STATS = { might: "武力", intellect: "智力", command: "统率", troops: "兵力" };

// 每级武、智、统、兵；各技能效果每级增加的百分点。触发率和自损比例不变。
const curves = {
  hejin: [[3,1,3,32], { multiplier:5 }],
  liuhong: [[1,3,3,28], { dealBonusRatio:2 }],
  hetaihou: [[1,3,3,29], { healRatio:2 }],
  zhangrang: [[1,3,2,27], { dealPenaltyRatio:2 }],
  liru: [[1,3,3,27], { multiplier:5 }],
  niufu: [[3,1,2,32], { multiplier:5 }],
  dongzhuo: [[4,2,5,49], { bonusRatio:1 }],
  zhangjiao: [[2,4,5,42], { damageMultiplier: 6 }],
  zhangliang: [[3,1,3,32], { multiplier: 5 }],
  zhangbao: [[1,3,3,27], { dealPenaltyRatio: 2 }],
  zhujun: [[3,2,2,30], { multiplier: 5 }],
  huangfusong: [[2,2,3,31], { bonusRatio: 1 }],
  zhangmancheng: [[3, 1, 3, 32], { dealBonusRatio: 2 }],
  yellowchief: [[2, 1, 1, 24], { multiplier: 4 }],
  luzhi:      [[1, 3, 3, 30], { takenReductionRatio: 2 }],
  guanyu:     [[5, 2, 3, 40], { baseMultiplier: 6, bonusMultiplier: 8 }],
  zhangfei:   [[5, 2, 2, 47], { multiplier: 3 }],
  zhugeliang: [[2, 5, 3, 36], { multiplier: 5 }],
  dianwei:    [[5, 2, 2, 50], { multiplier: 10 }],
  zhaoyun:    [[5, 3, 3, 37], { dealBonusRatio: 4, takenReductionRatio: 3 }],
  zhouyu:     [[2, 5, 3, 38], { damageMultiplier: 5, dealPenaltyRatio: 3 }],
  huanggai:   [[4, 2, 3, 46], { dealBonusRatio: 4 }],
  liubei:     [[2, 3, 5, 43], { healRatio: 5, allyDealBonusRatio: 4 }],
  guojia:     [[2, 5, 3, 35], { takenReductionRatio: 4 }],
  xiahoudun:  [[3, 2, 5, 44], { damageMultiplier: 6 }],
  caocao:     [[3, 3, 5, 37], { enemyDealPenaltyRatio: 3, selfDealBonusRatio: 4 }],
  sunquan:    [[2, 3, 5, 42], { bonusRatio: 1 }]
};

export function normalizeTraining(data) {
  // 无存档时显式创建空库存。旧版存档缺少集合字段时仍按历史规则迁移。
  if (data == null) data = { owned: [], gear: {}, guide: "first" };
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
  const equipment = normalizeEquipment(data);
  const roster = normalizeRoster(data);
  // 老版本已通关第三关的存档补齐缺失铜装，保留原等级和归属。
  const missedGift = !Array.isArray(data?.discovered) && progress.stages[SORCERY]?.cleared && BRONZE.some(item => !equipment.discovered.includes(item.id));
  if (missedGift) {
    equipment.gear = grantBronze(equipment.gear);
    equipment.discovered = [...new Set([...equipment.discovered, ...inventory(equipment).map(item => item.template)])];
  }
  const catchUp = missedGift && !progress.stages[ELITE]?.cleared && roster.owned.includes("luzhi");
  return { checkin: normalizeCheckin(data?.checkin), guide: catchUp ? "oath" : ["oath", "wear", "forge", "study", "fourth", "first", "victory", "home", "draw", "arrival", "formation", "story", "train", "third"].includes(data?.guide) ? data.guide : null,
    ...roster, ...progress, ...equipment, silver: count(data?.silver, 5000),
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
    skill.type === "passive" ? /\d+%/ : /×\d+%/g,
    match => (match.startsWith("×") ? "×" : "") + values.shift() + "%"
  );
  return { ...base, level, growth, stats, skill };
}

export function trainingMap(data) {
  const map = Object.fromEntries(HEROES.filter(h => data.owned.includes(h.id)).map(({ id }) => [id, trainedHero(id, data.ranks[id])]));
  for (const item of inventory(data)) {
    const record = data.gear[item.id];
    if (record?.owner && map[record.owner]) map[record.owner].stats[item.stat] += bonus(item, record.level);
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
  if (!data.owned.includes(id) || !Object.hasOwn(data.ranks, id) || !Object.hasOwn(LIMIT, type)) return data;
  const { item, cost, silver, available } = quote(data, id, type);
  if (!available) return data;
  const rank = data.ranks[id];
  return { ...data, silver: data.silver - silver, [item]: data[item] - cost,
    ranks: { ...data.ranks, [id]: { ...rank, [type]: rank[type] + 1 } } };
}

export function trainLuzhi(data) {
  if (data.guide !== "train" || !data.owned.includes("luzhi")) return data;
  let next = data;
  // 使用普通升级的逐级计价。旧档若不足再升一级，保留余量。
  while (quote(next, "luzhi", "level").available) {
    next = upgrade(next, "luzhi", "level");
  }
  return { ...next, guide: "third" };
}

// 每一步先用同一纯函数预览，再由玩家确认；只扣实际完成的升级费用。
export function prepareElite(data) {
  if (!data.owned.includes("luzhi") || !data.stages[SORCERY]?.cleared) return data;
  let next = data;
  if (data.guide === "wear") {
    for (const item of BRONZE) {
      const worn = equipped(next, "luzhi", item.type);
      if (!worn && !next.gear[item.id]?.owner) next = equip(next, "luzhi", item.id);
    }
    return { ...next, guide: "forge" };
  }
  if (data.guide === "forge") {
    for (let level = 2; level <= 8; level++) {
      for (const { id } of BRONZE) {
        const piece = next.gear[id];
        if (piece?.owner === "luzhi" && piece.level < level) next = enhance(next, id);
      }
    }
    return { ...next, guide: "study" };
  }
  if (data.guide === "study") {
    while (next.ranks.luzhi.skill < 7) {
      const upgraded = upgrade(next, "luzhi", "skill");
      if (upgraded === next) break;
      next = upgraded;
    }
    return { ...next, guide: "fourth" };
  }
  return data;
}

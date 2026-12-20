import { normalizeAffection } from "./affection.js";
import { normalizeCheckin } from "./checkin.js";
import { normalizeDaily } from "./daily.js";
import { normalizeRoster } from "./recruit.js";
import { normalizeStages, PROLOGUE, SORCERY, ELITE } from "./stages.js";
import { normalizeEquipment, inventory, bonus, BRONZE, grantBronze, equip, equipped, enhance } from "./equipment.js";
import { HEROES, HERO_MAP } from "./heroes.js";

export const LIMIT = { level: 60, skill: 10 };
export const STATS = { might: "武力", intellect: "智力", command: "统率", troops: "兵力" };
export const DEFAULT_HOME_HERO = "luzhi";
export const HOME_HERO_MIN_STARS = 4;

export function isHomeHeroId(heroId) {
  const hero = typeof heroId === "string" ? HERO_MAP[heroId] : null;
  return Boolean(hero && hero.stars >= HOME_HERO_MIN_STARS);
}

export function resolveHomeHero(data) {
  return isHomeHeroId(data?.homeHero) ? data.homeHero : DEFAULT_HOME_HERO;
}

export function homeHeroChoices(data) {
  const owned = Array.isArray(data?.owned) ? data.owned : [];
  return HEROES.filter(hero => owned.includes(hero.id) && hero.stars >= HOME_HERO_MIN_STARS);
}

export function setHomeHero(data, heroId) {
  if (!data || !homeHeroChoices(data).some(hero => hero.id === heroId)) return data;
  if (data.homeHero === heroId) return data;
  return { ...data, homeHero: heroId };
}

// 每级武、智、统、兵；各技能效果每级增加的百分点。触发率和自损比例不变。
const curves = {
  zhenji: [[2,5,3,36], { dealBonusRatio:4 }],
  daqiao: [[2,5,3,38], { damageMultiplier:5 }],
  huangyueying: [[2,5,3,38], { damageMultiplier:1 }],
  ganning: [[5,2,3,45], { damageMultiplier:5 }],
  luxun: [[2,5,4,39], { multiplier:2 }],
  zhangliao: [[5,2,4,44], { dealPenaltyRatio:3, dealBonusRatio:4 }],
  simayi: [[2,5,4,41], { bonusRatio:1 }],
  guanping: [[3,1,3,30], { multiplier:5 }],
  lvlingqi: [[3,1,3,32], { multiplier:5 }],
  zhugezhan: [[1,3,3,30], { dealPenaltyRatio:2 }],
  liushan: [[1,3,3,31], { healRatio:2 }],
  shuchief: [[2,1,2,23], { bonusRatio:1 }],
  wuchief: [[2,1,2,22], { multiplier:4 }],
  weichief: [[2,1,2,24], { damageMultiplier:1 }],
  caopi: [[2,4,5,43], { damageMultiplier:5 }],
  caiwenji: [[2,5,3,37], { damageMultiplier:6 }],
  xiaoqiao: [[2,5,2,37], { damageMultiplier:5 }],
  panfeng: [[2,1,1,24], { multiplier:4 }],
  hanchief: [[2,1,2,25], { bonusRatio:1 }],
  liubian: [[1,3,2,28], { healRatio:2 }],
  liuxie: [[1,3,3,29], { dealBonusRatio:2 }],
  dongbai: [[2,3,2,28], { damageMultiplier:2 }],
  wangyun: [[1,3,3,27], { dealPenaltyRatio:2 }],
  yuanshao: [[2,5,4,41], { multiplier:5 }],
  diaochan: [[2,5,3,36], { damageMultiplier:6 }],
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

export const AWAKEN_COSTS = { 3:[40,60,80], 4:[20,30,50,60], 5:[10,20,30,40,50] };
export const ULTIMATE = {
  caopi:"逐臣 · 改为随机两名不同的敌人。",
  caiwenji:"绝音 · 同时永久封印被动技能。",
  zhenji: "流光 · 每次发动均惠及全体在场友军，按施法者智力计算。",
  daqiao: "倾国 · 令目标跳过接下来两次行动，重复命中刷新。",
  huangyueying: "天工 · 改为 3～6 段，结束后自身下次伤害增加智力的 50%。",
  ganning: "百骑 · 对全体敌人施放奇袭。",
  luxun: "燎原 · 改为 5～9 段。",
  zhangliao: "夺锋 · 永久偷取每个目标当前武力的 10%，可叠加，至少保留 1 点武力。",
  simayi: "狼顾 · 在场时每阵亡一名敌我武将，智力增加基础智力的 10%，整场叠加。",
  xiaoqiao: "余香 · 反击后令来源下次所受伤害增加 35%。",
  yuanshao: "箭乱 · 每个存活目标独立有 40% 概率混乱，下次行动有 50% 概率改为普攻队友。",
  diaochan: "倾城 · 无性别限制，两人各有 50% 概率混乱，下次行动有 50% 概率改为普攻队友。",
  guanyu: "追斩 · 武圣击败目标后，对另一名原在场敌人追加武力×120%的伤害。",
  zhangfei: "震军 · 咆哮追加第 4 段攻击。",
  zhugeliang: "余烬 · 火计使每个存活目标下次输出降低智力×40%。",
  dianwei: "背水 · 强袭后获得已付兵力两倍的下次受击减免。",
  zhaoyun: "护主 · 龙胆同时保护另一名兵力比例最低的队友，减免量相同。",
  zhouyu: "离心 · 反间的降伤也施加给其余在场敌人。",
  huanggai: "破釜 · 苦肉首次连发必定成功，仍需支付兵力。",
  liubei: "济世 · 仁德同时为所有在场队友恢复自身治疗标准的一半。",
  guojia: "授策 · 遗计同时使受保护队友下次伤害增加智力×45%。",
  xiahoudun: "震慑 · 刚烈使存活的攻击者下次伤害降低统率×50%。",
  caocao: "归心 · 奸雄同时为自身提供统率×50%的下次受击减免。",
  sunquan: "御衡 · 每回合开始获得智力×35%的下次受击减免，可累积。",
  zhangjiao: "连雷 · 雷击额外对另一名原在场敌人造成统率×80%的伤害。",
  dongzhuo: "暴政 · 兵力不高于一半时停止崩坏自损，并额外提高 20% 伤害。"
};

export function awakening(data, id) {
  const costs = AWAKEN_COSTS[HERO_MAP[id]?.stars] || [];
  const tier = data.ranks[id]?.tier || 0;
  const cost = costs[tier];
  const shards = data.shards[id] || 0;
  return { tier, cap: costs.length, cost, shards,
    available: !!cost && data.owned.includes(id) && shards >= cost };
}

export function normalizeTraining(data) {
  // 无存档时显式创建空库存。旧版存档缺少集合字段时仍按历史规则迁移。
  if (data == null) data = { owned: [], gear: {}, guide: "first" };
  const count = (v, fallback) => Number.isSafeInteger(v) && v >= 0 ? v : fallback;
  const ranks = {};
  for (const { id } of HEROES) {
    const rank = data?.ranks?.[id];
    ranks[id] = {
      tier: Math.min(AWAKEN_COSTS[HERO_MAP[id].stars]?.length || 0, count(rank?.tier, 0)),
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
    prologueCleared: progress.stages[PROLOGUE]?.cleared === true, scrolls: count(data?.scrolls, 30), books: count(data?.books, 12), ranks,
    affection: normalizeAffection(data?.affection), daily: normalizeDaily(data?.daily), homeHero: resolveHomeHero(data) };
}

export function trainedHero(id, { level, skill: rank, tier = 0 }) {
  const base = HERO_MAP[id];
  const [steps, effects] = curves[id];
  const growth = steps.map(step => step * (10 + tier) / 10);
  const stats = { ...base.stats };
  Object.keys(STATS).forEach((k, i) => { stats[k] += Math.round(growth[i] * (level - 1)) + steps[i] * tier; });
  const skill = { ...base.skill, level: rank, tier };
  const values = Object.entries(effects).map(([key, step]) => {
    const pct = Math.round(base.skill[key] * 100) + step * (rank - 1 + 2 * (skill.type === "passive" ? tier : Math.min(2, tier)));
    skill[key] = pct / 100;
    return pct;
  });
  // 仅更新倍率，保留描述里的触发率、自损和连击概率。
  skill.description = skill.description.replace("（占位）", "").replace(
    skill.type === "passive" ? /\d+%/ : /×\d+%/g,
    match => (match.startsWith("×") ? "×" : "") + values.shift() + "%"
  );
  if (tier >= 3 && skill.chance != null) {
    skill.chance = (Math.round(skill.chance * 100) + 10) / 100;
    skill.description = skill.description.replace(/\d+%/, Math.round(skill.chance * 100) + "%");
    if (tier >= 4) skill.description += " 首回合满足条件必发。";
  }
  if (tier === 5) {
    if (skill.minHits) {
      const range = skill.minHits + "～" + skill.maxHits;
      [skill.minHits, skill.maxHits] = id === "luxun" ? [5,9] : [3,6];
      skill.description = skill.description.replace(range, skill.minHits + "～" + skill.maxHits);
    }
    if (id === "caopi") skill.description = skill.description.replace("伤害来源","随机两名敌人");
    if (id === "caiwenji") skill.description = skill.description.replace("非被动技能","全部技能");
    if (id === "ganning") skill.description = skill.description.replace("当前敌人","全体敌人");
    if (id === "zhangfei") {
      skill.hits = 4;
      skill.description = skill.description.replace("3 段", "4 段");
    }
    if (id === "zhenji") skill.description = skill.description.replace("自身","我方全体");
    if (id === "daqiao") skill.description = skill.description.replace("，令其跳过下次行动","");
    if (id === "diaochan") skill.description = skill.description.replace("男性敌将","敌将");
    skill.description += " " + ULTIMATE[id];
  }
  return { ...base, level, tier, growth, stats, skill };
}

export function trainingMap(data) {
  const map = Object.fromEntries(HEROES.filter(h => data.owned.includes(h.id)).map(({ id }) => [id, {...trainedHero(id, data.ranks[id]), worn:[], gear:[]}]));
  for (const item of inventory(data)) {
    const record = data.gear[item.id];
    if (record?.owner && map[record.owner]) {
      map[record.owner].stats[item.stat] += bonus(item, record.level);
      map[record.owner].worn.push(item.template);
      map[record.owner].gear.push({ template: item.template, name: item.name, level: record.level, effect: item.effect });
    }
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
  if (type === "tier") {
    const { tier, cost, shards, available } = awakening(data, id);
    if (!available) return data;
    return { ...data, shards: { ...data.shards, [id]: shards - cost },
      ranks: { ...data.ranks, [id]: { ...data.ranks[id], tier: tier + 1 } } };
  }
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

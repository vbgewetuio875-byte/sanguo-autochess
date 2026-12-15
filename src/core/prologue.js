import { trainedHero } from "./training.js";
import { SORCERY, ELITE, PURSUIT, VANGUARD, BARRICADE, BOSS, HARD_ELITE, HARD_BOSS } from "./stages.js";
import { runBattle } from "./battle.js";
import { assignHeroToSlot, createEmptyFormation, cloneFormation, MAX_STARTERS, MAX_RESERVES } from "./rules.js";
import { HERO_MAP } from "./heroes.js";

function soldier(id, suffix) {
  return {
    id, stars: 2, name: "黄巾兵" + suffix, faction: "群", color: "#db9f32", emblem: "黄",
    stats: { might: 54, intellect: 24, command: 32, troops: 270 },
    skill: {
      id: "rush", name: "猛击", type: "attack", kind: "single_strike",
      timing: "replace_attack", stat: "might", chance: 0.3, multiplier: 1.3,
      description: "攻击时有 30% 概率改为猛击，对单个目标造成武力×130%伤害。"
    }
  };
}

export const PATROL = {
  yellow_a: soldier("yellow_a", "甲"),
  yellow_b: soldier("yellow_b", "乙")
};

export function placeStrategist() {
  return assignHeroToSlot(createEmptyFormation(), "starters", 0, "main", 0, "zhugeliang").formation;
}

export function firstEncounter(heroMap = HERO_MAP, playerFormation = placeStrategist()) {
  const enemyFormation = createEmptyFormation();
  Object.keys(PATROL).forEach((id, i) => { enemyFormation.starters[i].mainId = id; });
  return runBattle({ heroMap, enemyHeroMap: PATROL, playerFormation, enemyFormation, seed: 2026 });
}

// 第二关使用实际编队，两名追兵的强度按未养成的卢植单独上阵设计。
export function pursuitEncounter(heroMap, playerFormation) {
  const enemyFormation = createEmptyFormation();
  const enemies = {};
  Object.values(PATROL).forEach((unit, i) => {
    enemyFormation.starters[i].mainId = unit.id;
    enemies[unit.id] = { ...unit, stats: { ...unit.stats, might: 43, troops: 235 } };
  });
  return runBattle({ heroMap, enemyHeroMap: enemies, playerFormation, enemyFormation, seed: 2027 });
}

export const MAGE = {
  id: "yellow_mage", name: "黄巾术士", stars: 2, faction: "群", emblem: "符", color: "#b67629",
  stats: { might: 27, intellect: 65, command: 46, troops: 230 },
  skill: {
    id: "yellow_charm", name: "符火", type: "attack", kind: "single_strike",
    timing: "replace_attack", stat: "intellect", chance: 0.18, multiplier: 1.2,
    description: "攻击时有 18% 概率施放符火，对单个目标造成智力×120%伤害。"
  }
};
// 第三关独立调强，不影响第一关和精英关模板。
const sentries = [PATROL.yellow_a, MAGE].map((unit, i) => ({
  ...unit, stats: { ...unit.stats, troops: i ? 310 : 360 }
}));

// 精英关独立敌军模板，不改变招募所得黄巾统领或前几关。
const eliteGuard = [
  { ...PATROL.yellow_a, stats: { ...PATROL.yellow_a.stats, might: 102, troops: 660 } },
  { ...HERO_MAP.yellowchief, stats: { ...HERO_MAP.yellowchief.stats, might: 122, troops: 1400 } },
  { ...MAGE, stats: { ...MAGE.stats, intellect: 112, troops: 560 } }
];

export const STRONGMAN = {
  id: "yellow_strong", name: "黄巾力士", stars: 2, faction: "群", emblem: "力", color: "#c4792d",
  stats: { might: 68, intellect: 18, command: 40, troops: 420 },
  skill: {
    id: "heavy_blow", name: "撼地", type: "attack", kind: "single_strike",
    timing: "replace_attack", stat: "might", chance: 0.18, multiplier: 1.4,
    description: "攻击时有 18% 概率施展撼地，对单个目标造成武力×140%伤害。"
  }
};

function strongman(might, troops, id = STRONGMAN.id) {
  return { ...STRONGMAN, id, stats: { ...STRONGMAN.stats, might, troops } };
}

function veteran(unit, might, intellect, command, troops) {
  return { ...unit, stats:{ might, intellect, command, troops } };
}

const encounters = {
  [HARD_ELITE]: { seed:3034, units:[
    veteran(PATROL.yellow_a,175,65,124,1760),
    veteran(HERO_MAP.yellowchief,215,106,182,2730),
    veteran(MAGE,70,194,133,1520)
  ] },
  [HARD_BOSS]: { seed:3037, units:[
    veteran(HERO_MAP.yellowchief,228,108,187,2640),
    veteran(HERO_MAP.zhangmancheng,259,164,241,3690),
    veteran(STRONGMAN,234,72,160,2470)
  ] },
  [BOSS]: { seed: 2032, units: [
    { ...HERO_MAP.yellowchief, stats: { ...HERO_MAP.yellowchief.stats, might: 138, troops: 1350 } },
    { ...HERO_MAP.zhangmancheng, stats: { might: 152, intellect: 86, command: 145, troops: 1980 } },
    strongman(142, 1270)
  ] },
  [SORCERY]: { seed: 2028, units: sentries },
  [ELITE]: { seed: 2029, units: eliteGuard },
  [VANGUARD]: { seed: 2030, units: [eliteGuard[0], strongman(128, 1480), eliteGuard[2]] },
  [BARRICADE]: { seed: 2031, units: [strongman(122, 1120, "yellow_strong_b"), strongman(136, 1560),
    { ...MAGE, stats: { ...MAGE.stats, intellect: 120, troops: 640 } }] }
};

// 只修改本场编队副本。已上阵的诸葛亮保留副将，副将位的诸葛亮临时转任主将。
export function withStrategist(formation) {
  const copy = cloneFormation(formation);
  const squads = [...copy.starters, ...copy.reserves].filter(s => s.mainId);
  const mainId = "zhugeliang";
  const lead = squads.find(s => s.mainId === mainId) || { mainId, deputyIds: [] };
  for (const squad of squads) squad.deputyIds = squad.deputyIds.filter(id => id !== mainId);
  const ordered = [lead, ...squads.filter(s => s !== lead)];
  const result = createEmptyFormation();
  ordered.slice(0, MAX_STARTERS).forEach((s,i) => { result.starters[i] = s; });
  result.reserves = ordered.slice(MAX_STARTERS, MAX_STARTERS + MAX_RESERVES);
  return result;
}

function strategist(owned) {
  const guest = trainedHero("zhugeliang", { level: 35, skill: 5 });
  if (!owned) return guest;
  for (const key of Object.keys(guest.stats)) guest.stats[key] = Math.max(guest.stats[key], owned.stats[key]);
  if (owned.skill.level > guest.skill.level) guest.skill = owned.skill;
  guest.level = Math.max(guest.level, owned.level || 1);
  return guest;
}

export function chapterEncounter(key, heroMap, playerFormation) {
  if (key === PURSUIT) return pursuitEncounter(heroMap, playerFormation);
  if (!Object.hasOwn(encounters, key)) throw new Error("未知关卡");
  const { seed, units: enemies } = encounters[key];
  if (key === BOSS) {
    playerFormation = withStrategist(playerFormation);
    heroMap = { ...heroMap, zhugeliang: strategist(heroMap.zhugeliang) };
  }
  const enemyFormation = createEmptyFormation();
  enemies.forEach((unit, i) => { enemyFormation.starters[i].mainId = unit.id; });
  return runBattle({ heroMap, playerFormation, enemyFormation,
    enemyHeroMap: Object.fromEntries(enemies.map(u => [u.id, u])), seed });
}

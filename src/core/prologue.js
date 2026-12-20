import { trainedHero } from "./training.js";
import {
  SORCERY, ELITE, PURSUIT, VANGUARD, BARRICADE, BOSS, HARD_ELITE, HARD_BOSS,
  CH1_ROUTE, CH1_HARD_ELITE_1, CH1_HARD_ELITE_2, CH1_HARD_BOSS
} from "./stages.js";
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

export function firstEncounter(heroMap = HERO_MAP, playerFormation = placeStrategist(), assist = []) {
  const enemyFormation = createEmptyFormation();
  Object.keys(PATROL).forEach((id, i) => { enemyFormation.starters[i].mainId = id; });
  return runBattle({ heroMap, enemyHeroMap: PATROL, playerFormation, enemyFormation, seed: 2026, assist });
}

// 第二关使用实际编队，两名追兵的强度按未养成的卢植单独上阵设计。
export function pursuitEncounter(heroMap, playerFormation, assist = []) {
  const enemyFormation = createEmptyFormation();
  const enemies = {};
  Object.values(PATROL).forEach((unit, i) => {
    enemyFormation.starters[i].mainId = unit.id;
    enemies[unit.id] = { ...unit, stats: { ...unit.stats, might: 43, troops: 235 } };
  });
  return runBattle({ heroMap, enemyHeroMap: enemies, playerFormation, enemyFormation, seed: 2027, assist });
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

export const HAN_GUARD = {
  id: "han_guard", name: "汉军侍卫", stars: 2, faction: "群", emblem: "侍", color: "#9a3b2c",
  stats: { might: 62, intellect: 28, command: 48, troops: 340 },
  skill: {
    id: "han_halberd", name: "挺戟", type: "attack", kind: "single_strike",
    timing: "replace_attack", stat: "might", chance: 0.22, multiplier: 1.35,
    description: "攻击时有 22% 概率改为挺戟突刺，对单个目标造成武力×135%伤害。"
  }
};

export const PALACE_GUARD = {
  id: "palace_guard", name: "皇宫守卫", stars: 2, faction: "群", emblem: "卫", color: "#b38332",
  stats: { might: 56, intellect: 26, command: 66, troops: 450 },
  skill: {
    id: "palace_ward", name: "禁卫", type: "counter", kind: "gang_lie",
    stat: "command", chance: 0.22, damageMultiplier: 0.3,
    description: "受到攻击后有 22% 概率列盾反击，对攻击者造成统率×30%伤害。"
  }
};

export const EUNUCH_ATTENDANT = {
  id: "eunuch_attendant", name: "常侍侍从", stars: 2, faction: "群", emblem: "从", color: "#6e4c85",
  stats: { might: 25, intellect: 68, command: 44, troops: 260 },
  skill: {
    id: "sly_whisper", name: "谗言", type: "counter", kind: "nong_quan",
    stat: "intellect", chance: 0.22, dealPenaltyRatio: 0.3,
    description: "受到伤害后有 22% 概率暗进谗言，使攻击者下次造成伤害降低智力×30%。"
  }
};

export const TWO_STAR_UNITS = Object.freeze([
  PATROL.yellow_a,
  MAGE,
  STRONGMAN,
  HAN_GUARD,
  PALACE_GUARD,
  EUNUCH_ATTENDANT
]);

export const TWO_STAR_MAP = Object.freeze({
  yellow_a: PATROL.yellow_a,
  yellow_b: PATROL.yellow_b,
  yellow_mage: MAGE,
  yellow_strong: STRONGMAN,
  han_guard: HAN_GUARD,
  palace_guard: PALACE_GUARD,
  eunuch_attendant: EUNUCH_ATTENDANT
});

export function resolveTwoStarUnit(id) {
  if (typeof id !== "string" || !id) return null;
  if (Object.hasOwn(TWO_STAR_MAP, id)) return TWO_STAR_MAP[id];
  if (id.endsWith("_b")) {
    const base = id.slice(0, -2);
    if (Object.hasOwn(TWO_STAR_MAP, base)) return TWO_STAR_MAP[base];
  }
  return null;
}

function strongman(might, troops, id = STRONGMAN.id) {
  return { ...STRONGMAN, id, stats: { ...STRONGMAN.stats, might, troops } };
}

function veteran(unit, might, intellect, command, troops, id = unit.id) {
  return { ...unit, id, stats:{ might, intellect, command, troops } };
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
  [CH1_ROUTE[0]]: { seed:4101, units:[
    veteran(PATROL.yellow_a,142,48,96,1380),
    veteran(STRONGMAN,152,36,104,1540),
    veteran(MAGE,54,150,102,1260)
  ] },
  [CH1_ROUTE[1]]: { seed:4102, units:[
    veteran(PATROL.yellow_a,150,52,104,1480),
    veteran(HERO_MAP.yellowchief,164,84,130,1740),
    veteran(MAGE,58,158,108,1360)
  ] },
  [CH1_ROUTE[2]]: { seed:4103, units:[
    veteran(STRONGMAN,162,40,110,1680,"yellow_strong_b"),
    veteran(HERO_MAP.yellowchief,174,88,138,1880),
    veteran(STRONGMAN,166,42,114,1720)
  ] },
  [CH1_ROUTE[3]]: { seed:4104, units:[
    veteran(STRONGMAN,174,46,118,1820),
    veteran(HERO_MAP.zhangliang,208,100,164,2580),
    veteran(HERO_MAP.yellowchief,178,90,142,1960)
  ] },
  [CH1_ROUTE[4]]: { seed:4105, units:[
    veteran(MAGE,62,174,120,1540,"yellow_mage_b"),
    veteran(HERO_MAP.yellowchief,186,92,150,2080),
    veteran(MAGE,64,178,124,1580)
  ] },
  [CH1_ROUTE[5]]: { seed:4106, units:[
    veteran(HERO_MAP.yellowchief,192,94,154,2180,"yellowchief_b"),
    veteran(STRONGMAN,194,50,132,2120),
    veteran(HERO_MAP.yellowchief,196,96,158,2220)
  ] },
  [CH1_ROUTE[6]]: { seed:4107, units:[
    veteran(MAGE,68,194,134,1760),
    veteran(HERO_MAP.zhangbao,118,224,186,2740),
    veteran(HERO_MAP.yellowchief,200,98,162,2260)
  ] },
  [CH1_ROUTE[7]]: { seed:4108, units:[
    veteran(HERO_MAP.yellowchief,208,102,170,2360,"yellowchief_b"),
    veteran(STRONGMAN,214,56,144,2420),
    veteran(HERO_MAP.yellowchief,212,104,174,2380)
  ] },
  [CH1_ROUTE[8]]: { seed:4109, units:[
    veteran(HERO_MAP.zhangliang,234,116,188,2880),
    veteran(HERO_MAP.zhangjiao,156,246,242,3560),
    veteran(HERO_MAP.zhangbao,130,238,200,2780)
  ] },
  [CH1_HARD_ELITE_1]: { seed:5104, units:[
    veteran(STRONGMAN,240,68,168,2780),
    veteran(HERO_MAP.zhangliang,276,140,224,3760),
    veteran(HERO_MAP.yellowchief,242,118,200,2880)
  ] },
  [CH1_HARD_ELITE_2]: { seed:5107, units:[
    veteran(MAGE,86,252,178,2480),
    veteran(HERO_MAP.zhangbao,152,286,242,3880),
    veteran(HERO_MAP.yellowchief,250,124,208,3040)
  ] },
  [CH1_HARD_BOSS]: { seed:5109, units:[
    veteran(HERO_MAP.zhangliang,288,148,236,4120),
    veteran(HERO_MAP.zhangjiao,192,306,298,4920),
    veteran(HERO_MAP.zhangbao,162,298,252,3960)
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
  guest.worn = owned?.worn || [];
  if (!owned) return guest;
  for (const key of Object.keys(guest.stats)) guest.stats[key] = Math.max(guest.stats[key], owned.stats[key]);
  if (owned.skill.level > guest.skill.level) guest.skill = owned.skill;
  guest.level = Math.max(guest.level, owned.level || 1);
  return guest;
}

export function chapterEncounter(key, heroMap, playerFormation, assist = []) {
  if (key === PURSUIT) return pursuitEncounter(heroMap, playerFormation, assist);
  if (!Object.hasOwn(encounters, key)) throw new Error("未知关卡");
  const { seed, units: enemies } = encounters[key];
  if (key === BOSS) {
    playerFormation = withStrategist(playerFormation);
    heroMap = { ...heroMap, zhugeliang: strategist(heroMap.zhugeliang) };
  }
  const enemyFormation = createEmptyFormation();
  enemies.forEach((unit, i) => { enemyFormation.starters[i].mainId = unit.id; });
  return runBattle({ heroMap, playerFormation, enemyFormation,
    enemyHeroMap: Object.fromEntries(enemies.map(u => [u.id, u])), seed, assist });
}

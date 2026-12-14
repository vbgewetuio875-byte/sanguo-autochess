import { runBattle } from "./battle.js";
import { assignHeroToSlot, createEmptyFormation } from "./rules.js";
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

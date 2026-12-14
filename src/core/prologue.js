import { runBattle } from "./battle.js";
import { assignHeroToSlot, createEmptyFormation } from "./rules.js";
import { HERO_MAP } from "./heroes.js";

function soldier(id, suffix) {
  return {
    id, stars: 2, name: "黄巾兵" + suffix, faction: "黄", color: "#db9f32", emblem: "黄",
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

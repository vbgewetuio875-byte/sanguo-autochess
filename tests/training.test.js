import { test, assert, assertEqual } from "./runner.js";
import { HEROES, HERO_MAP, DEFAULT_PLAYER_FORMATION } from "../src/core/heroes.js";
import { normalizeTraining, trainingMap, trainedHero, upgrade, STATS } from "../src/core/training.js";
import { runBattle } from "../src/core/battle.js";

for (const base of HEROES) {
  test("武将养成", base.name + " 四维逐级增加，技能倍率与文案同步", () => {
    let prev = trainedHero(base.id, { level: 1, skill: 1 });
    for (let level = 2; level <= 60; level++) {
      const hero = trainedHero(base.id, { level, skill: Math.min(level, 10) });
      for (const stat of Object.keys(STATS)) assert(hero.stats[stat] > prev.stats[stat]);
      if (level <= 10) {
        const keys = Object.keys(base.skill).filter(k => /[Mm]ultiplier$|Ratio$/.test(k) && k !== "selfCostRatio");
        assert(keys.length > 0);
        for (const k of keys) {
          assert(hero.skill[k] > prev.skill[k]);
          assert(hero.skill.description.includes(Math.round(hero.skill[k] * 100) + "%"));
        }
        assertEqual(hero.skill.chance, base.skill.chance);
        assertEqual(hero.skill.selfCostRatio, base.skill.selfCostRatio);
      }
      prev = hero;
    }
  });
}

test("武将养成", "满级和道具不足均不扣费，旧档与异常数据可恢复", () => {
  let data = normalizeTraining({ scrolls: 204, books: 45 });
  for (let i = 0; i < 59; i++) data = upgrade(data, "guanyu", "level");
  for (let i = 0; i < 9; i++) data = upgrade(data, "guanyu", "skill");
  assertEqual(data.ranks.guanyu.level, 60);
  assertEqual(data.ranks.guanyu.skill, 10);
  assertEqual(data.scrolls + data.books, 0);
  for (const type of ["level", "skill"]) {
    assert(upgrade(data, "zhouyu", type) === data);
    const rich = { ...data, books: 100, scrolls: 100 };
    assert(upgrade(rich, "guanyu", type) === rich);
  }
  const restored = normalizeTraining({ ranks: { guanyu: { level: 999, skill: -1 } } });
  assertEqual(restored.ranks.guanyu.level, 60);
  assertEqual(restored.ranks.guanyu.skill, 1);
  assertEqual(restored.ranks.zhouyu.level, 1);
});

test("武将养成", "同阵容仅我方主将四维与副将技能提升", () => {
  let data = upgrade(normalizeTraining(), "guanyu", "level");
  data = upgrade(data, "zhaoyun", "skill");
  const { events } = runBattle({ playerFormation: DEFAULT_PLAYER_FORMATION,
    enemyFormation: DEFAULT_PLAYER_FORMATION, heroMap: trainingMap(data), enemyHeroMap: HERO_MAP, seed: 8 });
  const units = events[0].units;
  const player = units.find(u => u.side === "player");
  const enemy = units.find(u => u.side === "enemy");
  assertEqual(player.maxHp, enemy.maxHp + 23);
  assert(player.skills.control.description.includes("64%"));
  assert(enemy.skills.control.description.includes("60%"));
});

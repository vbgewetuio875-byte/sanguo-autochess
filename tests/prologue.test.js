import { test, assertEqual, assert, assertDeepEqual } from "./runner.js";
import { firstEncounter } from "../src/core/prologue.js";
import { normalizeTraining, trainingMap } from "../src/core/training.js";
import { getPortraitUrl } from "../src/ui/portraits.js";

test("序章", "诸葛亮单独迎战两名独立黄巾兵", () => {
  const { units, reserves } = firstEncounter().events[0];
  assertDeepEqual(units.map(u => u.heroId), ["zhugeliang", "yellow_a", "yellow_b"]);
  assertEqual(new Set(units.map(u => u.id)).size, 3);
  assertEqual(reserves.player.length + reserves.enemy.length, 0);
  for (const u of units.slice(1)) {
    assertEqual(u.side, "enemy");
    assertEqual(u.stars, 2);
    assertEqual(u.skills.attack.name, "猛击");
    assertEqual(getPortraitUrl(u.heroId), "./assets/story/yellow.png");
  }
});

test("序章", "初始等级可胜，双方可发动攻击技", () => {
  const { winner, events } = firstEncounter();
  assertEqual(winner, "player");
  for (const id of ["rush", "huo_ji"]) {
    assert(events.some(e => e.type === "skill_trigger" && e.skillId === id));
  }
  assert(events.filter(e => e.skillId === "rush").every(e => e.totalHits === 1));
});

test("序章", "通关记录保留，等级影响我方且不改变敌军", () => {
  const data = normalizeTraining({ prologueCleared: true, ranks: { zhugeliang: { level: 60, skill: 10 } } });
  assert(data.prologueCleared);
  assert(!normalizeTraining({}).prologueCleared);
  const result = firstEncounter(trainingMap(data));
  assertEqual(result.winner, "player");
  assertEqual(result.events[0].units[0].maxHp, 850 + 59 * 19);
  assertEqual(result.events[0].units[1].maxHp, 270);
});

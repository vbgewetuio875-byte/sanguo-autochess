import { test, assert, assertEqual, assertDeepEqual } from "./runner.js";
import { HERO_MAP, HEROES, DEFAULT_PLAYER_FORMATION } from "../src/core/heroes.js";
import { PATROL } from "../src/core/prologue.js";
import { runBattle } from "../src/core/battle.js";
import { normalizeTraining, trainingMap, upgrade } from "../src/core/training.js";
import { ITEMS, TYPES, equip, enhance, bonus, grantRewards } from "../src/core/equipment.js";

test("阵营", "可编队与剧情单位只归属魏蜀吴群", () => {
  for (const h of [...HEROES, ...Object.values(PATROL)]) assert(["魏","蜀","吴","群"].includes(h.faction));
  for (const h of [HERO_MAP.luzhi, HERO_MAP.yellowchief, ...Object.values(PATROL)]) assertEqual(h.faction, "群");
});

test("装备", "旧档保留等级和零余额，修复越界等级、重复穿戴及无效归属", () => {
  const data = normalizeTraining({ ranks: { luzhi: { level: 9 } }, books: 0, gear: {
    armor0: { owner: "luzhi", level: 99 }, armor1: { owner: "luzhi" }, weapon0: { owner: "bad" }
  } });
  assertEqual(data.ranks.luzhi.level, 9);
  assertEqual(data.books, 0);
  assertEqual(data.silver, 5000);
  assertEqual(data.gear.armor0.level, 30);
  assertEqual(data.gear.armor1.owner, null);
  assertEqual(data.gear.weapon0.owner, null);
  assertDeepEqual(normalizeTraining(JSON.parse(JSON.stringify(data))), data);
});

test("装备", "四品质四类型逐级提升，满级停止扣费", () => {
  assertEqual(ITEMS.length, 16);
  for (const item of ITEMS) {
    let data = normalizeTraining({ silver: 100000, materials: { [item.type]: 500 } });
    for (let level = 1; level < 30; level++) {
      assert(bonus(item, level + 1) > bonus(item, level));
      const next = enhance(data, item.id);
      assert(next.silver < data.silver);
      for (const key of Object.keys(TYPES)) {
        if (key === item.type) assert(next.materials[key] < data.materials[key]);
        else assertEqual(next.materials[key], data.materials[key]);
      }
      data = next;
    }
    assertEqual(data.gear[item.id].level, 30);
    assert(enhance(data, item.id) === data);
  }
});

test("装备", "同槽替换、转移、卸下保留强化等级", () => {
  let d = enhance(normalizeTraining({ owned: HEROES.map(h => h.id), gear: Object.fromEntries(ITEMS.map(item => [item.id, {}])) }), "weapon1");
  d = equip(equip(d, "luzhi", "weapon0"), "luzhi", "weapon1");
  assertEqual(d.gear.weapon0.owner, null);
  d = equip(d, "guanyu", "weapon1");
  assertEqual(trainingMap(d).luzhi.stats.might, HERO_MAP.luzhi.stats.might);
  assertEqual(trainingMap(d).guanyu.stats.might, HERO_MAP.guanyu.stats.might + 7);
  d = equip(d, "guanyu", "weapon1");
  assertEqual(d.gear.weapon1.owner, null);
  assertEqual(d.gear.weapon1.level, 2);
});

test("装备", "四槽加成进入战斗，敌方同名将不受影响", () => {
  let data = normalizeTraining({ owned: HEROES.map(h => h.id), gear: Object.fromEntries(ITEMS.map(item => [item.id, {}])) });
  for (const type of Object.keys(TYPES)) data = equip(data, "guanyu", type + "3");
  const battle = runBattle({ playerFormation: DEFAULT_PLAYER_FORMATION, enemyFormation: DEFAULT_PLAYER_FORMATION,
    heroMap: trainingMap(data), enemyHeroMap: HERO_MAP, seed: 7 });
  const [a,b] = battle.events[0].units.filter(u => u.heroId === "guanyu");
  for (const stat of ["might","intellect","command","maxHp"]) assertEqual(a[stat] - b[stat], stat === "maxHp" ? 150 : 15);
});

test("银两", "三种升级均需银两及材料，战斗可补给", () => {
  const empty = normalizeTraining({ silver: 0 });
  for (const type of ["skill","level"]) assert(upgrade(empty,"guanyu",type) === empty);
  assert(enhance(empty,"mount0") === empty);
  const noMat = normalizeTraining({ materials: { mount: 0 } });
  assert(enhance(noMat,"mount0") === noMat);
  const { next } = grantRewards(empty, true);
  assertEqual(next.silver, 1500);
  assertEqual(next.materials.mount, 17);
  assertEqual(upgrade(next,"guanyu","level").silver, 1490);
  assertEqual(upgrade(next,"guanyu","skill").silver, 1400);
});

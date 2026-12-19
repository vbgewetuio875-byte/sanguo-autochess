import { test, assert, assertEqual } from "./runner.js";
import { ITEMS, GEAR, TYPES, bonus } from "../src/core/equipment.js";
import { BONDS, resolveBonds, formationIds } from "../src/core/bonds.js";
import { HERO_MAP, HEROES } from "../src/core/heroes.js";
import { runBattle } from "../src/core/battle.js";
import { createEmptyFormation } from "../src/core/rules.js";
import { normalizeTraining, trainingMap } from "../src/core/training.js";
import { equip } from "../src/core/equipment.js";
import { EFFECTS } from "../src/core/equipment.js";

const NEW_GOLD = ITEMS.filter((item) => item.tier === 2 && item.id.includes("_"));
const NEW_RAINBOW = [
  "诸葛连弩", "寒冰剑", "藤甲", "太平天书", "白银狮子",
  "白鹄", "乌云踏雪", "快航", "紫骍", "惊帆",
  "铁索连环", "五谷丰登", "过河拆桥", "乐不思蜀", "兵粮寸断", "火烧连营"
];
const EXTRA_RAINBOW = ["贯石斧", "传国玉玺", "朱雀冠", "水淹七军", "青囊经"];

const teamOf = (...ids) => {
  const formation = createEmptyFormation();
  formation.starters[0] = { mainId: ids[0] || null, deputyIds: [] };
  if (ids[1]) formation.starters[1] = { mainId: ids[1], deputyIds: [] };
  return formation;
};

function withGear(heroId, templates, extra = {}) {
  const hero = HERO_MAP[heroId];
  return {
    ...HERO_MAP,
    [heroId]: {
      ...hero,
      stats: { ...hero.stats, troops: extra.troops || 4000, ...(extra.stats || {}) },
      worn: templates,
      gear: templates.map((template) => ({ template, name: GEAR[template].name, level: 1 }))
    }
  };
}

function fight(playerMap, enemyMap, seed = 7, rounds = 3) {
  return runBattle({
    playerFormation: teamOf("guanyu"),
    enemyFormation: teamOf("zhangfei"),
    heroMap: playerMap,
    enemyHeroMap: enemyMap || { ...HERO_MAP, zhangfei: { ...HERO_MAP.zhangfei, stats: { ...HERO_MAP.zhangfei.stats, troops: 4000 } } },
    seed,
    maxRounds: rounds
  });
}

function findSeed(check, limit = 240) {
  for (let seed = 1; seed <= limit; seed++) {
    if (check(seed)) return seed;
  }
  return 0;
}

test("新装备", "新金装与16件彩装数据完整且进入合成池", () => {
  assertEqual(NEW_GOLD.length, 13);
  assertEqual(ITEMS.filter((item) => item.tier === 2).length, 17);
  const names = new Set(ITEMS.map((item) => item.name));
  for (const name of NEW_RAINBOW) assert(names.has(name), name);
  const slots = { weapon: 0, armor: 0, mount: 0, pouch: 0 };
  for (const name of NEW_RAINBOW) {
    const item = ITEMS.find((entry) => entry.name === name);
    assert(item && item.tier === 3 && item.quality === "彩", name);
    assert(item.effect && item.effect.length > 6, name);
    slots[item.type] += 1;
    assert(bonus(item, 2) > bonus(item, 1));
  }
  assertEqual(slots.weapon, 2);
  assertEqual(slots.armor, 3);
  assertEqual(slots.mount, 5);
  assertEqual(pouchCount(slots), 6);
  for (const item of NEW_GOLD) {
    assertEqual(item.quality, "金");
    assert(item.effect && EFFECTS[item.id], item.name);
    assert(["weapon", "armor", "mount", "pouch"].includes(item.type));
    assertEqual(item.stat, TYPES[item.type].stat);
  }
  const goldPool = ITEMS.filter((item) => item.tier === 2).map((item) => item.id);
  const rainbowPool = ITEMS.filter((item) => item.tier === 3).map((item) => item.id);
  for (const item of NEW_GOLD) assert(goldPool.includes(item.id));
  for (const name of NEW_RAINBOW) assert(rainbowPool.includes(ITEMS.find((item) => item.name === name).id));
});

function pouchCount(slots) { return slots.pouch; }

test("新装备", "穿戴新装备后属性与待实装缘分可激活", () => {
  const data = normalizeTraining({
    owned: HEROES.map((hero) => hero.id),
    gear: {
      weapon2_qinggang: { level: 1 },
      weapon2_shuangji: { level: 1 },
      armor2_taiping: { level: 1 },
      weapon2_qixing: { level: 1 },
      weapon3_liannu: { level: 1 }
    }
  });
  let worn = equip(data, "zhaoyun", "weapon2_qinggang");
  worn = equip(worn, "dianwei", "weapon2_shuangji");
  worn = equip(worn, "zhangjiao", "armor2_taiping");
  worn = equip(worn, "diaochan", "weapon2_qixing");
  worn = equip(worn, "guanyu", "weapon3_liannu");
  const map = trainingMap(worn);
  assertEqual(map.zhaoyun.stats.might, HERO_MAP.zhaoyun.stats.might + 10);
  assertEqual(map.guanyu.stats.might, HERO_MAP.guanyu.stats.might + 15);
  const zhao = resolveBonds(map.zhaoyun, formationIds(teamOf("zhaoyun")));
  assertEqual(zhao.bonds.find((bond) => bond.title === "青釭剑").active, true);
  assertEqual(zhao.bonds.find((bond) => bond.title === "青釭剑").pending, false);
  const wei = resolveBonds(map.dianwei, formationIds(teamOf("dianwei")));
  assertEqual(wei.bonds.find((bond) => bond.title === "双铁戟").active, true);
  const jiao = resolveBonds(map.zhangjiao, formationIds(teamOf("zhangjiao")));
  assertEqual(jiao.bonds.find((bond) => bond.title === "太平要术").active, true);
  const diao = resolveBonds(map.diaochan, formationIds(teamOf("diaochan")));
  assertEqual(diao.bonds.find((bond) => bond.title === "七星宝刀").active, true);
  const pendingGear = Object.values(BONDS).flat().filter((bond) => bond.equipment && bond.pending);
  assertEqual(pendingGear.length, 0);
});

test("新装备", "旧档不会自动发放新金装或新彩装", () => {
  const legacy = normalizeTraining({ owned: ["luzhi"] });
  const names = Object.keys(legacy.gear).map((id) => legacy.gear[id] && id);
  assert(!names.some((id) => String(id).includes("_qinggang") || String(id).includes("_liannu") || String(id).includes("_guanshi") || String(id).includes("_qingnang")));
  const saved = normalizeTraining({
    owned: ["luzhi"],
    gear: { weapon3: { level: 4, owner: "luzhi" }, weapon2_qinggang: { level: 2 } }
  });
  assertEqual(saved.gear.weapon3.owner, "luzhi");
  assertEqual(saved.gear.weapon2_qinggang.level, 2);
});

test("彩装特效", "诸葛连弩连击、寒冰剑冰控在战斗中触发", () => {
  const enemy = { ...HERO_MAP, zhangfei: { ...HERO_MAP.zhangfei, stats: { ...HERO_MAP.zhangfei.stats, troops: 5000 } } };
  const comboSeed = findSeed((seed) => fight(withGear("guanyu", ["weapon3_liannu"], { troops: 5000 }), enemy, seed, 4)
    .events.some((ev) => ev.type === "gear_trigger" && ev.gearName === "诸葛连弩"));
  assert(comboSeed > 0, "诸葛连弩未触发");
  const combo = fight(withGear("guanyu", ["weapon3_liannu"], { troops: 5000 }), enemy, comboSeed, 4);
  assert(combo.events.some((ev) => ev.skillName === "诸葛连弩" && ev.type === "damage"));

  const iceSeed = findSeed((seed) => fight(withGear("guanyu", ["weapon3_hanbing"], { troops: 5000 }), enemy, seed, 4)
    .events.some((ev) => ev.type === "gear_trigger" && ev.gearName === "寒冰剑"));
  assert(iceSeed > 0, "寒冰剑未触发");
  const ice = fight(withGear("guanyu", ["weapon3_hanbing"], { troops: 5000 }), enemy, iceSeed, 4);
  assert(ice.events.some((ev) => ev.type === "seal"));
});

test("彩装特效", "藤甲物免畏火、白银狮子限伤、太平天书护盾回复", () => {
  const attacker = { ...HERO_MAP, guanyu: { ...HERO_MAP.guanyu, stats: { ...HERO_MAP.guanyu.stats, troops: 5000, might: 180 } } };
  const plain = fight(attacker, { ...HERO_MAP, zhangfei: { ...HERO_MAP.zhangfei, stats: { ...HERO_MAP.zhangfei.stats, troops: 5000 } } }, 11, 1);
  const rattan = fight(attacker, withGear("zhangfei", ["armor3_tengjia"], { troops: 5000 }), 11, 1);
  const plainHit = plain.events.find((ev) => ev.type === "damage" && ev.targetName === "张飞");
  const rattanHit = rattan.events.find((ev) => ev.type === "damage" && ev.targetName === "张飞");
  assert(plainHit && rattanHit && rattanHit.amount < plainHit.amount);

  const fireMap = {
    ...HERO_MAP,
    zhugeliang: { ...HERO_MAP.zhugeliang, stats: { ...HERO_MAP.zhugeliang.stats, troops: 5000, intellect: 200 } }
  };
  const firePlain = runBattle({
    playerFormation: teamOf("zhugeliang"), enemyFormation: teamOf("zhangfei"),
    heroMap: fireMap, enemyHeroMap: { ...HERO_MAP, zhangfei: { ...HERO_MAP.zhangfei, stats: { ...HERO_MAP.zhangfei.stats, troops: 5000 } } },
    seed: 3, maxRounds: 6
  });
  const fireRattan = runBattle({
    playerFormation: teamOf("zhugeliang"), enemyFormation: teamOf("zhangfei"),
    heroMap: fireMap, enemyHeroMap: withGear("zhangfei", ["armor3_tengjia"], { troops: 5000 }),
    seed: 3, maxRounds: 6
  });
  const fireA = firePlain.events.find((ev) => ev.skillName === "火计" && ev.type === "damage");
  const fireB = fireRattan.events.find((ev) => ev.skillName === "火计" && ev.type === "damage");
  if (fireA && fireB) assert(fireB.amount > fireA.amount);

  const lionAttacker = { ...HERO_MAP, guanyu: { ...HERO_MAP.guanyu, stats: { ...HERO_MAP.guanyu.stats, troops: 5000, might: 900 } } };
  const lion = fight(lionAttacker, withGear("zhangfei", ["armor3_baiyin"], { troops: 2000 }), 11, 2);
  const lionHits = lion.events.filter((ev) => ev.type === "damage" && ev.targetName === "张飞" && ev.skillName !== "白银狮子");
  assert(lionHits.length > 0);
  for (const hit of lionHits) assert(hit.amount <= Math.round(2000 * 0.18) + 1);
  assert(lionHits.some((hit) => hit.amount === Math.round(2000 * 0.18)));
  assert(lion.events.some((ev) => ev.gearName === "白银狮子" || ev.skillName === "白银狮子"));

  const book = fight(withGear("guanyu", ["armor3_taipingshu"], { troops: 3000, stats: { intellect: 160 } }),
    { ...HERO_MAP, zhangfei: { ...HERO_MAP.zhangfei, stats: { ...HERO_MAP.zhangfei.stats, troops: 5000 } } }, 5, 3);
  assert(book.events.some((ev) => ev.gearName === "太平天书"));
  assert(book.events.some((ev) => ev.type === "heal" && ev.skillName === "太平天书" && ev.amount > 0));
});

test("彩装特效", "五匹彩坐骑与六大锦囊在战斗模拟中生效", () => {
  const enemy = { ...HERO_MAP, zhangfei: { ...HERO_MAP.zhangfei, stats: { ...HERO_MAP.zhangfei.stats, troops: 5000 } } };
  const baihu = fight(withGear("guanyu", ["mount3_baihu"], { troops: 5000 }), enemy, 8, 1);
  assert(baihu.events.some((ev) => ev.gearName === "白鹄"));
  assert(baihu.initialUnits.find((u) => u.heroId === "guanyu").command >= HERO_MAP.guanyu.stats.command + 18);

  const wuyunSeed = findSeed((seed) => fight(withGear("guanyu", ["mount3_wuyun"], { troops: 5000 }), enemy, seed, 4)
    .events.some((ev) => ev.gearName === "乌云踏雪"));
  assert(wuyunSeed > 0, "乌云踏雪未触发");

  const dodgeSeed = findSeed((seed) => fight(
    { ...HERO_MAP, guanyu: { ...HERO_MAP.guanyu, stats: { ...HERO_MAP.guanyu.stats, troops: 5000 } } },
    withGear("zhangfei", ["mount3_kuaihang"], { troops: 5000 }), seed, 4
  ).events.some((ev) => ev.gearName === "快航" && ev.dodged));
  assert(dodgeSeed > 0, "快航未闪避");

  const pierce = fight(withGear("guanyu", ["mount3_zixing"], { troops: 5000 }), enemy, 11, 1);
  const plain = fight({ ...HERO_MAP, guanyu: { ...HERO_MAP.guanyu, stats: { ...HERO_MAP.guanyu.stats, troops: 5000 } } }, enemy, 11, 1);
  const pierceHit = pierce.events.find((ev) => ev.type === "damage" && ev.actorName === "关羽");
  const plainHit = plain.events.find((ev) => ev.type === "damage" && ev.actorName === "关羽");
  assert(pierce.events.some((ev) => ev.gearName === "紫骍") || (pierceHit && plainHit && pierceHit.amount >= plainHit.amount));
  assert(pierceHit && plainHit && pierceHit.amount > plainHit.amount);

  const jingfan = fight(withGear("guanyu", ["mount3_jingfan"], { troops: 3000 }), enemy, 4, 1);
  assert(jingfan.events.some((ev) => ev.gearName === "惊帆"));

  const chain = fight(withGear("guanyu", ["pouch3_tiesuo"], { troops: 5000 }), {
    ...HERO_MAP,
    zhangfei: { ...HERO_MAP.zhangfei, stats: { ...HERO_MAP.zhangfei.stats, troops: 5000 } },
    liubei: { ...HERO_MAP.liubei, stats: { ...HERO_MAP.liubei.stats, troops: 5000 } }
  }, 9, 2);
  // 双人敌阵
  const chainBattle = runBattle({
    playerFormation: teamOf("guanyu"),
    enemyFormation: teamOf("zhangfei", "liubei"),
    heroMap: withGear("guanyu", ["pouch3_tiesuo"], { troops: 5000 }),
    enemyHeroMap: {
      ...HERO_MAP,
      zhangfei: { ...HERO_MAP.zhangfei, stats: { ...HERO_MAP.zhangfei.stats, troops: 5000 } },
      liubei: { ...HERO_MAP.liubei, stats: { ...HERO_MAP.liubei.stats, troops: 5000 } }
    },
    seed: 9, maxRounds: 2
  });
  assert(chainBattle.events.some((ev) => ev.gearName === "铁索连环" || ev.skillName === "铁索连环"));

  const harvest = runBattle({
    playerFormation: teamOf("guanyu", "liubei"),
    enemyFormation: teamOf("zhangfei"),
    heroMap: {
      ...withGear("guanyu", ["pouch3_wugu"], { troops: 2500, stats: { intellect: 150 } }),
      liubei: { ...HERO_MAP.liubei, stats: { ...HERO_MAP.liubei.stats, troops: 2500 } }
    },
    enemyHeroMap: enemy,
    seed: 6, maxRounds: 2
  });
  assert(harvest.events.some((ev) => ev.gearName === "五谷丰登"));
  assert(harvest.events.some((ev) => ev.skillName === "五谷丰登" && ev.type === "heal"));

  const bridge = fight(withGear("guanyu", ["pouch3_guohe"], { troops: 5000, stats: { intellect: 160 } }), enemy, 6, 1);
  assert(bridge.events.some((ev) => ev.gearName === "过河拆桥"));

  const skipSeed = findSeed((seed) => fight(withGear("guanyu", ["pouch3_lebu"], { troops: 5000 }), enemy, seed, 4)
    .events.some((ev) => ev.gearName === "乐不思蜀"));
  assert(skipSeed > 0, "乐不思蜀未触发");

  const supply = fight(withGear("guanyu", ["pouch3_bingliang"], { troops: 5000, stats: { intellect: 150 } }), enemy, 6, 2);
  assert(supply.events.some((ev) => ev.gearName === "兵粮寸断"));

  const fire = fight(withGear("guanyu", ["pouch3_huoshao"], { troops: 5000, stats: { intellect: 180 } }),
    withGear("zhangfei", ["armor3_tengjia"], { troops: 5000 }), 6, 2);
  assert(fire.events.some((ev) => ev.gearName === "火烧连营" || ev.skillName === "火烧连营"));
  const burned = fire.events.find((ev) => ev.skillName === "火烧连营" && ev.type === "damage");
  const firePlain = fight(withGear("guanyu", ["pouch3_huoshao"], { troops: 5000, stats: { intellect: 180 } }), enemy, 6, 2);
  const plainBurn = firePlain.events.find((ev) => ev.skillName === "火烧连营" && ev.type === "damage");
  assert(burned && plainBurn && burned.amount > plainBurn.amount);
});

test("金装特效", "新金装战斗特效可触发且旧黄金基准不受无装备战斗影响", () => {
  const enemy = { ...HERO_MAP, zhangfei: { ...HERO_MAP.zhangfei, stats: { ...HERO_MAP.zhangfei.stats, troops: 5000 } } };
  const axes = fight(withGear("guanyu", ["weapon2_shuangji"], { troops: 5000 }), enemy, 8, 1);
  assert(axes.events.some((ev) => ev.skillName === "双铁戟" && ev.type === "damage"));
  const book = fight(withGear("guanyu", ["armor2_taiping"], { troops: 4000 }), enemy, 8, 1);
  assert(book.events.some((ev) => ev.gearName === "太平要术"));
  const horse = fight(withGear("guanyu", ["mount2_wuzhui"], { troops: 4000 }), enemy, 8, 1);
  assert(horse.initialUnits.find((u) => u.heroId === "guanyu").command >= HERO_MAP.guanyu.stats.command + 10);
  const baseline = runBattle({
    playerFormation: teamOf("guanyu"),
    enemyFormation: teamOf("zhangfei"),
    seed: 20261212,
    maxRounds: 1
  });
  assert(!baseline.events.some((ev) => ev.type === "gear_trigger"));
});

test("新装备", "五件新彩装数据完整且进入合成池与图鉴", () => {
  const names = new Set(ITEMS.map((item) => item.name));
  const slots = { weapon: 0, armor: 0, mount: 0, pouch: 0 };
  for (const name of EXTRA_RAINBOW) {
    assert(names.has(name), name);
    const item = ITEMS.find((entry) => entry.name === name);
    assert(item && item.tier === 3 && item.quality === "彩", name);
    assert(item.effect && item.effect.length > 8, name);
    slots[item.type] += 1;
    assert(bonus(item, 2) > bonus(item, 1));
    assert(ITEMS.filter((entry) => entry.tier === 3).some((entry) => entry.id === item.id));
  }
  assertEqual(slots.weapon, 2);
  assertEqual(slots.armor, 1);
  assertEqual(slots.mount, 0);
  assertEqual(slots.pouch, 2);
  assertEqual(ITEMS.filter((item) => item.tier === 3).length, 42);
});

test("新装备", "穿戴五件新彩装后属性生效，缘分表无待实装装备", () => {
  const data = normalizeTraining({
    owned: HEROES.map((hero) => hero.id),
    gear: {
      weapon3_guanshi: { level: 1 },
      weapon3_yuxi: { level: 1 },
      armor3_zhuque: { level: 1 },
      pouch3_shuiyan: { level: 1 },
      pouch3_qingnang: { level: 1 }
    }
  });
  let worn = equip(data, "guanyu", "weapon3_guanshi");
  worn = equip(worn, "zhangfei", "weapon3_yuxi");
  worn = equip(worn, "liubei", "armor3_zhuque");
  worn = equip(worn, "zhugeliang", "pouch3_shuiyan");
  worn = equip(worn, "zhaoyun", "pouch3_qingnang");
  const map = trainingMap(worn);
  assertEqual(map.guanyu.stats.might, HERO_MAP.guanyu.stats.might + 15);
  assertEqual(map.zhangfei.stats.might, HERO_MAP.zhangfei.stats.might + 15);
  assertEqual(map.liubei.stats.command, HERO_MAP.liubei.stats.command + 15);
  assertEqual(map.zhugeliang.stats.intellect, HERO_MAP.zhugeliang.stats.intellect + 15);
  assertEqual(map.zhaoyun.stats.intellect, HERO_MAP.zhaoyun.stats.intellect + 15);
  const pendingGear = Object.values(BONDS).flat().filter((bond) => bond.equipment && bond.pending);
  assertEqual(pendingGear.length, 0);
  const referenced = Object.values(BONDS).flat().filter((bond) => EXTRA_RAINBOW.includes(bond.gear?.name));
  for (const bond of referenced) {
    assertEqual(bond.pending, false);
    assert(bond.gear.ready);
  }
});

test("彩装特效", "贯石斧破防无视闪避、传国玉玺全队增益", () => {
  const enemy = { ...HERO_MAP, zhangfei: { ...HERO_MAP.zhangfei, stats: { ...HERO_MAP.zhangfei.stats, troops: 5000 } } };
  const plain = fight({ ...HERO_MAP, guanyu: { ...HERO_MAP.guanyu, stats: { ...HERO_MAP.guanyu.stats, troops: 5000 } } }, enemy, 11, 1);
  const axe = fight(withGear("guanyu", ["weapon3_guanshi"], { troops: 5000 }), enemy, 11, 1);
  const plainHit = plain.events.find((ev) => ev.type === "damage" && ev.actorName === "关羽");
  const axeHit = axe.events.find((ev) => ev.type === "damage" && ev.actorName === "关羽");
  assert(axe.events.some((ev) => ev.gearName === "贯石斧"));
  assert(plainHit && axeHit && axeHit.amount > plainHit.amount);

  const dodgeSeed = findSeed((seed) => fight(
    { ...HERO_MAP, guanyu: { ...HERO_MAP.guanyu, stats: { ...HERO_MAP.guanyu.stats, troops: 5000 } } },
    withGear("zhangfei", ["mount3_kuaihang"], { troops: 5000 }), seed, 4
  ).events.some((ev) => ev.gearName === "快航" && ev.dodged));
  assert(dodgeSeed > 0, "快航未闪避");
  const pierced = fight(
    withGear("guanyu", ["weapon3_guanshi"], { troops: 5000 }),
    withGear("zhangfei", ["mount3_kuaihang"], { troops: 5000 }),
    dodgeSeed, 4
  );
  assert(!pierced.events.some((ev) => ev.gearName === "快航" && ev.dodged));
  assert(pierced.events.some((ev) => ev.gearName === "贯石斧"));

  const seal = fight(withGear("guanyu", ["weapon3_yuxi"], { troops: 4000 }), enemy, 8, 1);
  assert(seal.events.some((ev) => ev.gearName === "传国玉玺"));
  const blessed = seal.initialUnits.find((u) => u.heroId === "guanyu");
  assertEqual(blessed.might, Math.round((HERO_MAP.guanyu.stats.might) * 1.08));
  assertEqual(blessed.intellect, Math.round(HERO_MAP.guanyu.stats.intellect * 1.08));
  assertEqual(blessed.command, Math.round(HERO_MAP.guanyu.stats.command * 1.08));
});

test("彩装特效", "朱雀冠抗火反灼、水淹七军洪流、青囊经回复净化", () => {
  const fireMap = {
    ...HERO_MAP,
    zhugeliang: { ...HERO_MAP.zhugeliang, stats: { ...HERO_MAP.zhugeliang.stats, troops: 5000, intellect: 200 } }
  };
  const firePlain = runBattle({
    playerFormation: teamOf("zhugeliang"), enemyFormation: teamOf("zhangfei"),
    heroMap: fireMap, enemyHeroMap: { ...HERO_MAP, zhangfei: { ...HERO_MAP.zhangfei, stats: { ...HERO_MAP.zhangfei.stats, troops: 5000 } } },
    seed: 3, maxRounds: 6
  });
  const fireCrown = runBattle({
    playerFormation: teamOf("zhugeliang"), enemyFormation: teamOf("zhangfei"),
    heroMap: fireMap, enemyHeroMap: withGear("zhangfei", ["armor3_zhuque"], { troops: 5000, stats: { intellect: 160 } }),
    seed: 3, maxRounds: 6
  });
  const fireA = firePlain.events.find((ev) => ev.skillName === "火计" && ev.type === "damage");
  const fireB = fireCrown.events.find((ev) => ev.skillName === "火计" && ev.type === "damage");
  if (fireA && fireB) assert(fireB.amount < fireA.amount);
  assert(fireCrown.events.some((ev) => ev.gearName === "朱雀冠"));
  const charm = runBattle({
    playerFormation: teamOf("zhangfei"),
    enemyFormation: teamOf("zhangfei"),
    heroMap: withGear("zhangfei", ["armor3_zhuque"], { troops: 5000, stats: { intellect: 160 } }),
    enemyHeroMap: {
      ...HERO_MAP,
      zhangfei: {
        ...HERO_MAP.zhangfei,
        stats: { ...HERO_MAP.zhangfei.stats, troops: 5000, intellect: 180 },
        skill: { ...HERO_MAP.zhangfei.skill, name: "符火", kind: "single_strike", type: "attack", chance: 1, multiplier: 1.2, stat: "intellect" }
      }
    },
    seed: 4, maxRounds: 4
  });
  assert(charm.events.some((ev) => ev.skillName === "符火" && ev.type === "damage"));
  assert(charm.events.some((ev) => ev.gearName === "朱雀冠"));

  const flood = runBattle({
    playerFormation: teamOf("guanyu", "liubei"),
    enemyFormation: teamOf("zhangfei", "xiahoudun"),
    heroMap: withGear("guanyu", ["pouch3_shuiyan"], { troops: 5000, stats: { intellect: 180 } }),
    enemyHeroMap: {
      ...HERO_MAP,
      zhangfei: { ...HERO_MAP.zhangfei, stats: { ...HERO_MAP.zhangfei.stats, troops: 5000 } },
      xiahoudun: { ...HERO_MAP.xiahoudun, stats: { ...HERO_MAP.xiahoudun.stats, troops: 5000 } }
    },
    seed: 6, maxRounds: 2
  });
  assert(flood.events.some((ev) => ev.gearName === "水淹七军"));
  const floodHits = flood.events.filter((ev) => ev.skillName === "水淹七军" && ev.type === "damage");
  assert(floodHits.length >= 2);
  assert(flood.events.some((ev) => ev.skillName === "水淹七军" && ev.type === "status_apply"));

  const pouch = fight(
    withGear("guanyu", ["pouch3_qingnang"], { troops: 2200, stats: { intellect: 170 } }),
    { ...HERO_MAP, zhangfei: { ...HERO_MAP.zhangfei, stats: { ...HERO_MAP.zhangfei.stats, troops: 5000, might: 220 } } },
    5, 3
  );
  assert(pouch.events.some((ev) => ev.gearName === "青囊经"));
  assert(pouch.events.some((ev) => ev.type === "heal" && ev.skillName === "青囊经" && ev.amount > 0));
});

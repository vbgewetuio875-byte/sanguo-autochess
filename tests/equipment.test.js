import { icon } from "../src/ui/icons.js";
import { beginStage, PROLOGUE } from "../src/core/stages.js";
import { ownedItems } from "../src/ui/home.js";
import { test, assert, assertEqual, assertDeepEqual } from "./runner.js";
import { HERO_MAP, HEROES, DEFAULT_PLAYER_FORMATION } from "../src/core/heroes.js";
import { PATROL } from "../src/core/prologue.js";
import { runBattle } from "../src/core/battle.js";
import { normalizeTraining, trainingMap, upgrade } from "../src/core/training.js";
import { ITEMS, TYPES, addGear, inventory, salvage, salvageQuote, equip, enhance, bonus, grantRewards } from "../src/core/equipment.js";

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
  assertEqual(ITEMS.length, 67);
  for (const item of ITEMS) {
    let data = normalizeTraining({ gear: { [item.id]: {} }, silver: 100000, materials: { [item.type]: 500 } });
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
  let d = enhance(normalizeTraining({ owned: HEROES.map(h => h.id), gear: { weapon0:{}, weapon1:{}, armor0:{}, mount0:{}, pouch0:{} } }), "weapon1");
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
  let data = normalizeTraining({ owned: HEROES.map(h => h.id), gear: { weapon3:{}, armor3:{}, mount3:{}, pouch3:{} } });
  for (const type of Object.keys(TYPES)) data = equip(data, "guanyu", type + "3");
  const battle = runBattle({ playerFormation: DEFAULT_PLAYER_FORMATION, enemyFormation: DEFAULT_PLAYER_FORMATION,
    heroMap: trainingMap(data), enemyHeroMap: HERO_MAP, seed: 7 });
  const [a,b] = battle.events[0].units.filter(u => u.heroId === "guanyu");
  const base = trainingMap(data).guanyu.stats;
  // 青龙偃月刀加武力，义释华容与青龙铠加统率，桃园结义与赤兔加兵力。
  for (const [stat,pct] of Object.entries({might:15,intellect:0,command:22,maxHp:30})) {
    const value = base[stat==="maxHp" ? "troops" : stat];
    assertEqual(value - b[stat],stat==="maxHp" ? 150 : 15);
    assertEqual(a[stat],Math.round(value*(100+pct)/100));
  }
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

test("背包", "同名装备独立升级、穿戴、转移和分解，图鉴只收录一次", () => {
  let d = normalizeTraining({ owned:["luzhi","guanyu"], gear:{ weapon0:{level:5} } });
  d = { ...d, gear:addGear(d.gear, "weapon0") };
  d = enhance(d,"weapon0-2");
  d = equip(equip(d,"luzhi","weapon0"),"guanyu","weapon0-2");
  d = normalizeTraining(JSON.parse(JSON.stringify(d)));
  assertEqual(inventory(d).length, 2);
  assertEqual(ownedItems(d).length, 1);
  assertEqual(trainingMap(d).luzhi.stats.might, HERO_MAP.luzhi.stats.might + 7);
  assertEqual(trainingMap(d).guanyu.stats.might, HERO_MAP.guanyu.stats.might + 4);
  assert(salvage(d,"weapon0-2") === d);
  d = equip(d,"luzhi","weapon0-2");
  assertEqual(d.gear.weapon0.owner, null);
  assertEqual(d.gear["weapon0-2"].owner,"luzhi");
  d = salvage(d,"weapon0");
  assert(salvage(d,"weapon0") === d);
  assertEqual(d.gear["weapon0-2"].level, 2);
  d = salvage(equip(d,"luzhi","weapon0-2"),"weapon0-2");
  const saved = normalizeTraining({ ...d, stages:{"prologue-3":{cleared:true}} });
  assertEqual(inventory(saved).length, 0);
  assertEqual(ownedItems(saved)[0].id,"weapon0");
});

test("背包", "含穿戴装备最多五十件，满包不消耗挑战次数，清理后可进入", () => {
  let gear = { weapon0:{owner:"luzhi",level:1} };
  for (let i=1;i<50;i++) gear = addGear(gear,"weapon0");
  const d = normalizeTraining({gear,owned:["luzhi"]});
  assertEqual(inventory(d).length,50);
  assert(addGear(d.gear,"armor1") === d.gear);
  assert(beginStage(d,PROLOGUE,"day") === d);
  const cleared = normalizeTraining(salvage(d,"weapon0-2"));
  assertEqual(inventory(cleared).length,49);
  assertEqual(beginStage(cleared,PROLOGUE,"day").stages[PROLOGUE].attempts,1);
});

test("分解", "四档品质的基础收益递增，每级强化消耗按六成取整返还", () => {
  for (const item of ITEMS) {
    let d = normalizeTraining({gear:{[item.id]:{}},silver:100000,materials:{[item.type]:500}});
    const base = salvageQuote(d,item.id);
    const start = d;
    for (let lv=1;lv<=30;lv++) {
      const quote = salvageQuote(d,item.id);
      const silver = start.silver - d.silver;
      const materials = start.materials[item.type] - d.materials[item.type];
      assertEqual(quote.silver, base.silver + Math.floor(silver * 0.6));
      assertEqual(quote.material, base.material + Math.floor(materials * 0.6));
      const next = salvage(d,item.id);
      assertEqual(next.silver,d.silver + quote.silver);
      assertEqual(next.materials[item.type],d.materials[item.type] + quote.material);
      if (item.tier) {
        const id = item.type + (item.tier-1);
        const lower = salvageQuote({gear:{[id]:{level:lv}}},id);
        assert(quote.silver > lower.silver && quote.material > lower.material);
      }
      d = enhance(d,item.id);
    }
  }
});

test("彩装", "四类共42款，各自支持重复、强化、穿戴、存档和图鉴", () => {
  const rainbow = ITEMS.filter(item => item.tier === 3);
  assertDeepEqual(Object.keys(TYPES).map(key => rainbow.filter(i => i.type === key).map(i => i.name).join("、")),
    ["青龙偃月刀、丈八蛇矛、雌雄双股剑、朱雀羽扇、方天画戟、倚天剑、诸葛连弩、寒冰剑、贯石斧、传国玉玺","青龙铠、白虎胄、仁王盾、玄武盾、八卦阵、藤甲、太平天书、白银狮子、朱雀冠","的卢、绝影、赤兔、爪黄飞电、照夜玉狮、白鹄、乌云踏雪、快航、紫骍、惊帆","闪电、决斗、桃园结义、顺手牵羊、暗度陈仓、铁索连环、五谷丰登、过河拆桥、乐不思蜀、兵粮寸断、火烧连营、水淹七军、青囊经"]);
  let gear = {};
  for (const item of rainbow) gear = addGear(gear, item.id);
  const d = normalizeTraining({gear,owned:["luzhi"]});
  assertEqual(inventory(d).length,42);
  assertEqual(ownedItems(d).length,42);
  for (const item of rainbow) {
    let one = normalizeTraining({ gear: addGear(addGear({}, item.id), item.id), owned:["luzhi"] });
    const copy = item.id + "-2";
    const saved = normalizeTraining(JSON.parse(JSON.stringify(equip(enhance(one,copy),"luzhi",copy))));
    assertEqual(saved.gear[copy].owner,"luzhi");
    assertEqual(saved.gear[copy].level,2);
    assertEqual(saved.gear[item.id].level,1);
    assertEqual(trainingMap(saved).luzhi.stats[item.stat], HERO_MAP.luzhi.stats[item.stat] + bonus(item,2));
    assertEqual(ownedItems(salvage(saved,item.id)).length,1);
  }
});

test("彩装", "旧档保留四件彩装及重复件，不额外解锁其他款式", () => {
  const legacy = normalizeTraining({owned:["luzhi"]});
  assertEqual(inventory(legacy).length,16);
  assertDeepEqual(ownedItems(legacy).filter(i => i.tier === 3).map(i => i.name),
    ["青龙偃月刀","青龙铠","赤兔","闪电"]);
  const data = normalizeTraining({gear:{"mount3-2":{level:23,owner:"luzhi"}},discovered:["armor3"]});
  assertEqual(inventory(data)[0].name,"赤兔");
  assertEqual(data.gear["mount3-2"].level,23);
  assertEqual(data.gear["mount3-2"].owner,"luzhi");
  assertEqual(ownedItems(data).length,2);
  assertEqual(ownedItems(normalizeTraining()).length,0);
});

test("图标", "三至五星技能与装备均有独立图标，重复装备复用同款图案", async () => {
  const entries = [...HEROES.filter(h => h.stars >= 3).map(h => h.skill), ...ITEMS];
  const paths = new Set();
  await Promise.all(entries.map(async entry => {
    const box = document.createElement("div");
    box.innerHTML = icon(entry);
    const img = box.querySelector("img");
    paths.add(img.src);
    await img.decode();
    assertEqual(img.naturalWidth,160,entry.name);
    assertEqual(img.naturalHeight,160,entry.name);
  }));
  assertEqual(paths.size,entries.length);
  const [a,b] = inventory({gear:{weapon3_fan:{}, "weapon3_fan-2":{}}});
  assertEqual(icon(a),icon(b));
});

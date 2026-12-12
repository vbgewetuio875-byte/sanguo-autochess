// MVP-1.3 十二武将专属技能独立断言、一次性状态机、P2-01/P2-02 补强与确定性复现测试

import {
  DEFAULT_PLAYER_FORMATION,
  HERO_MAP,
  PRESET_ENEMY_FORMATION,
  SKILL_TYPES
} from "../src/core/heroes.js";
import { STATUS_CAP } from "../src/core/rules.js";
import { createRng } from "../src/core/rng.js";
import { runBattle } from "../src/core/battle.js";
import { applyPassiveSkill } from "../src/core/skills.js";
import { assert, assertDeepEqual, assertEqual, test } from "./runner.js";

function makeCustomHeroMap(overrides) {
  const map = Object.assign(Object.create(null), HERO_MAP);
  for (const [id, spec] of Object.entries(overrides)) {
    map[id] = {
      id,
      name: spec.name || id,
      faction: spec.faction || "蜀",
      emblem: spec.emblem || "测",
      color: "#334155",
      stats: { might: 80, intellect: 80, command: 80, troops: 1000, ...(spec.stats || {}) },
      skill: spec.skill
    };
  }
  return map;
}

const NOOP_PASSIVE = {
  id: "noop_p",
  name: "无被动",
  type: SKILL_TYPES.PASSIVE,
  kind: "noop",
  timing: "battle_start",
  stat: "none",
  chance: 0,
  bonusRatio: 0
};

test("12技能独立断言", "[攻击技] 关羽·武圣（破武 2.10x / 武力相等 1.65x / 严格按武力非智力）", () => {
  const map = makeCustomHeroMap({
    gyHigh: {
      name: "关羽测试",
      stats: { might: 90, intellect: 120, command: 100, troops: 1000 },
      skill: { ...HERO_MAP.guanyu.skill, chance: 1 }
    },
    gyNoTrig: {
      name: "关羽未触发",
      stats: { might: 90, intellect: 120, command: 100, troops: 1000 },
      skill: { ...HERO_MAP.guanyu.skill, chance: 0 }
    },
    lowMightTgt: { name: "低武靶", stats: { might: 80, intellect: 80, command: 0 + 10, troops: 1000 }, skill: NOOP_PASSIVE },
    eqMightTgt: { name: "等武靶", stats: { might: 90, intellect: 80, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    allyDummy: { name: "友木桩", stats: { might: 50, intellect: 50, command: 5, troops: 1000 }, skill: NOOP_PASSIVE }
  });

  // 1) 目标武力 80 < 90：武圣按武力 90*2.10 = 189（绝不取更高智力 120），统率 10 减 3 = 186
  const resBonus = runBattle({
    playerFormation: [{ mainId: "gyHigh", deputyIds: [] }, { mainId: "allyDummy", deputyIds: [] }],
    enemyFormation: [{ mainId: "lowMightTgt", deputyIds: [] }, { mainId: "eqMightTgt", deputyIds: [] }],
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });
  const d1 = resBonus.events.find((e) => e.type === "damage" && e.actorId === "player-0");
  assertEqual(d1.powerType, "might", "武圣必须按武力结算");
  assertEqual(d1.rawDamage, Math.round(90 * 2.1), "目标武力低于自身应触发 2.10 倍");
  assertEqual(d1.amount, 189 - 3);

  // 2) 目标武力 90 === 90：武圣按基础倍率 90*1.65 = 149，减 3 = 146
  const resBase = runBattle({
    playerFormation: [{ mainId: "gyHigh", deputyIds: [] }, { mainId: "allyDummy", deputyIds: [] }],
    enemyFormation: [{ mainId: "eqMightTgt", deputyIds: [] }, { mainId: "lowMightTgt", deputyIds: [] }],
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });
  const d2 = resBase.events.find((e) => e.type === "damage" && e.actorId === "player-0");
  assertEqual(d2.rawDamage, Math.round(90 * 1.65), "武力相等不得触发破武加成");
  assertEqual(d2.amount, 149 - 3);

  // 3) 0% 未触发时走普攻：取武智较高项 120（智力）
  const resNormal = runBattle({
    playerFormation: [{ mainId: "gyNoTrig", deputyIds: [] }, { mainId: "allyDummy", deputyIds: [] }],
    enemyFormation: [{ mainId: "eqMightTgt", deputyIds: [] }, { mainId: "lowMightTgt", deputyIds: [] }],
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });
  const d3 = resNormal.events.find((e) => e.type === "damage" && e.actorId === "player-0");
  assertEqual(d3.source, "normal");
  assertEqual(d3.powerType, "intellect", "未触发攻击技时普攻取武智较高项");
  assertEqual(d3.rawDamage, 120);
});

test("12技能独立断言", "[攻击技] 张飞·咆哮（3段武力×0.70、仅首段吃增伤、目标阵亡即停不转火）", () => {
  const map = makeCustomHeroMap({
    zf: {
      name: "张飞测",
      stats: { might: 100, intellect: 40, command: 100, troops: 1000 },
      skill: { ...HERO_MAP.zhangfei.skill, chance: 1 }
    },
    zyBuff: {
      name: "赵云副",
      stats: { might: 100, intellect: 40, command: 50, troops: 1000 },
      skill: { ...HERO_MAP.zhaoyun.skill, chance: 1 } // 攻击前增伤 +60
    },
    ally: { name: "友桩", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    eFull: { name: "满血靶", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    eFragile: { name: "二段死靶", stats: { might: 50, intellect: 50, command: 10, troops: 180 }, skill: NOOP_PASSIVE },
    eOther: { name: "敌二", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE }
  });

  // 1) 满血靶吃满 3 段：第 1 段 (70+60)-3=127（消耗增伤），第 2/3 段 70-3=67
  const res3 = runBattle({
    playerFormation: [{ mainId: "zf", deputyIds: ["zyBuff"] }, { mainId: "ally", deputyIds: [] }],
    enemyFormation: [{ mainId: "eFull", deputyIds: [] }, { mainId: "eOther", deputyIds: [] }],
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });
  const hits = res3.events.filter((e) => e.type === "damage" && e.actorId === "player-0");
  assertEqual(hits.length, 3, "咆哮应打出 3 段伤害");
  assertEqual(hits[0].amount, 127, "第 1 段消耗龙胆 +60 增伤");
  assertEqual(hits[1].amount, 67, "第 2 段不再重复享受已消耗的增伤");
  assertEqual(hits[2].amount, 67, "第 3 段同样不享受已消耗的增伤");

  // 2) 目标 180 血：第 1 段 127 剩 53，第 2 段 67 致死，第 3 段必须中止且不得转火敌二
  const resStop = runBattle({
    playerFormation: [{ mainId: "zf", deputyIds: ["zyBuff"] }, { mainId: "ally", deputyIds: [] }],
    enemyFormation: [{ mainId: "eFragile", deputyIds: [] }, { mainId: "eOther", deputyIds: [] }],
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });
  const stopHits = resStop.events.filter((e) => e.type === "damage" && e.actorId === "player-0");
  assertEqual(stopHits.length, 2, "目标第 2 段阵亡后必须立即中止，不打第 3 段");
  assert(stopHits.every((h) => h.targetId === "enemy-0"), "咆哮中途不得转火其他目标");
});

test("12技能独立断言", "[攻击技] 诸葛亮·火计（敌方全体按席位升序、智力×1.25、仅首目标消耗增伤、逐目标卖血）", () => {
  const map = makeCustomHeroMap({
    zgl: {
      name: "诸葛测",
      stats: { might: 40, intellect: 100, command: 100, troops: 1000 },
      skill: { ...HERO_MAP.zhugeliang.skill, chance: 1 }
    },
    zyBuff: { name: "赵云副", stats: { might: 40, intellect: 40, command: 50, troops: 1000 }, skill: { ...HERO_MAP.zhaoyun.skill, chance: 1 } }, // 按主将武40 -> +24
    ally: { name: "友桩", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    e0Cnt: { name: "敌一刚烈", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: { ...HERO_MAP.xiahoudun.skill, chance: 1 } },
    e1: { name: "敌二", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE }
  });

  const res = runBattle({
    playerFormation: [{ mainId: "zgl", deputyIds: ["zyBuff"] }, { mainId: "ally", deputyIds: [] }],
    enemyFormation: [{ mainId: "e0Cnt", deputyIds: [] }, { mainId: "e1", deputyIds: [] }],
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });

  const aoeHits = res.events.filter((e) => e.type === "damage" && e.actorId === "player-0");
  assertEqual(aoeHits.length, 2, "火计应命中敌方全体 2 人");
  assertEqual(aoeHits[0].targetId, "enemy-0", "火计按席位升序先打 enemy-0");
  assertEqual(aoeHits[1].targetId, "enemy-1", "再打 enemy-1");
  assertEqual(aoeHits[0].powerType, "intellect");
  assertEqual(aoeHits[0].rawDamage, 125);
  assertEqual(aoeHits[0].dealBonus, 24, "仅首目标消耗已有增伤");
  assertEqual(aoeHits[1].dealBonus, 0, "次目标不得重复消耗增伤");

  // 校验 enemy-0 的刚烈在 enemy-1 受击之前立即触发
  const idxHit0 = res.events.findIndex((e) => e.type === "damage" && e.actorId === "player-0" && e.targetId === "enemy-0");
  const idxCounter0 = res.events.findIndex((e) => e.type === "damage" && e.source === "counter" && e.actorId === "enemy-0");
  const idxHit1 = res.events.findIndex((e) => e.type === "damage" && e.actorId === "player-0" && e.targetId === "enemy-1");
  assert(idxHit0 >= 0 && idxCounter0 > idxHit0 && idxHit1 > idxCounter0, "火计须逐目标结算并在打下个目标前立即处理卖血");
});

test("12技能独立断言", "[攻击技] 典韦·强袭（自损4%不触发卖血/不耗状态、1兵禁发回退普攻、单体武力×2.30）", () => {
  const map = makeCustomHeroMap({
    dwFull: {
      name: "典韦满",
      stats: { might: 100, intellect: 30, command: 100, troops: 1000 },
      skill: { ...HERO_MAP.dianwei.skill, chance: 1 }
    },
    dwOneHp: {
      name: "典韦1兵",
      stats: { might: 100, intellect: 30, command: 100, troops: 1 },
      skill: { ...HERO_MAP.dianwei.skill, chance: 1 }
    },
    xhdDep: { name: "夏侯副", stats: { might: 50, intellect: 50, command: 50, troops: 1000 }, skill: { ...HERO_MAP.xiahoudun.skill, chance: 1 } },
    ally: { name: "友桩", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    e0: { name: "靶甲", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    e1: { name: "靶乙", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE }
  });

  // 1) 正常发动：自损 40（不触发自身刚烈），伤害 100*2.30=230 减 3 = 227
  const res = runBattle({
    playerFormation: [{ mainId: "dwFull", deputyIds: ["xhdDep"] }, { mainId: "ally", deputyIds: [] }],
    enemyFormation: [{ mainId: "e0", deputyIds: [] }, { mainId: "e1", deputyIds: [] }],
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });
  const selfCostIdx = res.events.findIndex((e) => e.type === "self_cost" && e.unitId === "player-0");
  const selfAtkIdx = res.events.findIndex((e) => e.type === "attack_action" && e.actorId === "player-0");
  const selfCost = res.events[selfCostIdx];
  assert(selfCostIdx >= 0 && selfAtkIdx > selfCostIdx && selfCost.amount === 40 && selfCost.hp === 960, "强袭自损应为最大兵力 4%");
  const selfCounterOnCost = res.events
    .slice(selfCostIdx, selfAtkIdx)
    .filter((e) => e.type === "skill_trigger" && e.actorId === "player-0" && e.skillType === SKILL_TYPES.COUNTER);
  assertEqual(selfCounterOnCost.length, 0, "自损兵力绝不得触发卖血技");
  const dmg = res.events.find((e) => e.type === "damage" && e.actorId === "player-0");
  assertEqual(dmg.rawDamage, 230);
  assertEqual(dmg.amount, 227);

  // 2) 1 兵时强袭禁止发动，安全回退普攻
  const res1 = runBattle({
    playerFormation: [{ mainId: "dwOneHp", deputyIds: [] }, { mainId: "ally", deputyIds: [] }],
    enemyFormation: [{ mainId: "e0", deputyIds: [] }, { mainId: "e1", deputyIds: [] }],
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });
  const dmg1 = res1.events.find((e) => e.type === "damage" && e.actorId === "player-0");
  assertEqual(dmg1.source, "normal", "1 兵无法支付自损时强袭必须回退普攻");
  assertEqual(res1.events.filter((e) => e.type === "self_cost").length, 0);
});

test("12技能独立断言", "[控场技] 赵云·龙胆、周瑜·反间（击杀重选目标）、黄盖·苦肉（3连上限+1兵保护）、刘备·仁德（孤军兜底）", () => {
  // 1) 周瑜反间击杀残血对位目标后重选存活敌二进行普攻；对存活目标施加降伤
  const fjMap = makeCustomHeroMap({
    zy: { name: "周瑜测", stats: { might: 40, intellect: 100, command: 100, troops: 1000 }, skill: { ...HERO_MAP.zhouyu.skill, chance: 1 } },
    ally: { name: "友桩", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    eLow: { name: "残血敌一", stats: { might: 50, intellect: 50, command: 10, troops: 50 }, skill: NOOP_PASSIVE },
    eLive: { name: "存活敌二", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const fjRes = runBattle({
    playerFormation: [{ mainId: "zy", deputyIds: [] }, { mainId: "ally", deputyIds: [] }],
    enemyFormation: [{ mainId: "eLow", deputyIds: [] }, { mainId: "eLive", deputyIds: [] }],
    seed: 1,
    heroMap: fjMap,
    maxRounds: 1
  });
  const fjCtrlIdx = fjRes.events.findIndex((e) => e.type === "damage" && e.source === "control" && e.actorId === "player-0");
  const fjAtkIdx = fjRes.events.findIndex((e) => e.type === "attack_action" && e.actorId === "player-0");
  // MVP-1.2 P2-02：先断言索引 >= 0 再比较顺序
  assert(fjCtrlIdx >= 0 && fjAtkIdx >= 0 && fjCtrlIdx < fjAtkIdx, "[P2-02] 控场事件索引均 >=0 且先于攻击动作");
  assertEqual(fjRes.events[fjAtkIdx].targetId, "enemy-1", "反间击杀原目标后，后续攻击必须重选存活目标 enemy-1");
  assertEqual(
    fjRes.events.filter((e) => e.type === "status_apply" && e.targetId === "enemy-0").length,
    0,
    "反间击杀目标后不得向已阵亡目标施加降伤"
  );

  // 2) 黄盖苦肉：100% 连续触发被严格封顶在 3 次，且 1 兵保护不致死
  const krMap = makeCustomHeroMap({
    hg: {
      name: "黄盖测",
      stats: { might: 100, intellect: 50, command: 100, troops: 1000 },
      skill: { ...HERO_MAP.huanggai.skill, chance: 1, chainChance: 1, maxTriggers: 3 }
    },
    hgLow: {
      name: "黄盖40兵",
      stats: { might: 100, intellect: 50, command: 100, troops: 40 },
      skill: { ...HERO_MAP.huanggai.skill, chance: 1, chainChance: 1, maxTriggers: 3 }
    },
    ally: { name: "友桩", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    e0: { name: "靶甲", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    e1: { name: "靶乙", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const krRes = runBattle({
    playerFormation: [{ mainId: "hg", deputyIds: [] }, { mainId: "ally", deputyIds: [] }],
    enemyFormation: [{ mainId: "e0", deputyIds: [] }, { mainId: "e1", deputyIds: [] }],
    seed: 1,
    heroMap: krMap,
    maxRounds: 1
  });
  const krTriggers = krRes.events.filter((e) => e.type === "skill_trigger" && e.skillId === "ku_rou");
  assertEqual(krTriggers.length, 3, "苦肉连续触发含首次最多 3 次");
  const krDmg = krRes.events.find((e) => e.type === "damage" && e.actorId === "player-0");
  assertEqual(krDmg.dealBonus, 3 * 65, "3 次苦肉应累加 195 增伤并于普攻消费");

  // 40 兵苦肉（每次扣 round(40*0.03)=1 兵，仍可 3 次剩 37；测 2 兵只可 1 次剩 1 兵即停）
  const krMap2 = makeCustomHeroMap({
    hg2: {
      name: "黄盖2兵",
      stats: { might: 100, intellect: 50, command: 100, troops: 2 },
      skill: { ...HERO_MAP.huanggai.skill, chance: 1, chainChance: 1, maxTriggers: 3, selfCostRatio: 0.5 }
    },
    ally: { name: "友桩", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    e0: { name: "靶甲", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    e1: { name: "靶乙", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const krRes2 = runBattle({
    playerFormation: [{ mainId: "hg2", deputyIds: [] }, { mainId: "ally", deputyIds: [] }],
    enemyFormation: [{ mainId: "e0", deputyIds: [] }, { mainId: "e1", deputyIds: [] }],
    seed: 1,
    heroMap: krMap2,
    maxRounds: 1
  });
  assertEqual(krRes2.events.filter((e) => e.type === "skill_trigger" && e.skillId === "ku_rou").length, 1, "扣至 1 兵后苦肉必须停止连触");
  assert(krRes2.events.find((e) => e.type === "self_cost")?.hp === 1, "自损后保底剩余 1 兵");

  // 3) 刘备仁德：有队友时回血+给队友增伤；孤军（队友已死）时仍回血且跳过增伤不报错
  const rdMap = makeCustomHeroMap({
    lb: { name: "刘备测", stats: { might: 70, intellect: 70, command: 100, troops: 1000 }, skill: { ...HERO_MAP.liubei.skill, chance: 1 } },
    allyDead: { name: "脆队友", stats: { might: 50, intellect: 50, command: 10, troops: 10 }, skill: NOOP_PASSIVE },
    eFast: { name: "高速杀手", stats: { might: 200, intellect: 50, command: 150, troops: 1000 }, skill: NOOP_PASSIVE },
    eSlow: { name: "靶一", stats: { might: 50, intellect: 50, command: 120, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const rdSolo = runBattle({
    playerFormation: [{ mainId: "lb", deputyIds: [] }, { mainId: "allyDead", deputyIds: [] }],
    enemyFormation: [{ mainId: "eSlow", deputyIds: [] }, { mainId: "eFast", deputyIds: [] }],
    seed: 1,
    heroMap: rdMap,
    maxRounds: 1
  });
  const lbHeal = rdSolo.events.find((e) => e.type === "heal" && e.targetId === "player-0");
  assert(Boolean(lbHeal) && lbHeal.amount > 0 && lbHeal.hp <= 1000, "孤军时仁德仍应治疗自身且不溢出");
  assertEqual(
    rdSolo.events.filter((e) => e.type === "status_apply" && e.skillName === "仁德").length,
    0,
    "孤军无其他存活队友时仁德应跳过队友增伤"
  );
});

test("12技能独立断言", "[卖血技 & 被动技] 郭嘉·遗计（阵亡必发含刚烈反死/孤军兜底）、夏侯惇·刚烈（不递归/反死中断）、曹操·奸雄、孙权·制衡", () => {
  // 1) 孙权·制衡幂等与概率控制
  const sqUnit = {
    id: "p0",
    name: "孙权",
    side: "player",
    baseStats: { might: 68, intellect: 86, command: 95, troops: 1050 },
    might: 68,
    intellect: 86,
    command: 95,
    hp: 1050,
    maxHp: 1050,
    passiveEvaluated: false,
    passiveApplied: false,
    skills: { [SKILL_TYPES.PASSIVE]: { hero: HERO_MAP.sunquan, skill: { ...HERO_MAP.sunquan.skill, chance: 1 } } }
  };
  const pEvs = [];
  assertEqual(applyPassiveSkill(sqUnit, createRng(1), pEvs), true);
  assertEqual(applyPassiveSkill(sqUnit, createRng(1), pEvs), false, "制衡二次调用不得叠加");
  assertEqual(sqUnit.command, Math.round(95 * 1.15));
  assertEqual(sqUnit.intellect, Math.round(86 * 1.15));

  // 2) 郭嘉遗计：即使受伤概率 0%，被敌方刚烈反死时仍必发一次遗计给存活队友（不递归）
  const yjMap = makeCustomHeroMap({
    gjFragile: {
      name: "残血郭嘉",
      stats: { might: 50, intellect: 100, command: 120, troops: 20 },
      skill: { ...HERO_MAP.guojia.skill, chance: 0 } // 0% 受伤概率，仅测阵亡必发！
    },
    allySurvive: { name: "存活队友", stats: { might: 80, intellect: 80, command: 50, troops: 1000 }, skill: NOOP_PASSIVE },
    eGangLie: { name: "敌刚烈", stats: { might: 50, intellect: 50, command: 100, troops: 1000 }, skill: { ...HERO_MAP.xiahoudun.skill, chance: 1 } },
    eOther: { name: "敌二", stats: { might: 50, intellect: 50, command: 40, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const yjRes = runBattle({
    playerFormation: [{ mainId: "gjFragile", deputyIds: [] }, { mainId: "allySurvive", deputyIds: [] }],
    enemyFormation: [{ mainId: "eGangLie", deputyIds: [] }, { mainId: "eOther", deputyIds: [] }],
    seed: 1,
    heroMap: yjMap,
    maxRounds: 1
  });
  const deathYiJi = yjRes.events.filter((e) => e.type === "skill_trigger" && e.skillId === "yi_ji" && e.isDeathTrigger === true);
  assertEqual(deathYiJi.length, 1, "郭嘉被刚烈反死时必须独立触发 1 次阵亡遗计");
  const allyShield = yjRes.events.find((e) => e.type === "status_apply" && e.targetId === "player-1" && e.field === "nextTakenReduction");
  assert(Boolean(allyShield) && allyShield.amount === 65, "存活队友应获得智力 100×0.65 = 65 下次受击减免");
  assertEqual(
    yjRes.events.filter((e) => e.type === "status_apply" && e.skillName === "遗计").length,
    1,
    "2v2 仅剩 1 名存活队友时遗计只施加一次，禁止重复补发"
  );

  // 3) 曹操奸雄（受敌伤降低来源下次输出、提升自身下次输出）+ 刚烈不递归
  const jxMap = makeCustomHeroMap({
    attacker: { name: "攻手", stats: { might: 100, intellect: 50, command: 120, troops: 1000 }, skill: { ...HERO_MAP.xiahoudun.skill, chance: 1 } },
    ally: { name: "友桩", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    cc: { name: "曹操测", stats: { might: 75, intellect: 94, command: 100, troops: 1000 }, skill: { ...HERO_MAP.caocao.skill, chance: 1 } },
    e2: { name: "敌刚烈", stats: { might: 50, intellect: 50, command: 100, troops: 1000 }, skill: { ...HERO_MAP.xiahoudun.skill, chance: 1 } }
  });
  const jxRes = runBattle({
    playerFormation: [{ mainId: "attacker", deputyIds: [] }, { mainId: "ally", deputyIds: [] }],
    enemyFormation: [{ mainId: "cc", deputyIds: [] }, { mainId: "e2", deputyIds: [] }],
    seed: 1,
    heroMap: jxMap,
    maxRounds: 1
  });
  const penEv = jxRes.events.find((e) => e.type === "status_apply" && e.skillName === "奸雄" && e.field === "nextDealPenalty" && e.targetId === "player-0");
  const bonEv = jxRes.events.find((e) => e.type === "status_apply" && e.skillName === "奸雄" && e.field === "nextDealBonus" && e.targetId === "enemy-0");
  assert(Boolean(penEv) && penEv.amount === 45, "奸雄应降低来源 统率×45% 输出");
  assert(Boolean(bonEv) && bonEv.amount === 55, "奸雄应提升自身 统率×55% 输出");
  // 验证刚烈不递归（敌二被普攻反击友桩，若友桩也有刚烈也不得递归）
  const recMap = makeCustomHeroMap({
    gA: { name: "反甲", stats: { might: 80, intellect: 50, command: 100, troops: 1000 }, skill: { ...HERO_MAP.xiahoudun.skill, chance: 1 } },
    gB: { name: "反乙", stats: { might: 80, intellect: 50, command: 100, troops: 1000 }, skill: { ...HERO_MAP.xiahoudun.skill, chance: 1 } },
    gC: { name: "桩1", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    gD: { name: "桩2", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const recRes = runBattle({
    playerFormation: [{ mainId: "gA", deputyIds: [] }, { mainId: "gC", deputyIds: [] }],
    enemyFormation: [{ mainId: "gB", deputyIds: [] }, { mainId: "gD", deputyIds: [] }],
    seed: 1,
    heroMap: recMap,
    maxRounds: 1
  });
  assertEqual(
    recRes.events.filter((e) => e.type === "damage" && e.source === "counter").length,
    2,
    "双方各普攻 1 次各反击 1 次，刚烈绝不得递归触发卖血"
  );
});

test("回归与边界", "[P2-01 补齐] 优先攻击对位目标、对位阵亡后自动转火且绝不攻击已阵亡目标", () => {
  const map = makeCustomHeroMap({
    nuker: { name: "高攻将", stats: { might: 500, intellect: 50, command: 130, troops: 1000 }, skill: NOOP_PASSIVE },
    ally: { name: "友二", stats: { might: 50, intellect: 50, command: 50, troops: 1000 }, skill: NOOP_PASSIVE },
    e0Fragile: { name: "脆敌一", stats: { might: 10, intellect: 10, command: 10, troops: 300 }, skill: NOOP_PASSIVE },
    e1Tank: { name: "厚敌二", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE }
  });

  const res = runBattle({
    playerFormation: [{ mainId: "nuker", deputyIds: [] }, { mainId: "ally", deputyIds: [] }],
    enemyFormation: [{ mainId: "e0Fragile", deputyIds: [] }, { mainId: "e1Tank", deputyIds: [] }],
    seed: 1,
    heroMap: map
  });

  const nukerAttacks = res.events.filter((e) => e.type === "attack_action" && e.actorId === "player-0");
  assert(nukerAttacks.length >= 2, "高攻将应至少出手 2 次");
  assertEqual(nukerAttacks[0].targetId, "enemy-0", "首次攻击必须优先对位 enemy-0");
  assertEqual(nukerAttacks[1].targetId, "enemy-1", "enemy-0 阵亡后必须自动转火 enemy-1");

  const e0DeathIdx = res.events.findIndex((e) => e.type === "unit_defeated" && e.unitId === "enemy-0");
  assert(e0DeathIdx >= 0, "enemy-0 应有阵亡事件");
  const attacksAfterDeath = res.events
    .slice(e0DeathIdx + 1)
    .filter((e) => (e.type === "attack_action" || e.type === "damage") && e.targetId === "enemy-0");
  assertEqual(attacksAfterDeath.length, 0, "阵亡后绝不得再攻击已阵亡目标");
});

test("回归与边界", "状态上限 300 封顶、50 回合平局上限与固定种子 #20261212 10次连跑确定性一致", () => {
  // 1) 状态上限 300
  const capMap = makeCustomHeroMap({
    superKr: {
      name: "超苦肉",
      stats: { might: 300, intellect: 50, command: 100, troops: 1000 },
      skill: { ...HERO_MAP.huanggai.skill, chance: 1, chainChance: 1, maxTriggers: 3 } // 3 * 195 = 585 -> 封顶 300
    },
    ally: { name: "友桩", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    e0: { name: "靶甲", stats: { might: 10, intellect: 10, command: 10, troops: 2000 }, skill: NOOP_PASSIVE },
    e1: { name: "靶乙", stats: { might: 10, intellect: 10, command: 10, troops: 2000 }, skill: NOOP_PASSIVE }
  });
  const capRes = runBattle({
    playerFormation: [{ mainId: "superKr", deputyIds: [] }, { mainId: "ally", deputyIds: [] }],
    enemyFormation: [{ mainId: "e0", deputyIds: [] }, { mainId: "e1", deputyIds: [] }],
    seed: 1,
    heroMap: capMap,
    maxRounds: 1
  });
  const capDmg = capRes.events.find((e) => e.type === "damage" && e.actorId === "player-0");
  assertEqual(capDmg.dealBonus, STATUS_CAP, "一次性增伤状态必须受 300 上限封顶");

  // 2) 50 回合平局上限 + 非法 maxRounds 校验
  const tankMap = makeCustomHeroMap({
    t1: { name: "盾1", stats: { might: 10, intellect: 10, command: 999, troops: 1000 }, skill: NOOP_PASSIVE },
    t2: { name: "盾2", stats: { might: 10, intellect: 10, command: 999, troops: 1000 }, skill: NOOP_PASSIVE },
    t3: { name: "盾3", stats: { might: 10, intellect: 10, command: 999, troops: 1000 }, skill: NOOP_PASSIVE },
    t4: { name: "盾4", stats: { might: 10, intellect: 10, command: 999, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const drawRes = runBattle({
    playerFormation: [{ mainId: "t1", deputyIds: [] }, { mainId: "t2", deputyIds: [] }],
    enemyFormation: [{ mainId: "t3", deputyIds: [] }, { mainId: "t4", deputyIds: [] }],
    seed: 1,
    heroMap: tankMap
  });
  assertEqual(drawRes.winner, "draw");
  assertEqual(drawRes.rounds, 50);
  assertEqual(drawRes.finalUnits[0].hp, 950, "[P2-02] 极高统率下 50 回合保底 1 伤精确扣 50 兵");

  // 3) 固定种子 #20261212 默认阵容连跑 10 次逐字一致 + 黄金回归基准
  const first = runBattle({
    playerFormation: DEFAULT_PLAYER_FORMATION,
    enemyFormation: PRESET_ENEMY_FORMATION,
    seed: 20261212,
    heroMap: HERO_MAP
  });
  assertEqual(first.seed, 20261212);
  assertEqual(first.winner, "player", "MVP-1.3 基准胜负");
  assertEqual(first.rounds, 7, "MVP-1.3 基准回合数");
  assertEqual(first.events.length, 187, "MVP-1.3 基准事件总数");
  const hpMap = Object.fromEntries(first.finalUnits.map((u) => [u.id, `${u.hp}/${u.maxHp}`]));
  assertEqual(hpMap["player-0"], "436/1050", "关羽最终兵力基准");
  assertEqual(hpMap["player-1"], "0/850", "诸葛亮最终兵力基准");
  assertEqual(hpMap["enemy-0"], "0/1150", "张飞最终兵力基准");
  assertEqual(hpMap["enemy-1"], "0/950", "周瑜最终兵力基准");

  for (let i = 0; i < 10; i += 1) {
    const again = runBattle({
      playerFormation: DEFAULT_PLAYER_FORMATION,
      enemyFormation: PRESET_ENEMY_FORMATION,
      seed: 20261212,
      heroMap: HERO_MAP
    });
    assertEqual(again.winner, first.winner);
    assertEqual(again.rounds, first.rounds);
    assertDeepEqual(again.finalUnits, first.finalUnits);
    assertDeepEqual(again.events, first.events);
  }
});

test("MVP-1.3-R1 补强", "[P1-01] 真实武将组合精确舍入（赵云+孙权制衡=104，黄盖+典韦强袭=196）", () => {
  const exactMap = makeCustomHeroMap({
    sunquan100: { ...HERO_MAP.sunquan, id: "sunquan100", skill: { ...HERO_MAP.sunquan.skill, chance: 1 } },
    dianwei100: { ...HERO_MAP.dianwei, id: "dianwei100", skill: { ...HERO_MAP.dianwei.skill, chance: 1 } },
    e0: { name: "木桩甲", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    e1: { name: "木桩乙", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE }
  });

  const res = runBattle({
    playerFormation: [
      { mainId: "zhaoyun", deputyIds: ["sunquan100"] },
      { mainId: "huanggai", deputyIds: ["dianwei100"] }
    ],
    enemyFormation: [
      { mainId: "e0", deputyIds: [] },
      { mainId: "e1", deputyIds: [] }
    ],
    seed: 1,
    heroMap: exactMap,
    maxRounds: 1
  });

  const zyInit = res.initialUnits.find((u) => u.id === "player-0");
  assertEqual(zyInit.command, 104, "赵云(统90)+孙权制衡(+15%)精确统率必须为 104");

  const hgDmg = res.events.find((e) => e.type === "damage" && e.actorId === "player-1" && e.skillName === "强袭");
  assert(Boolean(hgDmg), "黄盖携典韦应发动强袭");
  assertEqual(hgDmg.rawDamage, 196, "黄盖(武85)+典韦强袭(2.30x)原始伤害必须为 196");
});

test("MVP-1.3-R1 补强", "[P2-02] RNG 0%/100%边界、同统率固定席位、制衡抢先手与非法回合参数拒绝", () => {
  // 1) RNG 0% 与 100% 边界
  const rng = createRng(42);
  for (let i = 0; i < 100; i += 1) {
    assertEqual(rng.roll(0), false, "0% 绝不触发");
    assertEqual(rng.roll(1), true, "100% 必触发");
  }

  // 2) 同统率固定席位顺序：player-0 → enemy-0 → player-1 → enemy-1
  const tieMap = makeCustomHeroMap({
    s1: { name: "甲", stats: { might: 50, intellect: 50, command: 80, troops: 1000 }, skill: NOOP_PASSIVE },
    s2: { name: "乙", stats: { might: 50, intellect: 50, command: 80, troops: 1000 }, skill: NOOP_PASSIVE },
    s3: { name: "丙", stats: { might: 50, intellect: 50, command: 80, troops: 1000 }, skill: NOOP_PASSIVE },
    s4: { name: "丁", stats: { might: 50, intellect: 50, command: 80, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const tieRes = runBattle({
    playerFormation: [{ mainId: "s1", deputyIds: [] }, { mainId: "s2", deputyIds: [] }],
    enemyFormation: [{ mainId: "s3", deputyIds: [] }, { mainId: "s4", deputyIds: [] }],
    seed: 1,
    heroMap: tieMap,
    maxRounds: 1
  });
  assertDeepEqual(
    tieRes.events.filter((e) => e.type === "attack_action").map((e) => e.actorId),
    ["player-0", "enemy-0", "player-1", "enemy-1"],
    "同统率必须按固定席位顺序行动"
  );

  // 3) 制衡提升统率后抢占先手（90→104 超越 98）
  const fastMap = makeCustomHeroMap({
    sq100: { ...HERO_MAP.sunquan, id: "sq100", skill: { ...HERO_MAP.sunquan.skill, chance: 1 } },
    slowUnit: { name: "统90", stats: { might: 50, intellect: 50, command: 90, troops: 1000 }, skill: { ...HERO_MAP.guanyu.skill, chance: 0 } },
    fastUnit: { name: "统98", stats: { might: 50, intellect: 50, command: 98, troops: 1000 }, skill: NOOP_PASSIVE },
    d1: { name: "配1", stats: { might: 50, intellect: 50, command: 50, troops: 1000 }, skill: NOOP_PASSIVE },
    d2: { name: "配2", stats: { might: 50, intellect: 50, command: 50, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const fastRes = runBattle({
    playerFormation: [{ mainId: "slowUnit", deputyIds: ["sq100"] }, { mainId: "d1", deputyIds: [] }],
    enemyFormation: [{ mainId: "fastUnit", deputyIds: [] }, { mainId: "d2", deputyIds: [] }],
    seed: 1,
    heroMap: fastMap,
    maxRounds: 1
  });
  assertEqual(fastRes.events.find((e) => e.type === "attack_action")?.actorId, "player-0", "制衡提升统率至 104 应先于 98 行动");

  // 4) 非法 maxRounds 拒绝
  for (const badMax of [0, -5, 1.5, 1001]) {
    let threw = false;
    try {
      runBattle({
        playerFormation: DEFAULT_PLAYER_FORMATION,
        enemyFormation: PRESET_ENEMY_FORMATION,
        seed: 1,
        heroMap: HERO_MAP,
        maxRounds: badMax
      });
    } catch {
      threw = true;
    }
    assert(threw, `非法 maxRounds=${badMax} 必须抛出异常`);
  }
});

test("MVP-1.3-R1 补强", "[P2-03] 龙胆减免消耗、反间降伤、仁德队友增伤、遗计孤军阵亡、刚烈反杀中断与状态跨轮/封顶/阵亡清零", () => {
  // 1) 龙胆受击减免消耗清零 + 反间存活降伤消耗 + 仁德给存活队友增伤消耗
  const comboMap = makeCustomHeroMap({
    zy: { name: "龙胆主", stats: { might: 100, intellect: 50, command: 120, troops: 1000 }, skill: { ...HERO_MAP.zhaoyun.skill, chance: 1 } },
    lb: { name: "仁德主", stats: { might: 50, intellect: 50, command: 110, troops: 1000 }, skill: { ...HERO_MAP.liubei.skill, chance: 1 } },
    fj: { name: "反间敌", stats: { might: 50, intellect: 100, command: 100, troops: 1000 }, skill: { ...HERO_MAP.zhouyu.skill, chance: 1 } },
    e2: { name: "木桩敌", stats: { might: 100, intellect: 50, command: 90, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const cRes = runBattle({
    playerFormation: [{ mainId: "zy", deputyIds: [] }, { mainId: "lb", deputyIds: [] }],
    enemyFormation: [{ mainId: "fj", deputyIds: [] }, { mainId: "e2", deputyIds: [] }],
    seed: 1,
    heroMap: comboMap,
    maxRounds: 2
  });
  // R1：zy(统120) 触发龙胆获得 45 减免 -> lb(统110) 触发仁德给 zy 增伤 61 -> fj(统100) 反间直伤命中 zy，消耗 zy 的 45 减免并施加 45 降伤 -> R2 zy 出手同时消费 仁德+龙胆增伤与反间降伤！
  const shieldConsume = cRes.events.find(
    (e) => e.type === "status_consume" && e.unitId === "player-0" && e.consumed.nextTakenReduction === 45
  );
  assert(Boolean(shieldConsume), "龙胆受击减免 45 应在受击时实际消耗并清零");
  assertEqual(shieldConsume.statuses.nextTakenReduction, 0);

  const fjPenalty = cRes.events.find(
    (e) => e.type === "status_apply" && e.skillName === "反间" && e.targetId === "player-0" && e.field === "nextDealPenalty"
  );
  assert(Boolean(fjPenalty) && fjPenalty.applied === 45, "反间应对存活目标施加 45 降伤");

  const rdBuff = cRes.events.find(
    (e) => e.type === "status_apply" && e.skillName === "仁德" && e.targetId === "player-0" && e.field === "nextDealBonus"
  );
  assert(Boolean(rdBuff) && rdBuff.applied === 61, "仁德应对存活队友施加 统率110×0.55=61 增伤");

  // 跨回合验证：R1 获得的仁德增伤(61)与反间降伤(45)均跨回合保留并在 R2 zy 首次伤害消费
  const r2ZyDmg = cRes.events.find((e) => e.round === 2 && e.type === "damage" && e.actorId === "player-0");
  assert(Boolean(r2ZyDmg) && r2ZyDmg.dealPenalty === 45 && r2ZyDmg.dealBonus >= 61, "增/降伤状态应跨回合保留并于 R2 消费");

  // 2) 遗计孤军阵亡必发（noValidTarget === true）+ 阵亡清除未消耗状态
  const soloMap = makeCustomHeroMap({
    killer: { name: "一击杀", stats: { might: 500, intellect: 50, command: 150, troops: 1000 }, skill: NOOP_PASSIVE },
    ally: { name: "友二高统", stats: { might: 50, intellect: 50, command: 200, troops: 1000 }, skill: NOOP_PASSIVE },
    gjSolo: { name: "孤军郭嘉", stats: { might: 30, intellect: 100, command: 100, troops: 100 }, skill: { ...HERO_MAP.guojia.skill, chance: 0 } },
    gjDeadFirst: { name: "先死队友", stats: { might: 30, intellect: 50, command: 220, troops: 10 }, skill: NOOP_PASSIVE },
    xhdKill: { name: "反杀副", stats: { might: 50, intellect: 50, command: 50, troops: 1000 }, skill: { ...HERO_MAP.xiahoudun.skill, chance: 1 } }
  });
  const soloRes = runBattle({
    playerFormation: [{ mainId: "killer", deputyIds: [] }, { mainId: "ally", deputyIds: ["xhdKill"] }],
    enemyFormation: [{ mainId: "gjSolo", deputyIds: [] }, { mainId: "gjDeadFirst", deputyIds: [] }],
    seed: 1,
    heroMap: soloMap,
    maxRounds: 1
  });
  const soloYj = soloRes.events.find((e) => e.type === "skill_trigger" && e.skillId === "yi_ji" && e.isDeathTrigger === true);
  assert(Boolean(soloYj) && soloYj.noValidTarget === true, "遗计孤军阵亡时仍必发且标记 noValidTarget=true");
  const deadGj = soloRes.finalUnits.find((u) => u.id === "enemy-0");
  assertEqual(deadGj.nextDealBonus + deadGj.nextDealPenalty + deadGj.nextTakenReduction, 0, "阵亡后所有一次性状态必须清零");

  // 3) 刚烈反杀中断张飞咆哮剩余段数与诸葛亮火计剩余目标 + 封顶 applied < amount
  const stopMap = makeCustomHeroMap({
    zfGlass: { name: "残血张飞", stats: { might: 100, intellect: 40, command: 120, troops: 50 }, skill: { ...HERO_MAP.zhangfei.skill, chance: 1 } },
    zglGlass: { name: "残血诸葛", stats: { might: 40, intellect: 100, command: 115, troops: 50 }, skill: { ...HERO_MAP.zhugeliang.skill, chance: 1 } },
    eGangLie: { name: "高统刚烈", stats: { might: 50, intellect: 50, command: 100, troops: 1000 }, skill: { ...HERO_MAP.xiahoudun.skill, chance: 1 } },
    eAlive: { name: "未受击敌二", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const stopRes = runBattle({
    playerFormation: [{ mainId: "zfGlass", deputyIds: [] }, { mainId: "zglGlass", deputyIds: [] }],
    enemyFormation: [{ mainId: "eGangLie", deputyIds: [] }, { mainId: "eAlive", deputyIds: [] }],
    seed: 1,
    heroMap: stopMap,
    maxRounds: 1
  });
  assertEqual(
    stopRes.events.filter((e) => e.type === "damage" && e.actorId === "player-0").length,
    1,
    "张飞第 1 段被刚烈反杀后必须中止第 2/3 段"
  );
  assertEqual(
    stopRes.events.filter((e) => e.type === "damage" && e.actorId === "player-1").length,
    1,
    "诸葛亮火计命中敌一被刚烈反杀后必须中止对敌二结算"
  );

  // 4) 封顶时 status_apply 精确记录 applied < amount 与 capped=true
  const capEvMap = makeCustomHeroMap({
    krBig: { name: "封顶苦肉", stats: { might: 250, intellect: 50, command: 100, troops: 1000 }, skill: { ...HERO_MAP.huanggai.skill, chance: 1, chainChance: 1, maxTriggers: 3 } },
    ally: { name: "友二", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    e0: { name: "木桩1", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    e1: { name: "木桩2", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const capEvRes = runBattle({
    playerFormation: [{ mainId: "krBig", deputyIds: [] }, { mainId: "ally", deputyIds: [] }],
    enemyFormation: [{ mainId: "e0", deputyIds: [] }, { mainId: "e1", deputyIds: [] }],
    seed: 1,
    heroMap: capEvMap,
    maxRounds: 1
  });
  const statusEvs = capEvRes.events.filter((e) => e.type === "status_apply" && e.targetId === "player-0");
  assertEqual(statusEvs.length, 3);
  assertEqual(statusEvs[0].applied, 163);
  assertEqual(statusEvs[1].applied, 137, "第 2 次苦肉触发封顶：300 - 163 = 137");
  assertEqual(statusEvs[1].capped, true);
  assertEqual(statusEvs[2].applied, 0, "第 3 次已满 300 实际增量为 0");
  assertEqual(statusEvs[2].capped, true);
});

test("MVP-1.3-R2 补强", "[P2-03 闭环] 受击减免跨回合保留并在次回合抵扣清零；阵亡前明确持有非零增伤状态于阵亡后清零", () => {
  // 1) 受击减免跨回合保留：R1 eFast(统120) 先攻打 zySlow(统50)，随后 zySlow 触发龙胆获得 45 受击减免（R1 未被消耗）；
  //    R2 eFast 先攻打 zySlow，验证该 45 减免跨回合保留、在 R2 实际抵扣伤害并清零。
  const shieldCarryMap = makeCustomHeroMap({
    zySlow: { name: "后手龙胆", stats: { might: 100, intellect: 50, command: 50, troops: 1000 }, skill: { ...HERO_MAP.zhaoyun.skill, chance: 1 } },
    ally: { name: "友桩", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    eFast: { name: "先手普攻", stats: { might: 100, intellect: 50, command: 120, troops: 1000 }, skill: NOOP_PASSIVE },
    e2: { name: "敌桩", stats: { might: 10, intellect: 10, command: 20, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const scRes = runBattle({
    playerFormation: [{ mainId: "zySlow", deputyIds: [] }, { mainId: "ally", deputyIds: [] }],
    enemyFormation: [{ mainId: "eFast", deputyIds: [] }, { mainId: "e2", deputyIds: [] }],
    seed: 1,
    heroMap: shieldCarryMap,
    maxRounds: 2
  });
  const r1ShieldGain = scRes.events.find(
    (e) => e.round === 1 && e.type === "status_apply" && e.targetId === "player-0" && e.field === "nextTakenReduction"
  );
  const r1ShieldConsumes = scRes.events.filter(
    (e) => e.round === 1 && e.type === "status_consume" && e.unitId === "player-0" && e.consumed.nextTakenReduction > 0
  );
  assert(Boolean(r1ShieldGain) && r1ShieldGain.applied === 45, "R1 龙胆应为后手单位挂上 45 受击减免");
  assertEqual(r1ShieldConsumes.length, 0, "R1 结束前该 45 受击减免不应被消耗");

  const r2HitOnZy = scRes.events.find((e) => e.round === 2 && e.type === "damage" && e.targetId === "player-0");
  const r2ShieldConsume = scRes.events.find(
    (e) => e.round === 2 && e.type === "status_consume" && e.unitId === "player-0" && e.consumed.nextTakenReduction === 45
  );
  // eFast(武100) 打 zySlow(统50 减伤15 -> 85，再扣跨回合减免45 -> 实际伤害 40)
  assert(Boolean(r2HitOnZy) && r2HitOnZy.takenReduction === 45 && r2HitOnZy.amount === 40, "R2 必须实际抵扣跨回合保留的 45 受击减免（100-15-45=40）");
  assert(Boolean(r2ShieldConsume) && r2ShieldConsume.statuses.nextTakenReduction === 0, "R2 抵扣后受击减免必须清零");

  // 2) 阵亡前明确持有非零未消耗增伤状态，阵亡后强制清零（而非通过攻击消费）
  const deathClearMap = makeCustomHeroMap({
    killer: { name: "中速斩杀", stats: { might: 500, intellect: 50, command: 120, troops: 1000 }, skill: NOOP_PASSIVE },
    ally: { name: "友桩", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    buffedVictim: { name: "带增伤靶", stats: { might: 50, intellect: 50, command: 80, troops: 100 }, skill: NOOP_PASSIVE },
    lbFaster: { name: "高速仁德", stats: { might: 50, intellect: 50, command: 140, troops: 1000 }, skill: { ...HERO_MAP.liubei.skill, chance: 1 } }
  });
  const dcRes = runBattle({
    playerFormation: [{ mainId: "killer", deputyIds: [] }, { mainId: "ally", deputyIds: [] }],
    enemyFormation: [{ mainId: "buffedVictim", deputyIds: [] }, { mainId: "lbFaster", deputyIds: [] }],
    seed: 1,
    heroMap: deathClearMap,
    maxRounds: 1
  });
  const victimGain = dcRes.events.find(
    (e) => e.type === "status_apply" && e.targetId === "enemy-0" && e.field === "nextDealBonus"
  );
  const victimConsumes = dcRes.events.filter(
    (e) => e.type === "status_consume" && e.unitId === "enemy-0"
  );
  const victimDefeat = dcRes.events.find((e) => e.type === "unit_defeated" && e.unitId === "enemy-0");
  assert(Boolean(victimGain) && victimGain.value === 77, "阵亡前 enemy-0 必须明确获得非零增伤 77（统140×0.55）");
  assertEqual(victimConsumes.length, 0, "enemy-0 阵亡前未曾出手消费该增伤");
  assert(Boolean(victimDefeat), "enemy-0 应在获得增伤后被中速斩杀击杀");

  const victimFinal = dcRes.finalUnits.find((u) => u.id === "enemy-0");
  assertEqual(victimFinal.alive, false);
  assertEqual(victimFinal.nextDealBonus, 0, "阵亡前持有的 77 增伤必须在阵亡后被清零");
  assertEqual(victimFinal.nextDealPenalty, 0);
  assertEqual(victimFinal.nextTakenReduction, 0);
});

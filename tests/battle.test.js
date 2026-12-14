// MVP-1.4 十二武将技能全回归 + 3v3 战场与后备 FIFO 顺序补位专项断言测试

import {
  DEFAULT_PLAYER_FORMATION,
  HERO_MAP,
  PRESET_ENEMY_FORMATION,
  SKILL_TYPES
} from "../src/core/heroes.js";
import { STATUS_CAP, createEmptySquad } from "../src/core/rules.js";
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

/**
 * 构造 v2 编队：starters 自动补齐至固定 3 席，reserves 为 0~2 名后备
 */
function mkForm(starters, reserves = []) {
  const padded = [
    starters[0] || createEmptySquad(),
    starters[1] || createEmptySquad(),
    starters[2] || createEmptySquad()
  ];
  return { starters: padded, reserves };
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

// ===== 一、原有 12 武将专属技能与 MVP-1.3 回归断言（全量适配 v2 与独立 unitId） =====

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
    lowMightTgt: { name: "低武靶", stats: { might: 80, intellect: 80, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    eqMightTgt: { name: "等武靶", stats: { might: 90, intellect: 80, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    allyDummy: { name: "友木桩", stats: { might: 50, intellect: 50, command: 5, troops: 1000 }, skill: NOOP_PASSIVE }
  });

  // 1) 目标武力 80 < 90：武圣按武力 90*2.10 = 189（绝不取更高智力 120），统率 10 减 3 = 186
  const resBonus = runBattle({
    playerFormation: mkForm([{ mainId: "gyHigh", deputyIds: [] }, { mainId: "allyDummy", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "lowMightTgt", deputyIds: [] }, { mainId: "eqMightTgt", deputyIds: [] }]),
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });
  const d1 = resBonus.events.find((e) => e.type === "damage" && e.actorId === "player-starter-0");
  assertEqual(d1.powerType, "might", "武圣必须按武力结算");
  assertEqual(d1.rawDamage, Math.round(90 * 2.1), "目标武力低于自身应触发 2.10 倍");
  assertEqual(d1.amount, 189 - 3);

  // 2) 目标武力 90 === 90：武圣按基础倍率 90*1.65 = 149，减 3 = 146
  const resBase = runBattle({
    playerFormation: mkForm([{ mainId: "gyHigh", deputyIds: [] }, { mainId: "allyDummy", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "eqMightTgt", deputyIds: [] }, { mainId: "lowMightTgt", deputyIds: [] }]),
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });
  const d2 = resBase.events.find((e) => e.type === "damage" && e.actorId === "player-starter-0");
  assertEqual(d2.rawDamage, Math.round(90 * 1.65), "武力相等不得触发破武加成");
  assertEqual(d2.amount, 149 - 3);

  // 3) 0% 未触发时走普攻：取武智较高项 120（智力）
  const resNormal = runBattle({
    playerFormation: mkForm([{ mainId: "gyNoTrig", deputyIds: [] }, { mainId: "allyDummy", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "eqMightTgt", deputyIds: [] }, { mainId: "lowMightTgt", deputyIds: [] }]),
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });
  const d3 = resNormal.events.find((e) => e.type === "damage" && e.actorId === "player-starter-0");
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
    playerFormation: mkForm([{ mainId: "zf", deputyIds: ["zyBuff"] }, { mainId: "ally", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "eFull", deputyIds: [] }, { mainId: "eOther", deputyIds: [] }]),
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });
  const hits = res3.events.filter((e) => e.type === "damage" && e.actorId === "player-starter-0");
  assertEqual(hits.length, 3, "咆哮应打出 3 段伤害");
  assertEqual(hits[0].amount, 127, "第 1 段消耗龙胆 +60 增伤");
  assertEqual(hits[1].amount, 67, "第 2 段不再重复享受已消耗的增伤");
  assertEqual(hits[2].amount, 67, "第 3 段同样不享受已消耗的增伤");

  // 2) 目标 180 血：第 1 段 127 剩 53，第 2 段 67 致死，第 3 段必须中止且不得转火敌二
  const resStop = runBattle({
    playerFormation: mkForm([{ mainId: "zf", deputyIds: ["zyBuff"] }, { mainId: "ally", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "eFragile", deputyIds: [] }, { mainId: "eOther", deputyIds: [] }]),
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });
  const stopHits = resStop.events.filter((e) => e.type === "damage" && e.actorId === "player-starter-0");
  assertEqual(stopHits.length, 2, "目标第 2 段阵亡后必须立即中止，不打第 3 段");
  assert(stopHits.every((h) => h.targetId === "enemy-starter-0"), "咆哮中途不得转火其他目标");
});

test("12技能独立断言", "[攻击技] 诸葛亮·火计（敌方全体按席位升序、智力×1.25、仅首目标消耗增伤、逐目标卖血）", () => {
  const map = makeCustomHeroMap({
    zgl: {
      name: "诸葛测",
      stats: { might: 40, intellect: 100, command: 100, troops: 1000 },
      skill: { ...HERO_MAP.zhugeliang.skill, chance: 1 }
    },
    zyBuff: { name: "赵云副", stats: { might: 40, intellect: 40, command: 50, troops: 1000 }, skill: { ...HERO_MAP.zhaoyun.skill, chance: 1 } },
    ally: { name: "友桩", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    e0Cnt: { name: "敌一刚烈", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: { ...HERO_MAP.xiahoudun.skill, chance: 1 } },
    e1: { name: "敌二", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE }
  });

  const res = runBattle({
    playerFormation: mkForm([{ mainId: "zgl", deputyIds: ["zyBuff"] }, { mainId: "ally", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "e0Cnt", deputyIds: [] }, { mainId: "e1", deputyIds: [] }]),
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });

  const aoeHits = res.events.filter((e) => e.type === "damage" && e.actorId === "player-starter-0");
  assertEqual(aoeHits.length, 2, "火计应命中敌方全体 2 人");
  assertEqual(aoeHits[0].targetId, "enemy-starter-0", "火计按席位升序先打 enemy-starter-0");
  assertEqual(aoeHits[1].targetId, "enemy-starter-1", "再打 enemy-starter-1");
  assertEqual(aoeHits[0].powerType, "intellect");
  assertEqual(aoeHits[0].rawDamage, 125);
  assertEqual(aoeHits[0].dealBonus, 24, "仅首目标消耗已有增伤");
  assertEqual(aoeHits[1].dealBonus, 0, "次目标不得重复消耗增伤");

  const idxHit0 = res.events.findIndex((e) => e.type === "damage" && e.actorId === "player-starter-0" && e.targetId === "enemy-starter-0");
  const idxCounter0 = res.events.findIndex((e) => e.type === "damage" && e.source === "counter" && e.actorId === "enemy-starter-0");
  const idxHit1 = res.events.findIndex((e) => e.type === "damage" && e.actorId === "player-starter-0" && e.targetId === "enemy-starter-1");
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

  const res = runBattle({
    playerFormation: mkForm([{ mainId: "dwFull", deputyIds: ["xhdDep"] }, { mainId: "ally", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "e0", deputyIds: [] }, { mainId: "e1", deputyIds: [] }]),
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });
  const selfCostIdx = res.events.findIndex((e) => e.type === "self_cost" && e.unitId === "player-starter-0");
  const selfAtkIdx = res.events.findIndex((e) => e.type === "attack_action" && e.actorId === "player-starter-0");
  const selfCost = res.events[selfCostIdx];
  assert(selfCostIdx >= 0 && selfAtkIdx > selfCostIdx && selfCost.amount === 40 && selfCost.hp === 960, "强袭自损应为最大兵力 4%");
  const selfCounterOnCost = res.events
    .slice(selfCostIdx, selfAtkIdx)
    .filter((e) => e.type === "skill_trigger" && e.actorId === "player-starter-0" && e.skillType === SKILL_TYPES.COUNTER);
  assertEqual(selfCounterOnCost.length, 0, "自损兵力绝不得触发卖血技");
  const dmg = res.events.find((e) => e.type === "damage" && e.actorId === "player-starter-0");
  assertEqual(dmg.rawDamage, 230);
  assertEqual(dmg.amount, 227);

  const res1 = runBattle({
    playerFormation: mkForm([{ mainId: "dwOneHp", deputyIds: [] }, { mainId: "ally", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "e0", deputyIds: [] }, { mainId: "e1", deputyIds: [] }]),
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });
  const dmg1 = res1.events.find((e) => e.type === "damage" && e.actorId === "player-starter-0");
  assertEqual(dmg1.source, "normal", "1 兵无法支付自损时强袭必须回退普攻");
  assertEqual(res1.events.filter((e) => e.type === "self_cost").length, 0);
});

test("12技能独立断言", "[控场技] 赵云·龙胆、周瑜·反间（击杀重选目标）、黄盖·苦肉（3连上限+1兵保护）、刘备·仁德（孤军兜底）", () => {
  // 1) 周瑜反间击杀残血对位目标后重选存活敌二进行普攻
  const fjMap = makeCustomHeroMap({
    zy: { name: "周瑜测", stats: { might: 40, intellect: 100, command: 100, troops: 1000 }, skill: { ...HERO_MAP.zhouyu.skill, chance: 1 } },
    ally: { name: "友桩", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    eLow: { name: "残血敌一", stats: { might: 50, intellect: 50, command: 10, troops: 50 }, skill: NOOP_PASSIVE },
    eLive: { name: "存活敌二", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const fjRes = runBattle({
    playerFormation: mkForm([{ mainId: "zy", deputyIds: [] }, { mainId: "ally", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "eLow", deputyIds: [] }, { mainId: "eLive", deputyIds: [] }]),
    seed: 1,
    heroMap: fjMap,
    maxRounds: 1
  });
  const fjCtrlIdx = fjRes.events.findIndex((e) => e.type === "damage" && e.source === "control" && e.actorId === "player-starter-0");
  const fjAtkIdx = fjRes.events.findIndex((e) => e.type === "attack_action" && e.actorId === "player-starter-0");
  assert(fjCtrlIdx >= 0 && fjAtkIdx >= 0 && fjCtrlIdx < fjAtkIdx, "[P2-02] 控场事件索引均 >=0 且先于攻击动作");
  assertEqual(fjRes.events[fjAtkIdx].targetId, "enemy-starter-1", "反间击杀原目标后，后续攻击必须重选存活目标 enemy-starter-1");
  assertEqual(
    fjRes.events.filter((e) => e.type === "status_apply" && e.targetId === "enemy-starter-0").length,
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
    ally: { name: "友桩", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    e0: { name: "靶甲", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    e1: { name: "靶乙", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const krRes = runBattle({
    playerFormation: mkForm([{ mainId: "hg", deputyIds: [] }, { mainId: "ally", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "e0", deputyIds: [] }, { mainId: "e1", deputyIds: [] }]),
    seed: 1,
    heroMap: krMap,
    maxRounds: 1
  });
  assertEqual(krRes.events.filter((e) => e.type === "skill_trigger" && e.skillId === "ku_rou").length, 3, "苦肉连续触发含首次最多 3 次");
  const krDmg = krRes.events.find((e) => e.type === "damage" && e.actorId === "player-starter-0");
  assertEqual(krDmg.dealBonus, 3 * 65, "3 次苦肉应累加 195 增伤并于普攻消费");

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
    playerFormation: mkForm([{ mainId: "hg2", deputyIds: [] }, { mainId: "ally", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "e0", deputyIds: [] }, { mainId: "e1", deputyIds: [] }]),
    seed: 1,
    heroMap: krMap2,
    maxRounds: 1
  });
  assertEqual(krRes2.events.filter((e) => e.type === "skill_trigger" && e.skillId === "ku_rou").length, 1, "扣至 1 兵后苦肉必须停止连触");
  assert(krRes2.events.find((e) => e.type === "self_cost")?.hp === 1, "自损后保底剩余 1 兵");

  // 3) 刘备仁德：孤军（队友已死）时仍回血且跳过增伤不报错
  const rdMap = makeCustomHeroMap({
    lb: { name: "刘备测", stats: { might: 70, intellect: 70, command: 100, troops: 1000 }, skill: { ...HERO_MAP.liubei.skill, chance: 1 } },
    allyDead: { name: "脆队友", stats: { might: 50, intellect: 50, command: 10, troops: 10 }, skill: NOOP_PASSIVE },
    eFast: { name: "高速杀手", stats: { might: 200, intellect: 50, command: 150, troops: 1000 }, skill: NOOP_PASSIVE },
    eSlow: { name: "靶一", stats: { might: 50, intellect: 50, command: 120, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const rdSolo = runBattle({
    playerFormation: mkForm([{ mainId: "lb", deputyIds: [] }, { mainId: "allyDead", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "eSlow", deputyIds: [] }, { mainId: "eFast", deputyIds: [] }]),
    seed: 1,
    heroMap: rdMap,
    maxRounds: 1
  });
  const lbHeal = rdSolo.events.find((e) => e.type === "heal" && e.targetId === "player-starter-0");
  assert(Boolean(lbHeal) && lbHeal.amount > 0 && lbHeal.hp <= 1000, "孤军时仁德仍应治疗自身且不溢出");
  assertEqual(
    rdSolo.events.filter((e) => e.type === "status_apply" && e.skillName === "仁德").length,
    0,
    "孤军无其他存活队友时仁德应跳过队友增伤"
  );
});

test("12技能独立断言", "[卖血技 & 被动技] 郭嘉·遗计（阵亡必发含刚烈反死）、夏侯惇·刚烈（不递归）、曹操·奸雄、孙权·制衡", () => {
  // 1) 孙权·制衡幂等与精确计算
  const sqUnit = {
    id: "player-starter-0",
    name: "孙权",
    side: "player",
    slotIndex: 0,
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
  assertEqual(applyPassiveSkill(sqUnit, createRng(1), pEvs, 0), true);
  assertEqual(applyPassiveSkill(sqUnit, createRng(1), pEvs, 0), false, "制衡二次调用不得叠加");
  assertEqual(sqUnit.command, Math.round(95 * 1.15));
  assertEqual(sqUnit.intellect, Math.round(86 * 1.15));

  // 2) 郭嘉遗计：0% 受伤概率，被刚烈反死时仍必发一次遗计给存活队友
  const yjMap = makeCustomHeroMap({
    gjFragile: {
      name: "残血郭嘉",
      stats: { might: 50, intellect: 100, command: 120, troops: 20 },
      skill: { ...HERO_MAP.guojia.skill, chance: 0 }
    },
    allySurvive: { name: "存活队友", stats: { might: 80, intellect: 80, command: 50, troops: 1000 }, skill: NOOP_PASSIVE },
    eGangLie: { name: "敌刚烈", stats: { might: 50, intellect: 50, command: 100, troops: 1000 }, skill: { ...HERO_MAP.xiahoudun.skill, chance: 1 } },
    eOther: { name: "敌二", stats: { might: 50, intellect: 50, command: 40, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const yjRes = runBattle({
    playerFormation: mkForm([{ mainId: "gjFragile", deputyIds: [] }, { mainId: "allySurvive", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "eGangLie", deputyIds: [] }, { mainId: "eOther", deputyIds: [] }]),
    seed: 1,
    heroMap: yjMap,
    maxRounds: 1
  });
  assertEqual(
    yjRes.events.filter((e) => e.type === "skill_trigger" && e.skillId === "yi_ji" && e.isDeathTrigger === true).length,
    1,
    "郭嘉被刚烈反死时必须独立触发 1 次阵亡遗计"
  );
  const allyShield = yjRes.events.find((e) => e.type === "status_apply" && e.targetId === "player-starter-1" && e.field === "nextTakenReduction");
  assert(Boolean(allyShield) && allyShield.amount === 65, "存活队友应获得智力 100×0.65 = 65 下次受击减免");
  assertEqual(
    yjRes.events.filter((e) => e.type === "status_apply" && e.skillName === "遗计").length,
    1,
    "场上仅剩 1 名存活队友时遗计只施加一次，禁止重复补发"
  );

  // 3) 曹操奸雄 + 刚烈不递归
  const jxMap = makeCustomHeroMap({
    attacker: { name: "攻手", stats: { might: 100, intellect: 50, command: 120, troops: 1000 }, skill: { ...HERO_MAP.xiahoudun.skill, chance: 1 } },
    ally: { name: "友桩", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    cc: { name: "曹操测", stats: { might: 75, intellect: 94, command: 100, troops: 1000 }, skill: { ...HERO_MAP.caocao.skill, chance: 1 } },
    e2: { name: "敌刚烈", stats: { might: 50, intellect: 50, command: 100, troops: 1000 }, skill: { ...HERO_MAP.xiahoudun.skill, chance: 1 } }
  });
  const jxRes = runBattle({
    playerFormation: mkForm([{ mainId: "attacker", deputyIds: [] }, { mainId: "ally", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "cc", deputyIds: [] }, { mainId: "e2", deputyIds: [] }]),
    seed: 1,
    heroMap: jxMap,
    maxRounds: 1
  });
  const penEv = jxRes.events.find((e) => e.type === "status_apply" && e.skillName === "奸雄" && e.field === "nextDealPenalty" && e.targetId === "player-starter-0");
  const bonEv = jxRes.events.find((e) => e.type === "status_apply" && e.skillName === "奸雄" && e.field === "nextDealBonus" && e.targetId === "enemy-starter-0");
  assert(Boolean(penEv) && penEv.amount === 45, "奸雄应降低来源 统率×45% 输出");
  assert(Boolean(bonEv) && bonEv.amount === 55, "奸雄应提升自身 统率×55% 输出");

  const recMap = makeCustomHeroMap({
    gA: { name: "反甲", stats: { might: 80, intellect: 50, command: 100, troops: 1000 }, skill: { ...HERO_MAP.xiahoudun.skill, chance: 1 } },
    gB: { name: "反乙", stats: { might: 80, intellect: 50, command: 100, troops: 1000 }, skill: { ...HERO_MAP.xiahoudun.skill, chance: 1 } },
    gC: { name: "桩1", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    gD: { name: "桩2", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const recRes = runBattle({
    playerFormation: mkForm([{ mainId: "gA", deputyIds: [] }, { mainId: "gC", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "gB", deputyIds: [] }, { mainId: "gD", deputyIds: [] }]),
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

test("回归与边界", "[P2-01] 优先攻击对位目标、对位阵亡后自动转火且绝不攻击已阵亡目标", () => {
  const map = makeCustomHeroMap({
    nuker: { name: "高攻将", stats: { might: 500, intellect: 50, command: 130, troops: 1000 }, skill: NOOP_PASSIVE },
    ally: { name: "友二", stats: { might: 50, intellect: 50, command: 50, troops: 1000 }, skill: NOOP_PASSIVE },
    e0Fragile: { name: "脆敌一", stats: { might: 10, intellect: 10, command: 10, troops: 300 }, skill: NOOP_PASSIVE },
    e1Tank: { name: "厚敌二", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE }
  });

  const res = runBattle({
    playerFormation: mkForm([{ mainId: "nuker", deputyIds: [] }, { mainId: "ally", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "e0Fragile", deputyIds: [] }, { mainId: "e1Tank", deputyIds: [] }]),
    seed: 1,
    heroMap: map
  });

  const nukerAttacks = res.events.filter((e) => e.type === "attack_action" && e.actorId === "player-starter-0");
  assert(nukerAttacks.length >= 2, "高攻将应至少出手 2 次");
  assertEqual(nukerAttacks[0].targetId, "enemy-starter-0", "首次攻击必须优先对位 enemy-starter-0");
  assertEqual(nukerAttacks[1].targetId, "enemy-starter-1", "enemy-starter-0 阵亡后必须自动转火 enemy-starter-1");

  const e0DeathIdx = res.events.findIndex((e) => e.type === "unit_defeated" && e.unitId === "enemy-starter-0");
  assert(e0DeathIdx >= 0, "enemy-starter-0 应有阵亡事件");
  const attacksAfterDeath = res.events
    .slice(e0DeathIdx + 1)
    .filter((e) => (e.type === "attack_action" || e.type === "damage") && e.targetId === "enemy-starter-0");
  assertEqual(attacksAfterDeath.length, 0, "阵亡后绝不得再攻击已阵亡目标");
});

test("回归与边界", "状态上限 300 封顶与 50 回合平局上限", () => {
  // 1) 状态上限 300
  const capMap = makeCustomHeroMap({
    superKr: {
      name: "超苦肉",
      stats: { might: 300, intellect: 50, command: 100, troops: 1000 },
      skill: { ...HERO_MAP.huanggai.skill, chance: 1, chainChance: 1, maxTriggers: 3 }
    },
    ally: { name: "友桩", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    e0: { name: "靶甲", stats: { might: 10, intellect: 10, command: 10, troops: 2000 }, skill: NOOP_PASSIVE },
    e1: { name: "靶乙", stats: { might: 10, intellect: 10, command: 10, troops: 2000 }, skill: NOOP_PASSIVE }
  });
  const capRes = runBattle({
    playerFormation: mkForm([{ mainId: "superKr", deputyIds: [] }, { mainId: "ally", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "e0", deputyIds: [] }, { mainId: "e1", deputyIds: [] }]),
    seed: 1,
    heroMap: capMap,
    maxRounds: 1
  });
  const capDmg = capRes.events.find((e) => e.type === "damage" && e.actorId === "player-starter-0");
  assertEqual(capDmg.dealBonus, STATUS_CAP, "一次性增伤状态必须受 300 上限封顶");

  // 2) 50 回合平局上限
  const tankMap = makeCustomHeroMap({
    t1: { name: "盾1", stats: { might: 10, intellect: 10, command: 999, troops: 1000 }, skill: NOOP_PASSIVE },
    t2: { name: "盾2", stats: { might: 10, intellect: 10, command: 999, troops: 1000 }, skill: NOOP_PASSIVE },
    t3: { name: "盾3", stats: { might: 10, intellect: 10, command: 999, troops: 1000 }, skill: NOOP_PASSIVE },
    t4: { name: "盾4", stats: { might: 10, intellect: 10, command: 999, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const drawRes = runBattle({
    playerFormation: mkForm([{ mainId: "t1", deputyIds: [] }, { mainId: "t2", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "t3", deputyIds: [] }, { mainId: "t4", deputyIds: [] }]),
    seed: 1,
    heroMap: tankMap
  });
  assertEqual(drawRes.winner, "draw");
  assertEqual(drawRes.rounds, 50);
  assertEqual(drawRes.finalUnits[0].hp, 950, "[P2-02] 极高统率下 50 回合保底 1 伤精确扣 50 兵");
});

test("MVP-1.3-R1 补强", "[P1-01] 真实武将组合精确舍入（赵云+孙权制衡=104，黄盖+典韦强袭=196）", () => {
  const exactMap = makeCustomHeroMap({
    sunquan100: { ...HERO_MAP.sunquan, id: "sunquan100", skill: { ...HERO_MAP.sunquan.skill, chance: 1 } },
    dianwei100: { ...HERO_MAP.dianwei, id: "dianwei100", skill: { ...HERO_MAP.dianwei.skill, chance: 1 } },
    e0: { name: "木桩甲", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    e1: { name: "木桩乙", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE }
  });

  const res = runBattle({
    playerFormation: mkForm([
      { mainId: "zhaoyun", deputyIds: ["sunquan100"] },
      { mainId: "huanggai", deputyIds: ["dianwei100"] }
    ]),
    enemyFormation: mkForm([
      { mainId: "e0", deputyIds: [] },
      { mainId: "e1", deputyIds: [] }
    ]),
    seed: 1,
    heroMap: exactMap,
    maxRounds: 1
  });

  const zyInit = res.initialUnits.find((u) => u.id === "player-starter-0");
  assertEqual(zyInit.command, 104, "赵云(统90)+孙权制衡(+15%)精确统率必须为 104");

  const hgDmg = res.events.find((e) => e.type === "damage" && e.actorId === "player-starter-1" && e.skillName === "强袭");
  assert(Boolean(hgDmg), "黄盖携典韦应发动强袭");
  assertEqual(hgDmg.rawDamage, 196, "黄盖(武85)+典韦强袭(2.30x)原始伤害必须为 196");
});

test("MVP-1.3-R1 补强", "[P2-02] RNG 0%/100%边界、制衡抢先手与非法回合参数拒绝", () => {
  const rng = createRng(42);
  for (let i = 0; i < 100; i += 1) {
    assertEqual(rng.roll(0), false, "0% 绝不触发");
    assertEqual(rng.roll(1), true, "100% 必触发");
  }

  // 制衡提升统率后抢占先手（90→104 超越 98）
  const fastMap = makeCustomHeroMap({
    sq100: { ...HERO_MAP.sunquan, id: "sq100", skill: { ...HERO_MAP.sunquan.skill, chance: 1 } },
    slowUnit: { name: "统90", stats: { might: 50, intellect: 50, command: 90, troops: 1000 }, skill: { ...HERO_MAP.guanyu.skill, chance: 0 } },
    fastUnit: { name: "统98", stats: { might: 50, intellect: 50, command: 98, troops: 1000 }, skill: NOOP_PASSIVE },
    d1: { name: "配1", stats: { might: 50, intellect: 50, command: 50, troops: 1000 }, skill: NOOP_PASSIVE },
    d2: { name: "配2", stats: { might: 50, intellect: 50, command: 50, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const fastRes = runBattle({
    playerFormation: mkForm([{ mainId: "slowUnit", deputyIds: ["sq100"] }, { mainId: "d1", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "fastUnit", deputyIds: [] }, { mainId: "d2", deputyIds: [] }]),
    seed: 1,
    heroMap: fastMap,
    maxRounds: 1
  });
  assertEqual(fastRes.events.find((e) => e.type === "attack_action")?.actorId, "player-starter-0", "制衡提升统率至 104 应先于 98 行动");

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

test("玩家等级", "第4至第6主将按队列依次替补同一席", () => {
  const ids = ["first", "fourth", "fifth", "sixth"];
  const map = makeCustomHeroMap(Object.fromEntries([...ids,"enemy"].map(id => [id, {
    name:id, skill:NOOP_PASSIVE, stats:{might:id === "enemy" ? 800 : 1, intellect:1, command:10, troops:100}
  }])));
  const squad = mainId => ({mainId, deputyIds:[]});
  const result = runBattle({
    playerFormation: mkForm([squad("first")], ids.slice(1).map(squad)),
    enemyFormation: mkForm([squad("enemy")]), heroMap:map, seed:1
  });
  const swaps = result.events.filter(e => e.type === "reserve_enter");
  assertEqual(swaps.length, 3);
  swaps.forEach((e,i) => {
    assertEqual(e.unit.id, "player-reserve-" + i);
    assertEqual(e.slotIndex, 0);
  });
});

test("MVP-1.3-R1 补强", "[P2-03] 龙胆减免消耗、反间降伤、仁德队友增伤、遗计孤军阵亡、刚烈反杀中断与封顶 applied", () => {
  const comboMap = makeCustomHeroMap({
    zy: { name: "龙胆主", stats: { might: 100, intellect: 50, command: 120, troops: 1000 }, skill: { ...HERO_MAP.zhaoyun.skill, chance: 1 } },
    lb: { name: "仁德主", stats: { might: 50, intellect: 50, command: 110, troops: 1000 }, skill: { ...HERO_MAP.liubei.skill, chance: 1 } },
    fj: { name: "反间敌", stats: { might: 50, intellect: 100, command: 100, troops: 1000 }, skill: { ...HERO_MAP.zhouyu.skill, chance: 1 } },
    e2: { name: "木桩敌", stats: { might: 100, intellect: 50, command: 90, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const cRes = runBattle({
    playerFormation: mkForm([{ mainId: "zy", deputyIds: [] }, { mainId: "lb", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "fj", deputyIds: [] }, { mainId: "e2", deputyIds: [] }]),
    seed: 1,
    heroMap: comboMap,
    maxRounds: 2
  });
  const shieldConsume = cRes.events.find(
    (e) => e.type === "status_consume" && e.unitId === "player-starter-0" && e.consumed.nextTakenReduction === 45
  );
  assert(Boolean(shieldConsume), "龙胆受击减免 45 应在受击时实际消耗并清零");
  assertEqual(shieldConsume.statuses.nextTakenReduction, 0);

  const fjPenalty = cRes.events.find(
    (e) => e.type === "status_apply" && e.skillName === "反间" && e.targetId === "player-starter-0" && e.field === "nextDealPenalty"
  );
  assert(Boolean(fjPenalty) && fjPenalty.applied === 45, "反间应对存活目标施加 45 降伤");

  const rdBuff = cRes.events.find(
    (e) => e.type === "status_apply" && e.skillName === "仁德" && e.targetId === "player-starter-0" && e.field === "nextDealBonus"
  );
  assert(Boolean(rdBuff) && rdBuff.applied === 61, "仁德应对存活队友施加 统率110×0.55=61 增伤");

  const r2ZyDmg = cRes.events.find((e) => e.round === 2 && e.type === "damage" && e.actorId === "player-starter-0");
  assert(Boolean(r2ZyDmg) && r2ZyDmg.dealPenalty === 45 && r2ZyDmg.dealBonus >= 61, "增/降伤状态应跨回合保留并于 R2 消费");

  // 遗计孤军阵亡必发
  const soloMap = makeCustomHeroMap({
    killer: { name: "一击杀", stats: { might: 500, intellect: 50, command: 150, troops: 1000 }, skill: NOOP_PASSIVE },
    ally: { name: "友二高统", stats: { might: 50, intellect: 50, command: 200, troops: 1000 }, skill: NOOP_PASSIVE },
    gjSolo: { name: "孤军郭嘉", stats: { might: 30, intellect: 100, command: 100, troops: 100 }, skill: { ...HERO_MAP.guojia.skill, chance: 0 } },
    gjDeadFirst: { name: "先死队友", stats: { might: 30, intellect: 50, command: 220, troops: 10 }, skill: NOOP_PASSIVE },
    xhdKill: { name: "反杀副", stats: { might: 50, intellect: 50, command: 50, troops: 1000 }, skill: { ...HERO_MAP.xiahoudun.skill, chance: 1 } }
  });
  const soloRes = runBattle({
    playerFormation: mkForm([{ mainId: "killer", deputyIds: [] }, { mainId: "ally", deputyIds: ["xhdKill"] }]),
    enemyFormation: mkForm([{ mainId: "gjSolo", deputyIds: [] }, { mainId: "gjDeadFirst", deputyIds: [] }]),
    seed: 1,
    heroMap: soloMap,
    maxRounds: 1
  });
  const soloYj = soloRes.events.find((e) => e.type === "skill_trigger" && e.skillId === "yi_ji" && e.isDeathTrigger === true);
  assert(Boolean(soloYj) && soloYj.noValidTarget === true, "遗计孤军阵亡时仍必发且标记 noValidTarget=true");
  const deadGj = soloRes.finalUnits.find((u) => u.id === "enemy-starter-0");
  assertEqual(deadGj.nextDealBonus + deadGj.nextDealPenalty + deadGj.nextTakenReduction, 0, "阵亡后所有一次性状态必须清零");

  // 刚烈反杀中断咆哮与火计
  const stopMap = makeCustomHeroMap({
    zfGlass: { name: "残血张飞", stats: { might: 100, intellect: 40, command: 120, troops: 50 }, skill: { ...HERO_MAP.zhangfei.skill, chance: 1 } },
    zglGlass: { name: "残血诸葛", stats: { might: 40, intellect: 100, command: 115, troops: 50 }, skill: { ...HERO_MAP.zhugeliang.skill, chance: 1 } },
    eGangLie: { name: "高统刚烈", stats: { might: 50, intellect: 50, command: 100, troops: 1000 }, skill: { ...HERO_MAP.xiahoudun.skill, chance: 1 } },
    eAlive: { name: "未受击敌二", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const stopRes = runBattle({
    playerFormation: mkForm([{ mainId: "zfGlass", deputyIds: [] }, { mainId: "zglGlass", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "eGangLie", deputyIds: [] }, { mainId: "eAlive", deputyIds: [] }]),
    seed: 1,
    heroMap: stopMap,
    maxRounds: 1
  });
  assertEqual(stopRes.events.filter((e) => e.type === "damage" && e.actorId === "player-starter-0").length, 1, "张飞第 1 段被刚烈反杀后必须中止第 2/3 段");
  assertEqual(stopRes.events.filter((e) => e.type === "damage" && e.actorId === "player-starter-1").length, 1, "诸葛亮火计命中敌一被刚烈反杀后必须中止对敌二结算");

  // 封顶 applied < amount 与 capped=true
  const capEvMap = makeCustomHeroMap({
    krBig: { name: "封顶苦肉", stats: { might: 250, intellect: 50, command: 100, troops: 1000 }, skill: { ...HERO_MAP.huanggai.skill, chance: 1, chainChance: 1, maxTriggers: 3 } },
    ally: { name: "友二", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    e0: { name: "木桩1", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    e1: { name: "木桩2", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const capEvRes = runBattle({
    playerFormation: mkForm([{ mainId: "krBig", deputyIds: [] }, { mainId: "ally", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "e0", deputyIds: [] }, { mainId: "e1", deputyIds: [] }]),
    seed: 1,
    heroMap: capEvMap,
    maxRounds: 1
  });
  const statusEvs = capEvRes.events.filter((e) => e.type === "status_apply" && e.targetId === "player-starter-0");
  assertEqual(statusEvs.length, 3);
  assertEqual(statusEvs[0].applied, 163);
  assertEqual(statusEvs[1].applied, 137);
  assertEqual(statusEvs[1].capped, true);
  assertEqual(statusEvs[2].applied, 0);
  assertEqual(statusEvs[2].capped, true);
});

test("MVP-1.3-R2 补强", "[P2-03 闭环] 受击减免跨回合保留并在次回合抵扣清零；阵亡前明确持有非零增伤于阵亡后清零", () => {
  const shieldCarryMap = makeCustomHeroMap({
    zySlow: { name: "后手龙胆", stats: { might: 100, intellect: 50, command: 50, troops: 1000 }, skill: { ...HERO_MAP.zhaoyun.skill, chance: 1 } },
    ally: { name: "友桩", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    eFast: { name: "先手普攻", stats: { might: 100, intellect: 50, command: 120, troops: 1000 }, skill: NOOP_PASSIVE },
    e2: { name: "敌桩", stats: { might: 10, intellect: 10, command: 20, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const scRes = runBattle({
    playerFormation: mkForm([{ mainId: "zySlow", deputyIds: [] }, { mainId: "ally", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "eFast", deputyIds: [] }, { mainId: "e2", deputyIds: [] }]),
    seed: 1,
    heroMap: shieldCarryMap,
    maxRounds: 2
  });
  const r1ShieldGain = scRes.events.find(
    (e) => e.round === 1 && e.type === "status_apply" && e.targetId === "player-starter-0" && e.field === "nextTakenReduction"
  );
  const r1ShieldConsumes = scRes.events.filter(
    (e) => e.round === 1 && e.type === "status_consume" && e.unitId === "player-starter-0" && e.consumed.nextTakenReduction > 0
  );
  assert(Boolean(r1ShieldGain) && r1ShieldGain.applied === 45);
  assertEqual(r1ShieldConsumes.length, 0);

  const r2HitOnZy = scRes.events.find((e) => e.round === 2 && e.type === "damage" && e.targetId === "player-starter-0");
  const r2ShieldConsume = scRes.events.find(
    (e) => e.round === 2 && e.type === "status_consume" && e.unitId === "player-starter-0" && e.consumed.nextTakenReduction === 45
  );
  assert(Boolean(r2HitOnZy) && r2HitOnZy.takenReduction === 45 && r2HitOnZy.amount === 40);
  assert(Boolean(r2ShieldConsume) && r2ShieldConsume.statuses.nextTakenReduction === 0);

  const deathClearMap = makeCustomHeroMap({
    killer: { name: "中速斩杀", stats: { might: 500, intellect: 50, command: 120, troops: 1000 }, skill: NOOP_PASSIVE },
    ally: { name: "友桩", stats: { might: 10, intellect: 10, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    buffedVictim: { name: "带增伤靶", stats: { might: 50, intellect: 50, command: 80, troops: 100 }, skill: NOOP_PASSIVE },
    lbFaster: { name: "高速仁德", stats: { might: 50, intellect: 50, command: 140, troops: 1000 }, skill: { ...HERO_MAP.liubei.skill, chance: 1 } }
  });
  const dcRes = runBattle({
    playerFormation: mkForm([{ mainId: "killer", deputyIds: [] }, { mainId: "ally", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "buffedVictim", deputyIds: [] }, { mainId: "lbFaster", deputyIds: [] }]),
    seed: 1,
    heroMap: deathClearMap,
    maxRounds: 1
  });
  const victimGain = dcRes.events.find((e) => e.type === "status_apply" && e.targetId === "enemy-starter-0" && e.field === "nextDealBonus");
  assert(Boolean(victimGain) && victimGain.value === 77);
  assertEqual(dcRes.events.filter((e) => e.type === "status_consume" && e.unitId === "enemy-starter-0").length, 0);
  const victimFinal = dcRes.finalUnits.find((u) => u.id === "enemy-starter-0");
  assertEqual(victimFinal.alive, false);
  assertEqual(victimFinal.nextDealBonus, 0);
  assertEqual(victimFinal.nextDealPenalty, 0);
  assertEqual(victimFinal.nextTakenReduction, 0);
});

// ===== 二、MVP-1.4 3v3 战场与后备替补专项断言（覆盖 Codex 14 项全清单） =====

test("MVP-1.4 3v3 专项", "[专项#01] 1v1、2v2、3v3 及非对称（1v3 / 2v3）人数均可合法开战并完整结束", () => {
  const cases = [
    {
      name: "1v1",
      p: mkForm([{ mainId: "guanyu", deputyIds: [] }]),
      e: mkForm([{ mainId: "zhangfei", deputyIds: [] }])
    },
    {
      name: "2v2",
      p: mkForm([{ mainId: "guanyu", deputyIds: [] }, { mainId: "zhaoyun", deputyIds: [] }]),
      e: mkForm([{ mainId: "zhangfei", deputyIds: [] }, { mainId: "zhouyu", deputyIds: [] }])
    },
    {
      name: "3v3",
      p: mkForm([{ mainId: "guanyu", deputyIds: [] }, { mainId: "zhugeliang", deputyIds: [] }, { mainId: "guojia", deputyIds: [] }]),
      e: mkForm([{ mainId: "zhangfei", deputyIds: [] }, { mainId: "zhouyu", deputyIds: [] }, { mainId: "caocao", deputyIds: [] }])
    },
    {
      name: "1v3 非对称",
      p: mkForm([createEmptySquad(), { mainId: "guanyu", deputyIds: ["zhaoyun"] }, createEmptySquad()]),
      e: mkForm([{ mainId: "zhangfei", deputyIds: [] }, { mainId: "zhouyu", deputyIds: [] }, { mainId: "liubei", deputyIds: [] }])
    },
    {
      name: "2v3 非对称",
      p: mkForm([{ mainId: "guanyu", deputyIds: [] }, createEmptySquad(), { mainId: "zhugeliang", deputyIds: [] }]),
      e: mkForm([{ mainId: "zhangfei", deputyIds: [] }, { mainId: "zhouyu", deputyIds: [] }, { mainId: "caocao", deputyIds: [] }])
    }
  ];

  for (const c of cases) {
    const res = runBattle({ playerFormation: c.p, enemyFormation: c.e, seed: 2026, heroMap: HERO_MAP });
    assert(["player", "enemy", "draw"].includes(res.winner), `${c.name} 必须得出合法胜负结果`);
    assert(res.rounds >= 1 && res.rounds <= 50, `${c.name} 回合数应在 1..50`);
    assertEqual(res.events[0].type, "battle_start");
    assertEqual(res.events[res.events.length - 1].type, "battle_end");
  }
});

test("MVP-1.4 3v3 专项", "[专项#03] 空席保留原始 slotIndex、对位优先攻击与升序兜底", () => {
  const map = makeCustomHeroMap({
    pSeat2: { name: "我3席", stats: { might: 80, intellect: 50, command: 150, troops: 1000 }, skill: NOOP_PASSIVE },
    pSeat0: { name: "我1席", stats: { might: 80, intellect: 50, command: 140, troops: 1000 }, skill: NOOP_PASSIVE },
    eSeat1: { name: "敌2席", stats: { might: 50, intellect: 50, command: 50, troops: 1000 }, skill: NOOP_PASSIVE },
    eSeat2: { name: "敌3席", stats: { might: 50, intellect: 50, command: 40, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  // 我方占据第 1 席(index=0) 与 第 3 席(index=2)，第 2 席空；敌方占据第 2 席(index=1) 与 第 3 席(index=2)，第 1 席空
  const res = runBattle({
    playerFormation: mkForm([{ mainId: "pSeat0", deputyIds: [] }, createEmptySquad(), { mainId: "pSeat2", deputyIds: [] }]),
    enemyFormation: mkForm([createEmptySquad(), { mainId: "eSeat1", deputyIds: [] }, { mainId: "eSeat2", deputyIds: [] }]),
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });

  // 验证原始 slotIndex 未被压缩重排
  const p2Unit = res.initialUnits.find((u) => u.id === "player-starter-2");
  const e1Unit = res.initialUnits.find((u) => u.id === "enemy-starter-1");
  assertEqual(p2Unit.slotIndex, 2, "我方第 3 席必须保留 slotIndex=2");
  assertEqual(e1Unit.slotIndex, 1, "敌方第 2 席必须保留 slotIndex=1");

  const atks = res.events.filter((e) => e.type === "attack_action");
  // 我3席(index=2)优先打对位敌3席(index=2)
  assertEqual(atks[0].actorId, "player-starter-2");
  assertEqual(atks[0].targetId, "enemy-starter-2", "同 slotIndex=2 存活时必须优先对位");
  // 我1席(index=0)对位敌1席为空，按升序兜底打敌2席(index=1)
  assertEqual(atks[1].actorId, "player-starter-0");
  assertEqual(atks[1].targetId, "enemy-starter-1", "对位为空时必须按 slotIndex 升序兜底选择首个存活敌将");
});

test("MVP-1.4 3v3 专项", "[专项#04] 六席同统率固定顺序：我1→敌1→我2→敌2→我3→敌3", () => {
  const map = makeCustomHeroMap({
    p0: { name: "我1", stats: { might: 50, intellect: 50, command: 80, troops: 1000 }, skill: NOOP_PASSIVE },
    p1: { name: "我2", stats: { might: 50, intellect: 50, command: 80, troops: 1000 }, skill: NOOP_PASSIVE },
    p2: { name: "我3", stats: { might: 50, intellect: 50, command: 80, troops: 1000 }, skill: NOOP_PASSIVE },
    e0: { name: "敌1", stats: { might: 50, intellect: 50, command: 80, troops: 1000 }, skill: NOOP_PASSIVE },
    e1: { name: "敌2", stats: { might: 50, intellect: 50, command: 80, troops: 1000 }, skill: NOOP_PASSIVE },
    e2: { name: "敌3", stats: { might: 50, intellect: 50, command: 80, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const res = runBattle({
    playerFormation: mkForm([{ mainId: "p0", deputyIds: [] }, { mainId: "p1", deputyIds: [] }, { mainId: "p2", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "e0", deputyIds: [] }, { mainId: "e1", deputyIds: [] }, { mainId: "e2", deputyIds: [] }]),
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });
  assertDeepEqual(
    res.events.filter((e) => e.type === "attack_action").map((e) => e.actorId),
    [
      "player-starter-0",
      "enemy-starter-0",
      "player-starter-1",
      "enemy-starter-1",
      "player-starter-2",
      "enemy-starter-2"
    ],
    "六席同统率必须严格按 我1→敌1→我2→敌2→我3→敌3 顺序行动"
  );
});

test("MVP-1.4 3v3 专项", "[专项#05] 两名后备 FIFO 连续补位、独立 unitId、满兵且零状态继承", () => {
  const map = makeCustomHeroMap({
    nuker: { name: "秒杀手", stats: { might: 500, intellect: 50, command: 150, troops: 1000 }, skill: NOOP_PASSIVE },
    eMain: { name: "脆首发", stats: { might: 50, intellect: 50, command: 80, troops: 100 }, skill: NOOP_PASSIVE },
    eRes1: { name: "后备一", stats: { might: 50, intellect: 50, command: 70, troops: 100 }, skill: NOOP_PASSIVE },
    eRes2: { name: "后备二", stats: { might: 50, intellect: 50, command: 60, troops: 1000 }, skill: NOOP_PASSIVE },
    eAllyLb: { name: "高速挂增伤", stats: { might: 10, intellect: 10, command: 200, troops: 1000 }, skill: { ...HERO_MAP.liubei.skill, chance: 1 } }
  });
  // R1：eAllyLb 先给 eMain 挂增伤，随后 nuker 秒杀 eMain → eRes1(enemy-reserve-0) 补入 slot 0（不继承增伤）；
  // R2：nuker 再秒杀 eRes1 → eRes2(enemy-reserve-1) 补入 slot 0。
  const res = runBattle({
    playerFormation: mkForm([{ mainId: "nuker", deputyIds: [] }]),
    enemyFormation: mkForm(
      [{ mainId: "eMain", deputyIds: [] }, { mainId: "eAllyLb", deputyIds: [] }],
      [{ mainId: "eRes1", deputyIds: [] }, { mainId: "eRes2", deputyIds: [] }]
    ),
    seed: 1,
    heroMap: map,
    maxRounds: 2
  });

  // [P2-04 ①] 显式证明原阵亡者死亡前确实持有非零增伤且未被消费，替补三项状态均为 0，且 allFinalUnits 保留原阵亡者独立档案
  const eMainGain = res.events.find(
    (e) => e.type === "status_apply" && e.targetId === "enemy-starter-0" && e.field === "nextDealBonus"
  );
  const eMainConsumes = res.events.filter(
    (e) => e.type === "status_consume" && e.unitId === "enemy-starter-0"
  );
  assert(Boolean(eMainGain) && eMainGain.applied > 0 && eMainGain.value > 0, "原阵亡者死亡前必须明确持有非零增伤状态");
  assertEqual(eMainConsumes.length, 0, "原阵亡者死亡前未曾消费该增伤");

  const enters = res.events.filter((e) => e.type === "reserve_enter");
  assertEqual(enters.length, 2, "两轮击杀应触发 2 次后备 FIFO 补位");
  assertEqual(enters[0].unit.id, "enemy-reserve-0", "先出队的必须是后备 1（enemy-reserve-0）");
  assertEqual(enters[0].slotIndex, 0, "必须补入阵亡者原 slotIndex=0");
  assertEqual(enters[0].defeatedUnitId, "enemy-starter-0");
  assertEqual(enters[0].unit.hp, 100);
  assertEqual(enters[0].unit.nextDealBonus, 0, "替补绝不得继承阵亡者的增伤状态");
  assertEqual(enters[0].unit.nextDealPenalty, 0, "替补降伤状态必须为 0");
  assertEqual(enters[0].unit.nextTakenReduction, 0, "替补受击减免状态必须为 0");
  assertEqual(enters[0].remainingReserves.length, 1);
  assertEqual(enters[0].remainingReserves[0].id, "enemy-reserve-1");

  const deadStarterArchive = res.allFinalUnits.find((u) => u.id === "enemy-starter-0");
  assert(Boolean(deadStarterArchive) && deadStarterArchive.alive === false, "allFinalUnits 必须保留原阵亡者独立档案");
  assertEqual(
    deadStarterArchive.nextDealBonus + deadStarterArchive.nextDealPenalty + deadStarterArchive.nextTakenReduction,
    0,
    "原阵亡者阵亡后一次性状态必须已清零"
  );

  assertEqual(enters[1].unit.id, "enemy-reserve-1", "次出队的必须是后备 2（enemy-reserve-1）");
  assertEqual(enters[1].slotIndex, 0);
  assertEqual(enters[1].defeatedUnitId, "enemy-reserve-0");
  assertEqual(enters[1].unit.hp, 1000);
  assertEqual(enters[1].remainingReserves.length, 0);
});

test("MVP-1.4 3v3 专项", "[专项#06] 郭嘉·遗计阵亡必发保护场上 2 名存活队友，严格排除本次即将入场的替补", () => {
  const map = makeCustomHeroMap({
    killer: { name: "斩杀敌", stats: { might: 500, intellect: 50, command: 200, troops: 1000 }, skill: NOOP_PASSIVE },
    gj: { name: "阵亡郭嘉", stats: { might: 30, intellect: 100, command: 80, troops: 100 }, skill: { ...HERO_MAP.guojia.skill, chance: 0 } },
    ally1: { name: "存活友1", stats: { might: 50, intellect: 50, command: 50, troops: 1000 }, skill: NOOP_PASSIVE },
    ally2: { name: "存活友2", stats: { might: 50, intellect: 50, command: 40, troops: 1000 }, skill: NOOP_PASSIVE },
    resUnit: { name: "后备替补", stats: { might: 50, intellect: 50, command: 90, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const res = runBattle({
    playerFormation: mkForm(
      [{ mainId: "gj", deputyIds: [] }, { mainId: "ally1", deputyIds: [] }, { mainId: "ally2", deputyIds: [] }],
      [{ mainId: "resUnit", deputyIds: [] }]
    ),
    enemyFormation: mkForm([{ mainId: "killer", deputyIds: [] }]),
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });

  const deathIdx = res.events.findIndex((e) => e.type === "unit_defeated" && e.unitId === "player-starter-0");
  const yjIdx = res.events.findIndex((e) => e.type === "skill_trigger" && e.skillId === "yi_ji" && e.isDeathTrigger === true);
  const enterIdx = res.events.findIndex((e) => e.type === "reserve_enter" && e.unit.id === "player-reserve-0");
  assert(deathIdx >= 0 && yjIdx > deathIdx && enterIdx > yjIdx, "精确管线顺序：unit_defeated → 遗计阵亡必发 → reserve_enter");

  const shields = res.events.filter((e) => e.type === "status_apply" && e.skillName === "遗计");
  assertEqual(shields.length, 2, "3v3 场上另有 2 名存活队友时，遗计应恰好保护 2 人");
  // [P2-04 ②] 显式断言两条遗计 status_apply 均发生于 reserve_enter 之前
  const shieldIndices = res.events
    .map((e, idx) => (e.type === "status_apply" && e.skillName === "遗计" ? idx : -1))
    .filter((idx) => idx >= 0);
  assertEqual(shieldIndices.length, 2);
  assert(
    shieldIndices.every((idx) => idx > yjIdx && idx < enterIdx),
    "两条遗计 status_apply 均必须发生于 skill_trigger 之后、reserve_enter 之前"
  );
  assertDeepEqual(
    shields.map((s) => s.targetId).sort(),
    ["player-starter-1", "player-starter-2"],
    "遗计只能保护补位前场上 2 名队友，绝不得保护新入场替补 player-reserve-0"
  );
  const enteredReserve = res.finalUnits.find((u) => u.id === "player-reserve-0");
  assertEqual(enteredReserve.nextTakenReduction, 0, "新入场替补不得获得遗计护盾");
});

test("MVP-1.4 3v3 专项", "[专项#07] 后备携带孙权·制衡：待命期间不判定，入场当回合仅判定一次且使用实际回合号", () => {
  const map = makeCustomHeroMap({
    killer: { name: "R2击杀手", stats: { might: 250, intellect: 50, command: 150, troops: 1000 }, skill: NOOP_PASSIVE },
    pMain: { name: "两回合死首发", stats: { might: 10, intellect: 10, command: 50, troops: 400 }, skill: NOOP_PASSIVE },
    pRes: { name: "制衡后备", stats: { might: 80, intellect: 80, command: 90, troops: 1000 }, skill: { ...HERO_MAP.zhaoyun.skill, chance: 0 } },
    sq100: { ...HERO_MAP.sunquan, id: "sq100", skill: { ...HERO_MAP.sunquan.skill, chance: 1 } }
  });
  // R1 killer 打 pMain 235 剩 165；R2 killer 击杀 pMain → pRes(携孙权) 在第 2 回合补位入场并触发制衡！
  const res = runBattle({
    playerFormation: mkForm([{ mainId: "pMain", deputyIds: [] }], [{ mainId: "pRes", deputyIds: ["sq100"] }]),
    enemyFormation: mkForm([{ mainId: "killer", deputyIds: [] }]),
    seed: 1,
    heroMap: map,
    maxRounds: 3
  });

  const passiveEvs = res.events.filter((e) => e.type === "passive_apply" && e.unitId === "player-reserve-0");
  assertEqual(passiveEvs.length, 1, "后备制衡入场必须且仅触发 1 次");
  assertEqual(passiveEvs[0].round, 2, "待命期间（R0/R1）不得判定，入场被动事件须使用实际入场回合号 R2");
  assertEqual(passiveEvs[0].command, 104, "统率 90×1.15 精确舍入为 104");
  assertEqual(passiveEvs[0].intellect, 92, "智力 80×1.15 精确舍入为 92");

  const enterIdx = res.events.findIndex((e) => e.type === "reserve_enter" && e.unit.id === "player-reserve-0");
  const passiveIdx = res.events.findIndex((e) => e.type === "passive_apply" && e.unitId === "player-reserve-0");
  assert(enterIdx >= 0 && passiveIdx === enterIdx + 1, "入场被动必须紧跟在 reserve_enter 之后判定");

  // [P2-04 ③] 制衡首次判定失败后的幂等性：重复调用不得再次判定且不得消耗任何 RNG
  let rollCalls = 0;
  const trackedRng = {
    roll(chance) {
      rollCalls += 1;
      return chance >= 1;
    }
  };
  const failUnit = {
    id: "player-reserve-0",
    name: "制衡失败测",
    side: "player",
    slotIndex: 0,
    baseStats: { might: 80, intellect: 80, command: 90, troops: 1000 },
    might: 80,
    intellect: 80,
    command: 90,
    hp: 1000,
    maxHp: 1000,
    passiveEvaluated: false,
    passiveApplied: false,
    skills: { [SKILL_TYPES.PASSIVE]: { hero: HERO_MAP.sunquan, skill: { ...HERO_MAP.sunquan.skill, chance: 0 } } }
  };
  const failEvs = [];
  assertEqual(applyPassiveSkill(failUnit, trackedRng, failEvs, 2), false, "0% 首次判定应失败");
  assertEqual(rollCalls, 1, "首次判定恰好消耗 1 次 roll");
  assertEqual(failUnit.passiveEvaluated, true, "判定失败后仍须标记 passiveEvaluated=true");
  assertEqual(failUnit.passiveApplied, false);
  // 即使将概率改为 100% 再次调用，也不得重新判定或消耗 RNG
  failUnit.skills[SKILL_TYPES.PASSIVE].skill.chance = 1;
  assertEqual(applyPassiveSkill(failUnit, trackedRng, failEvs, 3), false, "首次判定失败后重复调用不得重新触发");
  assertEqual(rollCalls, 1, "重复调用必须零 RNG 消耗");
  assertEqual(failEvs.length, 0, "未触发不得产生 passive_apply 事件");
});

test("MVP-1.4 3v3 专项", "[专项#08] 张飞·咆哮击杀原目标触发补位后立即停段，绝不攻击刚补位的新替补", () => {
  const map = makeCustomHeroMap({
    zf: { name: "张飞测", stats: { might: 100, intellect: 40, command: 150, troops: 1000 }, skill: { ...HERO_MAP.zhangfei.skill, chance: 1 } },
    eFragile: { name: "一段死靶", stats: { might: 50, intellect: 50, command: 10, troops: 50 }, skill: NOOP_PASSIVE },
    eReserve: { name: "满血后备", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const res = runBattle({
    playerFormation: mkForm([{ mainId: "zf", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "eFragile", deputyIds: [] }], [{ mainId: "eReserve", deputyIds: [] }]),
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });

  const zfDmgs = res.events.filter((e) => e.type === "damage" && e.actorId === "player-starter-0");
  assertEqual(zfDmgs.length, 1, "咆哮第 1 段击杀原目标后，即使同席立刻补入替补也必须立即停段");
  assertEqual(zfDmgs[0].targetId, "enemy-starter-0");
  const reserveFinal = res.finalUnits.find((u) => u.id === "enemy-reserve-0");
  assertEqual(reserveFinal.hp, 1000, "刚补位的新替补在本次咆哮中应毫发无伤");
});

test("MVP-1.4 3v3 专项", "[专项#09] 诸葛亮·火计施放瞬间快照敌将，途中补位的新替补不受本次火计影响", () => {
  const map = makeCustomHeroMap({
    zgl: { name: "诸葛测", stats: { might: 40, intellect: 100, command: 150, troops: 1000 }, skill: { ...HERO_MAP.zhugeliang.skill, chance: 1 } },
    e0Fragile: { name: "火计秒杀敌1", stats: { might: 50, intellect: 50, command: 10, troops: 50 }, skill: NOOP_PASSIVE },
    e1Tank: { name: "敌2", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE },
    eReserve: { name: "中途补位替补", stats: { might: 50, intellect: 50, command: 10, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const res = runBattle({
    playerFormation: mkForm([{ mainId: "zgl", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "e0Fragile", deputyIds: [] }, { mainId: "e1Tank", deputyIds: [] }], [{ mainId: "eReserve", deputyIds: [] }]),
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });

  const huoJiHits = res.events.filter((e) => e.type === "damage" && e.actorId === "player-starter-0");
  assertDeepEqual(
    huoJiHits.map((h) => h.targetId),
    ["enemy-starter-0", "enemy-starter-1"],
    "火计只结算施放瞬间快照的敌1、敌2，不得波及中途补位的 enemy-reserve-0"
  );
  const reserveFinal = res.finalUnits.find((u) => u.id === "enemy-reserve-0");
  assertEqual(reserveFinal.hp, 1000, "中途补位替补应保持满血 1000");
});

test("MVP-1.4 3v3 专项", "[专项#10] 周瑜·反间击杀原目标触发补位：降伤不转移，随后普攻重选命中新替补且可触发替补卖血", () => {
  const map = makeCustomHeroMap({
    zy: { name: "周瑜测", stats: { might: 40, intellect: 100, command: 150, troops: 1000 }, skill: { ...HERO_MAP.zhouyu.skill, chance: 1 } },
    eFragile: { name: "反间秒杀靶", stats: { might: 50, intellect: 50, command: 10, troops: 50 }, skill: NOOP_PASSIVE },
    eResCounter: { name: "刚烈后备", stats: { might: 50, intellect: 50, command: 50, troops: 1000 }, skill: { ...HERO_MAP.xiahoudun.skill, chance: 1 } }
  });
  const res = runBattle({
    playerFormation: mkForm([{ mainId: "zy", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "eFragile", deputyIds: [] }], [{ mainId: "eResCounter", deputyIds: [] }]),
    seed: 1,
    heroMap: map,
    maxRounds: 1
  });

  // 反间击杀后不得给原目标或新替补施加降伤
  assertEqual(
    res.events.filter((e) => e.type === "status_apply" && e.skillName === "反间").length,
    0,
    "反间击杀原目标后不得将降伤转移到新替补"
  );
  // 随后的普攻重新选敌命中同席刚入场的新替补 enemy-reserve-0
  const atk = res.events.find((e) => e.type === "attack_action" && e.actorId === "player-starter-0");
  assertEqual(atk.targetId, "enemy-reserve-0", "反间击杀触发补位后，普攻阶段应重新选敌并命中新替补");
  // 新替补受击后正常触发刚烈反击
  const resCounter = res.events.find((e) => e.type === "damage" && e.source === "counter" && e.actorId === "enemy-reserve-0");
  assert(Boolean(resCounter), "新替补入场受击后应能正常触发卖血技");
});

test("MVP-1.4 3v3 专项", "[专项#11] 替补入场当回合不主动行动（即使统率全场最高），下回合起正常按统率排序行动", () => {
  const map = makeCustomHeroMap({
    killer: { name: "先手杀手", stats: { might: 500, intellect: 50, command: 150, troops: 1000 }, skill: NOOP_PASSIVE },
    eFragile: { name: "脆首发", stats: { might: 50, intellect: 50, command: 50, troops: 100 }, skill: NOOP_PASSIVE },
    eSuperFastRes: { name: "超高速后备", stats: { might: 50, intellect: 50, command: 999, troops: 1000 }, skill: NOOP_PASSIVE }
  });
  const res = runBattle({
    playerFormation: mkForm([{ mainId: "killer", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "eFragile", deputyIds: [] }], [{ mainId: "eSuperFastRes", deputyIds: [] }]),
    seed: 1,
    heroMap: map,
    maxRounds: 2
  });

  const r1ResAtks = res.events.filter((e) => e.round === 1 && e.type === "attack_action" && e.actorId === "enemy-reserve-0");
  assertEqual(r1ResAtks.length, 0, "入场当回合（R1）即使统率 999 也绝不得插队行动");

  const r2FirstAtk = res.events.find((e) => e.round === 2 && e.type === "attack_action");
  assertEqual(r2FirstAtk.actorId, "enemy-reserve-0", "下回合（R2）起按统率 999 正常抢得全场先手");
});

test("MVP-1.4 3v3 专项", "[专项#12] 夏侯惇·刚烈反杀触发正常替补补位；场上为 0 但仍有后备绝不提前判负，后备耗尽才判负", () => {
  const map = makeCustomHeroMap({
    pGlass: { name: "脆皮攻手", stats: { might: 50, intellect: 50, command: 150, troops: 30 }, skill: NOOP_PASSIVE },
    pStrongRes: { name: "强力后备", stats: { might: 800, intellect: 50, command: 200, troops: 1000 }, skill: NOOP_PASSIVE },
    eCounter: { name: "刚烈反杀敌", stats: { might: 50, intellect: 50, command: 100, troops: 200 }, skill: { ...HERO_MAP.xiahoudun.skill, chance: 1 } }
  });
  // R1：pGlass（我方唯一场上单位）普攻 eCounter 被刚烈反杀！
  // 此时我方场上存活为 0，但后备队列有 pStrongRes → 绝不得提前判负，必须让 pStrongRes 补位并在 R2 反杀获胜！
  const res = runBattle({
    playerFormation: mkForm([{ mainId: "pGlass", deputyIds: [] }], [{ mainId: "pStrongRes", deputyIds: [] }]),
    enemyFormation: mkForm([{ mainId: "eCounter", deputyIds: [] }]),
    seed: 1,
    heroMap: map
  });

  const counterKill = res.events.find((e) => e.type === "unit_defeated" && e.unitId === "player-starter-0" && e.source === "counter");
  const reserveEnter = res.events.find((e) => e.type === "reserve_enter" && e.unit.id === "player-reserve-0");
  assert(Boolean(counterKill), "应发生刚烈反杀阵亡事件");
  assert(Boolean(reserveEnter) && reserveEnter.round === 1, "刚烈反杀后必须立即触发我方后备补位");
  assertEqual(res.winner, "player", "场上 0 人但有后备不得提前判负，替补上阵后应反败为胜");
  assertEqual(res.remainingReserves.enemy.length, 0, "敌方无后备且全灭后才判敌方战败");
});

test("MVP-1.4 3v3 专项", "[专项#14] 默认 3+2 阵容固定种子 #20261212 连跑 10 次完整事件流、胜者、回合、兵力与剩余后备完全一致", () => {
  const first = runBattle({
    playerFormation: DEFAULT_PLAYER_FORMATION,
    enemyFormation: PRESET_ENEMY_FORMATION,
    seed: 20261212,
    heroMap: HERO_MAP
  });
  assertEqual(first.seed, 20261212);
  assertEqual(first.winner, "enemy", "MVP-1.4 默认 3+2 实测基准胜者");
  assertEqual(first.rounds, 17, "MVP-1.4 默认 3+2 实测基准回合数");
  assertEqual(first.events.length, 519, "MVP-1.4 默认 3+2 实测基准事件总数");
  assertEqual(first.remainingReserves.player.length, 0, "我方后备已全部上阵");
  assertEqual(first.remainingReserves.enemy.length, 0, "敌方后备已全部上阵");

  const reserveEnters = first.events.filter((e) => e.type === "reserve_enter");
  assertDeepEqual(
    reserveEnters.map((e) => `${e.round}:${e.defeatedUnitId}->${e.unit.id}@${e.slotIndex}`),
    [
      "5:enemy-starter-0->enemy-reserve-0@0",
      "7:player-starter-2->player-reserve-0@2",
      "8:player-starter-1->player-reserve-1@1",
      "10:enemy-reserve-0->enemy-reserve-1@0"
    ],
    "MVP-1.4 实测后备 FIFO 补位序列与 defeatedUnitId 基准"
  );
  // [P2-04 ④] 锁定每次补位后的剩余后备队列 ID、allFinalUnits 共 10 个独立参战单位且 ID 全部唯一
  assertDeepEqual(
    reserveEnters.map((e) => e.remainingReserves.map((r) => r.id)),
    [
      ["enemy-reserve-1"],
      ["player-reserve-1"],
      [],
      []
    ],
    "每次补位后的剩余后备队列 ID 基准"
  );
  assertEqual(first.allFinalUnits.length, 10, "双方 6 首发 + 4 后备全部参战，allFinalUnits 应共计 10 个独立单位");
  assertEqual(
    new Set(first.allFinalUnits.map((u) => u.id)).size,
    10,
    "全部 10 个参战单位 ID 必须严格唯一"
  );

  const hpMap = Object.fromEntries(first.finalUnits.map((u) => [u.id, `${u.hp}/${u.maxHp}`]));
  assertEqual(hpMap["player-starter-0"], "0/1050");
  assertEqual(hpMap["player-reserve-1"], "0/1300");
  assertEqual(hpMap["player-reserve-0"], "0/1150");
  assertEqual(hpMap["enemy-reserve-1"], "109/1150");
  assertEqual(hpMap["enemy-starter-1"], "0/950");
  assertEqual(hpMap["enemy-starter-2"], "44/1050");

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
    assertDeepEqual(again.allFinalUnits, first.allFinalUnits);
    assertDeepEqual(again.remainingReserves, first.remainingReserves);
    assertDeepEqual(again.events, first.events);
  }
});

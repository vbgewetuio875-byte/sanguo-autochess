// 战斗引擎四维属性、三大被动、统率排序、统率减伤、四类技能与确定性复现断言测试

import {
  DEFAULT_PLAYER_FORMATION,
  HERO_MAP,
  PRESET_ENEMY_FORMATION,
  SKILL_TYPES
} from "../src/core/heroes.js";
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
      stats: { might: 100, intellect: 60, command: 80, troops: 1000, ...(spec.stats || {}) },
      skill: spec.skill
    };
  }
  return map;
}

test("战斗与技能", "0% 与 100% 触发概率边界严格准确", () => {
  const rng = createRng(12345);
  for (let i = 0; i < 200; i += 1) {
    assertEqual(rng.roll(0), false, "0% 概率绝不应触发");
    assertEqual(rng.roll(1), true, "100% 概率必须每次触发");
  }
});

test("战斗与技能", "[T07] 三种四维被动技（魏武/仁德/制衡）数值准确，且重复调用不叠加", () => {
  // 1) 魏武：武力、智力分别 +15%
  const uWeiWu = {
    id: "p0",
    name: "关羽",
    side: "player",
    baseStats: { might: 98, intellect: 76, command: 92, troops: 1050 },
    might: 98,
    intellect: 76,
    command: 92,
    hp: 1050,
    maxHp: 1050,
    passiveApplied: false,
    skills: { [SKILL_TYPES.PASSIVE]: { hero: HERO_MAP.caocao, skill: HERO_MAP.caocao.skill } }
  };
  const evs = [];
  assertEqual(applyPassiveSkill(uWeiWu, evs), true);
  assertEqual(applyPassiveSkill(uWeiWu, evs), false, "魏武二次调用应被拦截");
  assertEqual(uWeiWu.might, Math.round(98 * 1.15), "关羽魏武后武力=113");
  assertEqual(uWeiWu.intellect, Math.round(76 * 1.15), "关羽魏武后智力=87");

  // 2) 仁德：兵力上限 +20%，开战满兵
  const uRenDe = {
    id: "p1",
    name: "赵云",
    side: "player",
    baseStats: { might: 96, intellect: 78, command: 90, troops: 1000 },
    might: 96,
    intellect: 78,
    command: 90,
    hp: 1000,
    maxHp: 1000,
    passiveApplied: false,
    skills: { [SKILL_TYPES.PASSIVE]: { hero: HERO_MAP.liubei, skill: HERO_MAP.liubei.skill } }
  };
  assertEqual(applyPassiveSkill(uRenDe, evs), true);
  assertEqual(applyPassiveSkill(uRenDe, evs), false, "仁德二次调用应被拦截");
  assertEqual(uRenDe.maxHp, 1200);
  assertEqual(uRenDe.hp, 1200);

  // 3) 制衡：统率 +20%
  const uZhiHeng = {
    id: "e0",
    name: "张飞",
    side: "enemy",
    baseStats: { might: 100, intellect: 38, command: 72, troops: 1150 },
    might: 100,
    intellect: 38,
    command: 72,
    hp: 1150,
    maxHp: 1150,
    passiveApplied: false,
    skills: { [SKILL_TYPES.PASSIVE]: { hero: HERO_MAP.sunquan, skill: HERO_MAP.sunquan.skill } }
  };
  assertEqual(applyPassiveSkill(uZhiHeng, evs), true);
  assertEqual(applyPassiveSkill(uZhiHeng, evs), false, "制衡二次调用应被拦截");
  assertEqual(uZhiHeng.command, Math.round(72 * 1.2), "张飞制衡后统率=86");
});

test("战斗与技能", "[T08] 统率降序决定行动顺序，同统率按固定席位，制衡提升统率可抢先手", () => {
  // 1) 同统率按固定席位：player-0 → enemy-0 → player-1 → enemy-1
  const sameCmdMap = makeCustomHeroMap({
    s1: { name: "甲", stats: { might: 60, intellect: 60, command: 80, troops: 1000 }, skill: { id: "p1", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "command", bonusRatio: 0 } },
    s2: { name: "乙", stats: { might: 60, intellect: 60, command: 80, troops: 1000 }, skill: { id: "p2", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "command", bonusRatio: 0 } },
    s3: { name: "丙", stats: { might: 60, intellect: 60, command: 80, troops: 1000 }, skill: { id: "p3", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "command", bonusRatio: 0 } },
    s4: { name: "丁", stats: { might: 60, intellect: 60, command: 80, troops: 1000 }, skill: { id: "p4", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "command", bonusRatio: 0 } }
  });
  const sameRes = runBattle({
    playerFormation: [{ mainId: "s1", deputyIds: [] }, { mainId: "s2", deputyIds: [] }],
    enemyFormation: [{ mainId: "s3", deputyIds: [] }, { mainId: "s4", deputyIds: [] }],
    seed: 1,
    heroMap: sameCmdMap,
    maxRounds: 1
  });
  const order = sameRes.events.filter((e) => e.type === "attack_action").map((e) => e.actorId);
  assertDeepEqual(order, ["player-0", "enemy-0", "player-1", "enemy-1"], "同统率必须按我方1→敌方1→我方2→敌方2顺序行动");

  // 2) 基础统率 85 原本慢于 95，但携带孙权·制衡后统率升至 102，抢占全场第 1 先手
  const boostMap = makeCustomHeroMap({
    slowBase: { name: "后手将", stats: { might: 80, intellect: 60, command: 85, troops: 1000 }, skill: { id: "a0", name: "零攻", type: SKILL_TYPES.ATTACK, timing: "replace_attack", chance: 0, multiplier: 1.5 } },
    fastBase: { name: "高统将", stats: { might: 80, intellect: 60, command: 95, troops: 1000 }, skill: { id: "p0", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "command", bonusRatio: 0 } },
    otherA: { name: "配角甲", stats: { might: 80, intellect: 60, command: 70, troops: 1000 }, skill: { id: "p1", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "command", bonusRatio: 0 } },
    otherB: { name: "配角乙", stats: { might: 80, intellect: 60, command: 60, troops: 1000 }, skill: { id: "p2", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "command", bonusRatio: 0 } }
  });
  const boostRes = runBattle({
    playerFormation: [{ mainId: "slowBase", deputyIds: ["sunquan"] }, { mainId: "otherA", deputyIds: [] }],
    enemyFormation: [{ mainId: "fastBase", deputyIds: [] }, { mainId: "otherB", deputyIds: [] }],
    seed: 1,
    heroMap: boostMap,
    maxRounds: 1
  });
  const firstActor = boostRes.events.find((e) => e.type === "attack_action")?.actorId;
  assertEqual(firstActor, "player-0", "制衡将统率 85 提升至 102 后应超越 95 抢占先手");
});

test("战斗与技能", "[T09] 攻击技与反击技统一经统率减伤，攻击技替代普攻不触发卖血，反击不递归且治疗不溢出", () => {
  // 1) 智力型主将(智100, 武40) 100% 触发 180% 攻击技打统率 80 目标 -> 原始 180, 减伤 24, 实伤 156，且不触发卖血
  const heroMap = makeCustomHeroMap({
    intAtk: {
      name: "谋攻将",
      stats: { might: 40, intellect: 100, command: 100, troops: 1000 },
      skill: { id: "a1", name: "必中谋斩", type: SKILL_TYPES.ATTACK, timing: "replace_attack", chance: 1, multiplier: 1.8 }
    },
    cntDef: {
      name: "必反将",
      stats: { might: 100, intellect: 50, command: 80, troops: 1000 },
      skill: { id: "c1", name: "必反击", type: SKILL_TYPES.COUNTER, timing: "on_normal_damaged", chance: 1, effect: "damage", multiplier: 0.8 }
    },
    normalHit: {
      name: "普攻将",
      stats: { might: 60, intellect: 100, command: 90, troops: 1000 },
      skill: { id: "p0", name: "零增益", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "command", bonusRatio: 0 }
    },
    healDef: {
      name: "苦肉靶",
      stats: { might: 50, intellect: 50, command: 200, troops: 1000 },
      skill: { id: "h1", name: "必苦肉", type: SKILL_TYPES.COUNTER, timing: "on_normal_damaged", chance: 1, effect: "heal", healAmount: 100 }
    }
  });

  const res = runBattle({
    playerFormation: [{ mainId: "intAtk", deputyIds: [] }, { mainId: "normalHit", deputyIds: [] }],
    enemyFormation: [{ mainId: "cntDef", deputyIds: [] }, { mainId: "healDef", deputyIds: [] }],
    seed: 7,
    heroMap,
    maxRounds: 1
  });

  // 校验攻击技伤害与统率减伤（180 - 24 = 156）及智力结算标记
  const atkEvs = res.events.filter((e) => e.type === "damage" && e.actorId === "player-0");
  assertEqual(atkEvs.length, 1, "攻击技替代普攻无双重伤害");
  assertEqual(atkEvs[0].powerType, "intellect", "应按较高项智力结算");
  assertEqual(atkEvs[0].rawDamage, 180);
  assertEqual(atkEvs[0].reduction, 24);
  assertEqual(atkEvs[0].amount, 156);

  // 攻击技不得触发 enemy-0 卖血
  const blockedCounter = res.events.filter(
    (e) => e.type === "skill_trigger" && e.actorId === "enemy-0" && e.skillType === SKILL_TYPES.COUNTER
  );
  assertEqual(blockedCounter.length, 0, "攻击技替代普攻不得触发卖血技");

  // 校验普攻对高统率(200, 减伤60)造成 100-60=40 伤害，苦肉回复100实际仅回复 40（不溢出 1000）
  const healEv = res.events.find((e) => e.type === "heal" && e.targetId === "enemy-1");
  assert(Boolean(healEv), "普攻应触发苦肉回复");
  assertEqual(healEv.amount, 40, "苦肉回复不得溢出兵力上限");
  assertEqual(healEv.hp, 1000);

  // 2) 双方 100% 反击不递归 + 极高统率保底 1 伤且兵力不为负 + 受击致死不反击
  const counterMap = makeCustomHeroMap({
    cA: { name: "互反甲", stats: { might: 100, intellect: 50, command: 100, troops: 1000 }, skill: { id: "ca", name: "反甲", type: SKILL_TYPES.COUNTER, timing: "on_normal_damaged", chance: 1, effect: "damage", multiplier: 0.8 } },
    cB: { name: "互反乙", stats: { might: 100, intellect: 50, command: 100, troops: 1000 }, skill: { id: "cb", name: "反乙", type: SKILL_TYPES.COUNTER, timing: "on_normal_damaged", chance: 1, effect: "damage", multiplier: 0.8 } },
    lowAtk: { name: "轻攻将", stats: { might: 100, intellect: 50, command: 95, troops: 1000 }, skill: { id: "p0", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "command", bonusRatio: 0 } },
    fragileCnt: { name: "残血反", stats: { might: 100, intellect: 50, command: 50, troops: 20 }, skill: { id: "cc", name: "濒死反", type: SKILL_TYPES.COUNTER, timing: "on_normal_damaged", chance: 1, effect: "damage", multiplier: 1.0 } }
  });
  const cRes = runBattle({
    playerFormation: [{ mainId: "cA", deputyIds: [] }, { mainId: "lowAtk", deputyIds: [] }],
    enemyFormation: [{ mainId: "cB", deputyIds: [] }, { mainId: "fragileCnt", deputyIds: [] }],
    seed: 9,
    heroMap: counterMap,
    maxRounds: 1
  });
  const counterDmgs = cRes.events.filter((e) => e.type === "damage" && e.source === "counter");
  assertEqual(counterDmgs.length, 2, "互反双方各普攻 1 次仅触发 2 次反击，绝不递归");
  // 反击原始伤害 80，目标统率 100 减伤 30 -> 实伤 50
  assertEqual(counterDmgs[0].rawDamage, 80);
  assertEqual(counterDmgs[0].reduction, 30);
  assertEqual(counterDmgs[0].amount, 50, "卖血反击必须同样经过一次统率减伤");
  // 残血反击将(20兵)阵亡后兵力为 0（不为负）且不得反击
  const deadUnit = cRes.finalUnits.find((u) => u.id === "enemy-1");
  assertEqual(deadUnit.hp, 0, "阵亡后兵力必须为 0 不得为负");
  const deadCounter = cRes.events.filter((e) => e.type === "skill_trigger" && e.actorId === "enemy-1");
  assertEqual(deadCounter.length, 0, "受普攻直接阵亡不得触发卖血技");
});

test("战斗与技能", "[T10] 前后置控场顺序、重复眩晕不叠加跨回合恢复、死亡转火与 50 回合判平", () => {
  // 1) 前置/后置控场顺序
  const ctrlMap = makeCustomHeroMap({
    ctrlBefore: { name: "前控", stats: { might: 80, intellect: 80, command: 120, troops: 1000 }, skill: { id: "cb", name: "前控", type: SKILL_TYPES.CONTROL, timing: "before", chance: 1, status: "stun" } },
    ctrlAfter: { name: "后控", stats: { might: 80, intellect: 80, command: 115, troops: 1000 }, skill: { id: "ca", name: "后控", type: SKILL_TYPES.CONTROL, timing: "after", chance: 1, status: "stun" } },
    tgtA: { name: "靶甲", stats: { might: 50, intellect: 50, command: 80, troops: 1000 }, skill: { id: "p0", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "command", bonusRatio: 0 } },
    tgtB: { name: "靶乙", stats: { might: 50, intellect: 50, command: 70, troops: 1000 }, skill: { id: "p1", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "command", bonusRatio: 0 } }
  });
  const ctrlRes = runBattle({
    playerFormation: [{ mainId: "ctrlBefore", deputyIds: [] }, { mainId: "ctrlAfter", deputyIds: [] }],
    enemyFormation: [{ mainId: "tgtA", deputyIds: [] }, { mainId: "tgtB", deputyIds: [] }],
    seed: 11,
    heroMap: ctrlMap,
    maxRounds: 1
  });
  assert(
    ctrlRes.events.findIndex((e) => e.type === "skill_trigger" && e.actorId === "player-0") <
      ctrlRes.events.findIndex((e) => e.type === "attack_action" && e.actorId === "player-0"),
    "前置控场必在攻击前"
  );
  assert(
    ctrlRes.events.findIndex((e) => e.type === "skill_trigger" && e.actorId === "player-1") >
      ctrlRes.events.findIndex((e) => e.type === "attack_action" && e.actorId === "player-1"),
    "后置控场必在攻击后"
  );

  // 2) 重复眩晕不叠加且跨回合恢复出手（R1 施加 2 次眩晕 -> R2 跳过 1 次 -> R3 正常出手）
  const stunMap = makeCustomHeroMap({
    ctrlSacrifice: { name: "献祭控", stats: { might: 50, intellect: 50, command: 100, troops: 120 }, skill: { id: "cs", name: "首控", type: SKILL_TYPES.CONTROL, timing: "before", chance: 1, status: "stun" } },
    ctrlSecond: { name: "续控将", stats: { might: 80, intellect: 50, command: 95, troops: 2000 }, skill: { id: "c2", name: "二控", type: SKILL_TYPES.CONTROL, timing: "before", chance: 0.5, status: "stun" } },
    deputyCounter: { name: "反击副将", stats: { might: 100, intellect: 50, command: 80, troops: 1000 }, skill: { id: "dc", name: "秒反", type: SKILL_TYPES.COUNTER, timing: "on_normal_damaged", chance: 1, effect: "damage", multiplier: 1.0 } },
    enemyTank: { name: "反击靶", stats: { might: 120, intellect: 50, command: 115, troops: 2000 }, skill: { id: "et", name: "重反", type: SKILL_TYPES.COUNTER, timing: "on_normal_damaged", chance: 1, effect: "damage", multiplier: 1.0 } },
    enemyGlass: { name: "送死靶", stats: { might: 40, intellect: 40, command: 120, troops: 30 }, skill: { id: "eg", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "command", bonusRatio: 0 } }
  });
  let stunRes = null;
  for (let s = 1; s <= 100; s += 1) {
    const c = runBattle({
      playerFormation: [{ mainId: "ctrlSacrifice", deputyIds: [] }, { mainId: "ctrlSecond", deputyIds: ["deputyCounter"] }],
      enemyFormation: [{ mainId: "enemyTank", deputyIds: [] }, { mainId: "enemyGlass", deputyIds: [] }],
      seed: s,
      heroMap: stunMap,
      maxRounds: 3
    });
    const r1 = c.events.filter((e) => e.round === 1 && e.type === "status_apply" && e.targetId === "enemy-0");
    const r2 = c.events.filter((e) => e.round === 2 && e.type === "status_apply" && e.targetId === "enemy-0");
    if (r1.length === 2 && r2.length === 0) {
      stunRes = c;
      break;
    }
  }
  assert(Boolean(stunRes), "应命中重复眩晕测试场景");
  assertEqual(stunRes.events.filter((e) => e.round === 2 && e.type === "stun_skip" && e.unitId === "enemy-0").length, 1);
  assertEqual(stunRes.events.filter((e) => e.round === 3 && e.type === "stun_skip" && e.unitId === "enemy-0").length, 0);
  assertEqual(stunRes.events.filter((e) => e.round === 3 && e.type === "attack_action" && e.actorId === "enemy-0").length, 1);

  // 3) 对位死亡切换目标 + 50 回合极高统率保底 1 伤判平
  const tankMap = makeCustomHeroMap({
    t1: { name: "铁盾1", stats: { might: 10, intellect: 10, command: 999, troops: 1000 }, skill: { id: "p1", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "command", bonusRatio: 0 } },
    t2: { name: "铁盾2", stats: { might: 10, intellect: 10, command: 999, troops: 1000 }, skill: { id: "p2", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "command", bonusRatio: 0 } },
    t3: { name: "铁盾3", stats: { might: 10, intellect: 10, command: 999, troops: 1000 }, skill: { id: "p3", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "command", bonusRatio: 0 } },
    t4: { name: "铁盾4", stats: { might: 10, intellect: 10, command: 999, troops: 1000 }, skill: { id: "p4", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "command", bonusRatio: 0 } }
  });
  const drawRes = runBattle({
    playerFormation: [{ mainId: "t1", deputyIds: [] }, { mainId: "t2", deputyIds: [] }],
    enemyFormation: [{ mainId: "t3", deputyIds: [] }, { mainId: "t4", deputyIds: [] }],
    seed: 1,
    heroMap: tankMap
  });
  assertEqual(drawRes.winner, "draw", "50 回合未分胜负判平");
  assertEqual(drawRes.rounds, 50);
  assertEqual(drawRes.finalUnits[0].hp, 950, "极高统率下每回合保底 1 伤，50 回合精确扣 50 兵");
});

test("战斗与技能", "[T11] 固定种子 #20261212 连续运行 10 次结果与黄金基准 100% 一致，且拒绝非法回合参数", () => {
  const first = runBattle({
    playerFormation: DEFAULT_PLAYER_FORMATION,
    enemyFormation: PRESET_ENEMY_FORMATION,
    seed: 20261212,
    heroMap: HERO_MAP
  });

  // 经实跑核验的 MVP-1.2 四维黄金回归基准
  assertEqual(first.seed, 20261212);
  assertEqual(first.winner, "player", "MVP-1.2 基准胜负");
  assertEqual(first.rounds, 12, "MVP-1.2 基准回合数");
  assertEqual(first.events.length, 162, "MVP-1.2 基准事件总数");
  const finalHpMap = Object.fromEntries(first.finalUnits.map((u) => [u.id, `${u.hp}/${u.maxHp}`]));
  assertEqual(finalHpMap["player-0"], "108/1050", "关羽最终兵力基准");
  assertEqual(finalHpMap["player-1"], "398/1200", "赵云最终兵力基准");
  assertEqual(finalHpMap["enemy-0"], "0/1150", "张飞最终兵力基准");
  assertEqual(finalHpMap["enemy-1"], "0/1000", "曹操最终兵力基准");

  for (let i = 0; i < 10; i += 1) {
    const again = runBattle({
      playerFormation: DEFAULT_PLAYER_FORMATION,
      enemyFormation: PRESET_ENEMY_FORMATION,
      seed: 20261212,
      heroMap: HERO_MAP
    });
    assertEqual(again.winner, first.winner, `第 ${i + 1} 次胜负一致`);
    assertEqual(again.rounds, first.rounds, `第 ${i + 1} 次回合数一致`);
    assertDeepEqual(again.finalUnits, first.finalUnits, `第 ${i + 1} 次最终兵力一致`);
    assertDeepEqual(again.events, first.events, `第 ${i + 1} 次事件流逐字一致`);
  }

  let threw = false;
  try {
    runBattle({
      playerFormation: DEFAULT_PLAYER_FORMATION,
      enemyFormation: PRESET_ENEMY_FORMATION,
      seed: 20261212,
      heroMap: HERO_MAP,
      maxRounds: 0
    });
  } catch {
    threw = true;
  }
  assert(threw, "maxRounds <= 0 应抛出参数异常");
});

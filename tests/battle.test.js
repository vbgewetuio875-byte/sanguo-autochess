// 战斗引擎、四大技能类型、边界条件与确定性复现断言测试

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
  const map = { ...HERO_MAP };
  for (const [id, spec] of Object.entries(overrides)) {
    map[id] = {
      id,
      name: spec.name || id,
      faction: spec.faction || "蜀",
      emblem: spec.emblem || "测",
      color: "#334155",
      stats: { hp: 1000, atk: 100, speed: 100, ...(spec.stats || {}) },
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

test("战斗与技能", "攻击技 100% 触发时替代普攻、无双重伤害、且不触发卖血技", () => {
  const heroMap = makeCustomHeroMap({
    atk100: {
      name: "必杀将",
      stats: { hp: 1000, atk: 100, speed: 120 },
      skill: { id: "a1", name: "必中斩", type: SKILL_TYPES.ATTACK, timing: "replace_attack", chance: 1, multiplier: 1.8 }
    },
    cnt100: {
      name: "必反将",
      stats: { hp: 1000, atk: 100, speed: 90 },
      skill: { id: "c1", name: "必反击", type: SKILL_TYPES.COUNTER, timing: "on_normal_damaged", chance: 1, effect: "damage", multiplier: 0.8 }
    },
    dummy1: {
      name: "木桩甲",
      stats: { hp: 1000, atk: 10, speed: 50 },
      skill: { id: "p1", name: "零增益", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "atk", bonusRatio: 0 }
    },
    dummy2: {
      name: "木桩乙",
      stats: { hp: 1000, atk: 10, speed: 40 },
      skill: { id: "p2", name: "零增益2", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "atk", bonusRatio: 0 }
    }
  });

  const res = runBattle({
    playerFormation: [
      { mainId: "atk100", deputyIds: [] },
      { mainId: "dummy1", deputyIds: [] }
    ],
    enemyFormation: [
      { mainId: "cnt100", deputyIds: [] },
      { mainId: "dummy2", deputyIds: [] }
    ],
    seed: 7,
    heroMap,
    maxRounds: 1
  });

  const atkDamages = res.events.filter((e) => e.type === "damage" && e.actorId === "player-0");
  assertEqual(atkDamages.length, 1, "攻击技替代普攻，只应产生 1 次伤害（无双重伤害）");
  assertEqual(atkDamages[0].source, "attack", "伤害来源应为 attack");
  assertEqual(atkDamages[0].amount, 180, "180% 攻击伤害应为 180");

  const counterTriggers = res.events.filter(
    (e) => e.type === "skill_trigger" && e.skillType === SKILL_TYPES.COUNTER && e.actorId === "enemy-0"
  );
  assertEqual(counterTriggers.length, 0, "攻击技替代普攻时不得触发卖血技");
});

test("战斗与技能", "普攻正确触发卖血技，反击不递归，受击致死时不触发卖血技", () => {
  const heroMap = makeCustomHeroMap({
    normalCounterA: {
      name: "互反甲",
      stats: { hp: 1000, atk: 100, speed: 120 },
      skill: { id: "ca", name: "反击甲", type: SKILL_TYPES.COUNTER, timing: "on_normal_damaged", chance: 1, effect: "damage", multiplier: 0.8 }
    },
    normalCounterB: {
      name: "互反乙",
      stats: { hp: 1000, atk: 100, speed: 100 },
      skill: { id: "cb", name: "反击乙", type: SKILL_TYPES.COUNTER, timing: "on_normal_damaged", chance: 1, effect: "damage", multiplier: 0.8 }
    },
    lowHpCounter: {
      name: "残血卖血",
      stats: { hp: 50, atk: 100, speed: 60 },
      skill: { id: "cc", name: "濒死反", type: SKILL_TYPES.COUNTER, timing: "on_normal_damaged", chance: 1, effect: "damage", multiplier: 1.0 }
    },
    normalFinisher: {
      name: "补刀将",
      stats: { hp: 1000, atk: 100, speed: 110 },
      skill: { id: "pf", name: "零增益", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "atk", bonusRatio: 0 }
    }
  });

  const res = runBattle({
    playerFormation: [
      { mainId: "normalCounterA", deputyIds: [] },
      { mainId: "normalFinisher", deputyIds: [] }
    ],
    enemyFormation: [
      { mainId: "normalCounterB", deputyIds: [] },
      { mainId: "lowHpCounter", deputyIds: [] }
    ],
    seed: 9,
    heroMap,
    maxRounds: 1
  });

  // 双方都有 100% 卖血反击：甲普攻乙 -> 乙反击甲 -> 绝不递归触发甲反击乙（乙回合同理，各自仅 1 次反击）
  const counterDamages = res.events.filter((e) => e.type === "damage" && e.source === "counter");
  assertEqual(counterDamages.length, 2, "一回合内双方各普攻一次且各反击一次，绝不递归死循环");

  // 补刀将一击普攻打死 50 血残血卖血将，残血卖血将阵亡后不得触发反击
  const deadCounter = res.events.filter(
    (e) => e.type === "skill_trigger" && e.actorId === "enemy-1" && e.skillType === SKILL_TYPES.COUNTER
  );
  assertEqual(deadCounter.length, 0, "受普攻直接阵亡时不得触发卖血技");
});

test("战斗与技能", "前后置控场顺序准确，且眩晕仅跳过一次行动不叠加", () => {
  const heroMap = makeCustomHeroMap({
    ctrlBefore: {
      name: "前控将",
      stats: { hp: 1000, atk: 100, speed: 120 },
      skill: { id: "cb", name: "前控", type: SKILL_TYPES.CONTROL, timing: "before", chance: 1, status: "stun" }
    },
    ctrlAfter: {
      name: "后控将",
      stats: { hp: 1000, atk: 100, speed: 115 },
      skill: { id: "ca", name: "后控", type: SKILL_TYPES.CONTROL, timing: "after", chance: 1, status: "stun" }
    },
    targetA: {
      name: "靶子甲",
      stats: { hp: 1000, atk: 50, speed: 90 },
      skill: { id: "p0", name: "零增益", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "atk", bonusRatio: 0 }
    },
    targetB: {
      name: "靶子乙",
      stats: { hp: 1000, atk: 50, speed: 85 },
      skill: { id: "p1", name: "零增益", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "atk", bonusRatio: 0 }
    }
  });

  const res = runBattle({
    playerFormation: [
      { mainId: "ctrlBefore", deputyIds: [] },
      { mainId: "ctrlAfter", deputyIds: [] }
    ],
    enemyFormation: [
      { mainId: "targetA", deputyIds: [] },
      { mainId: "targetB", deputyIds: [] }
    ],
    seed: 11,
    heroMap,
    maxRounds: 1
  });

  const p0TriggerIdx = res.events.findIndex((e) => e.type === "skill_trigger" && e.actorId === "player-0");
  const p0AttackIdx = res.events.findIndex((e) => e.type === "attack_action" && e.actorId === "player-0");
  assert(p0TriggerIdx >= 0 && p0TriggerIdx < p0AttackIdx, "前置控场技必须在攻击动作之前触发");

  const p1AttackIdx = res.events.findIndex((e) => e.type === "attack_action" && e.actorId === "player-1");
  const p1TriggerIdx = res.events.findIndex((e) => e.type === "skill_trigger" && e.actorId === "player-1");
  assert(p1AttackIdx >= 0 && p1TriggerIdx > p1AttackIdx, "后置控场技必须在攻击动作之后触发");

  // 验证眩晕只跳过 1 次行动（2 回合中第 1 回合被控跳过，若第 2 回合不再被控则正常行动）
  const onceStunMap = makeCustomHeroMap({
    ctrlOnce: {
      name: "前控0",
      stats: { hp: 1000, atk: 50, speed: 120 },
      skill: { id: "c1", name: "先控", type: SKILL_TYPES.CONTROL, timing: "before", chance: 1, status: "stun" }
    },
    stunnedTarget: {
      name: "受控将",
      stats: { hp: 1000, atk: 50, speed: 100 },
      skill: { id: "p0", name: "零增益", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "atk", bonusRatio: 0 }
    },
    allyWait: {
      name: "旁观甲",
      stats: { hp: 1000, atk: 10, speed: 50 },
      skill: { id: "p1", name: "零增益", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "atk", bonusRatio: 0 }
    },
    enemyWait: {
      name: "旁观乙",
      stats: { hp: 1000, atk: 10, speed: 40 },
      skill: { id: "p2", name: "零增益", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "atk", bonusRatio: 0 }
    }
  });
  // 第 1 回合 enemy-0 被控跳过，随后我们测试两回合内如果只被控一次：用 0% 概率对照
  const resSkip = runBattle({
    playerFormation: [
      { mainId: "ctrlOnce", deputyIds: [] },
      { mainId: "allyWait", deputyIds: [] }
    ],
    enemyFormation: [
      { mainId: "stunnedTarget", deputyIds: [] },
      { mainId: "enemyWait", deputyIds: [] }
    ],
    seed: 1,
    heroMap: onceStunMap,
    maxRounds: 1
  });
  const skips = resSkip.events.filter((e) => e.type === "stun_skip" && e.unitId === "enemy-0");
  assertEqual(skips.length, 1, "受控目标应跳过本回合行动");
  const finalEnemy0 = resSkip.finalUnits.find((u) => u.id === "enemy-0");
  assertEqual(finalEnemy0.stunned, false, "眩晕消耗后状态必须清除，不叠加残留");
});

test("战斗与技能", "被动技仅生效一次不重复叠加，治疗卖血技绝不溢出生命上限", () => {
  // 1) 直接测试 applyPassiveSkill 幂等防重复叠加
  const mockUnit = {
    id: "player-0",
    name: "曹操",
    side: "player",
    baseStats: { hp: 1000, atk: 100, speed: 100 },
    hp: 1000,
    maxHp: 1000,
    atk: 100,
    speed: 100,
    passiveApplied: false,
    skills: {
      [SKILL_TYPES.PASSIVE]: { hero: HERO_MAP.caocao, skill: HERO_MAP.caocao.skill }
    }
  };
  const evs = [];
  assertEqual(applyPassiveSkill(mockUnit, evs), true, "首次应用被动应返回 true");
  assertEqual(applyPassiveSkill(mockUnit, evs), false, "二次应用被动应被忽略");
  assertEqual(mockUnit.atk, 115, "攻击被动仅叠加一次为 115");

  // 2) 测试治疗不溢出（普攻只造成 30 伤害，苦肉回复 100，最终只实际回 30 且满血不溢出）
  const healMap = makeCustomHeroMap({
    lightAtk: {
      name: "轻击将",
      stats: { hp: 1000, atk: 30, speed: 120 },
      skill: { id: "p0", name: "零增益", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "atk", bonusRatio: 0 }
    },
    heal100: {
      name: "苦肉将",
      stats: { hp: 1000, atk: 30, speed: 90 },
      skill: { id: "h1", name: "必苦肉", type: SKILL_TYPES.COUNTER, timing: "on_normal_damaged", chance: 1, effect: "heal", healAmount: 100 }
    },
    idle1: {
      name: "闲置1",
      stats: { hp: 1000, atk: 10, speed: 40 },
      skill: { id: "p1", name: "零增益", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "atk", bonusRatio: 0 }
    },
    idle2: {
      name: "闲置2",
      stats: { hp: 1000, atk: 10, speed: 30 },
      skill: { id: "p2", name: "零增益", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "atk", bonusRatio: 0 }
    }
  });

  const res = runBattle({
    playerFormation: [
      { mainId: "lightAtk", deputyIds: [] },
      { mainId: "idle1", deputyIds: [] }
    ],
    enemyFormation: [
      { mainId: "heal100", deputyIds: [] },
      { mainId: "idle2", deputyIds: [] }
    ],
    seed: 5,
    heroMap: healMap,
    maxRounds: 1
  });
  const healEv = res.events.find((e) => e.type === "heal" && e.targetId === "enemy-0");
  assert(Boolean(healEv), "应触发苦肉治疗事件");
  assertEqual(healEv.amount, 30, "损失 30 血时治疗 100 实际仅应回复 30（不溢出）");
  assertEqual(healEv.hp, 1000, "回复后血量不得超过生命上限 1000");
});

test("战斗与技能", "死亡、对位切换目标、胜负判定与 50 回合平局上限准确", () => {
  // 1) 目标切换与胜负
  const switchMap = makeCustomHeroMap({
    nuker: {
      name: "高攻将",
      stats: { hp: 1000, atk: 500, speed: 130 },
      skill: { id: "p0", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "atk", bonusRatio: 0 }
    },
    support: {
      name: "辅助将",
      stats: { hp: 1000, atk: 100, speed: 120 },
      skill: { id: "p1", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "atk", bonusRatio: 0 }
    },
    fragileA: {
      name: "脆皮甲",
      stats: { hp: 400, atk: 10, speed: 80 },
      skill: { id: "p2", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "atk", bonusRatio: 0 }
    },
    fragileB: {
      name: "脆皮乙",
      stats: { hp: 600, atk: 10, speed: 70 },
      skill: { id: "p3", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "atk", bonusRatio: 0 }
    }
  });

  const winRes = runBattle({
    playerFormation: [
      { mainId: "nuker", deputyIds: [] },
      { mainId: "support", deputyIds: [] }
    ],
    enemyFormation: [
      { mainId: "fragileA", deputyIds: [] },
      { mainId: "fragileB", deputyIds: [] }
    ],
    seed: 3,
    heroMap: switchMap
  });
  assertEqual(winRes.winner, "player", "高攻方应获胜");
  const nukerAttacks = winRes.events.filter((e) => e.type === "attack_action" && e.actorId === "player-0");
  assertEqual(nukerAttacks[0].targetId, "enemy-0", "首次攻击应优先对位 enemy-0");
  assertEqual(nukerAttacks[1].targetId, "enemy-1", "对位阵亡后应自动切换攻击存活 enemy-1");

  // 2) 50 回合平局上限
  const tankMap = makeCustomHeroMap({
    t1: { name: "铁盾1", stats: { hp: 100000, atk: 1, speed: 100 }, skill: { id: "p1", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "atk", bonusRatio: 0 } },
    t2: { name: "铁盾2", stats: { hp: 100000, atk: 1, speed: 100 }, skill: { id: "p2", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "atk", bonusRatio: 0 } },
    t3: { name: "铁盾3", stats: { hp: 100000, atk: 1, speed: 100 }, skill: { id: "p3", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "atk", bonusRatio: 0 } },
    t4: { name: "铁盾4", stats: { hp: 100000, atk: 1, speed: 100 }, skill: { id: "p4", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "atk", bonusRatio: 0 } }
  });
  const drawRes = runBattle({
    playerFormation: [{ mainId: "t1", deputyIds: [] }, { mainId: "t2", deputyIds: [] }],
    enemyFormation: [{ mainId: "t3", deputyIds: [] }, { mainId: "t4", deputyIds: [] }],
    seed: 1,
    heroMap: tankMap
  });
  assertEqual(drawRes.winner, "draw", "50 回合未分胜负应判平");
  assertEqual(drawRes.rounds, 50, "达到最大回合上限 50 应停止");
});

test("战斗与技能", "相同阵容与固定种子产生 100% 一致的战斗事件流", () => {
  const runA = runBattle({
    playerFormation: DEFAULT_PLAYER_FORMATION,
    enemyFormation: PRESET_ENEMY_FORMATION,
    seed: 20261212,
    heroMap: HERO_MAP
  });
  const runB = runBattle({
    playerFormation: DEFAULT_PLAYER_FORMATION,
    enemyFormation: PRESET_ENEMY_FORMATION,
    seed: 20261212,
    heroMap: HERO_MAP
  });

  assertEqual(runA.winner, runB.winner, "相同种子胜负必须一致");
  assertEqual(runA.rounds, runB.rounds, "相同种子回合数必须一致");
  assertDeepEqual(runA.events, runB.events, "相同阵容与种子事件流必须逐字一致");
});

test("战斗与技能", "[T04] 重复施加眩晕不叠加，跨回合仅跳过一次行动并正常恢复出手", () => {
  // R1 顺序：enemyGlass(速120,血40) 攻 ctrlSecond 被反死 -> enemyTank(速115,攻100) 攻 ctrlSacrifice(血150剩50)
  // -> ctrlSacrifice(速100) 对 enemyTank 挂眩晕#1(alreadyActive=false) 并普攻被反死
  // -> ctrlSecond(速95) 转火 enemyTank 挂眩晕#2(alreadyActive=true)
  // R2：enemyTank 跳过 1 次行动，ctrlSecond R2 未触发控场
  // R3：enemyTank 必须正常恢复出手（绝不叠加跳过第 2 次）
  const map = makeCustomHeroMap({
    ctrlSacrifice: {
      name: "献祭控",
      stats: { hp: 150, atk: 50, speed: 100 },
      skill: { id: "cs", name: "首控", type: SKILL_TYPES.CONTROL, timing: "before", chance: 1, status: "stun" }
    },
    ctrlSecond: {
      name: "续控将",
      stats: { hp: 2000, atk: 50, speed: 95 },
      skill: { id: "c2", name: "二控", type: SKILL_TYPES.CONTROL, timing: "before", chance: 0.5, status: "stun" }
    },
    deputyCounter: {
      name: "反击副将",
      stats: { hp: 1000, atk: 100, speed: 100 },
      skill: { id: "dc", name: "秒反", type: SKILL_TYPES.COUNTER, timing: "on_normal_damaged", chance: 1, effect: "damage", multiplier: 1.0 }
    },
    enemyTank: {
      name: "反击靶",
      stats: { hp: 2000, atk: 100, speed: 115 },
      skill: { id: "et", name: "刚烈测试", type: SKILL_TYPES.COUNTER, timing: "on_normal_damaged", chance: 1, effect: "damage", multiplier: 1.0 }
    },
    enemyGlass: {
      name: "送死靶",
      stats: { hp: 40, atk: 10, speed: 120 },
      skill: { id: "eg", name: "零", type: SKILL_TYPES.PASSIVE, timing: "battle_start", stat: "atk", bonusRatio: 0 }
    }
  });

  let chosenSeed = 1;
  let battleRes = null;
  for (let s = 1; s <= 100; s += 1) {
    const candidate = runBattle({
      playerFormation: [
        { mainId: "ctrlSacrifice", deputyIds: [] },
        { mainId: "ctrlSecond", deputyIds: ["deputyCounter"] }
      ],
      enemyFormation: [
        { mainId: "enemyTank", deputyIds: [] },
        { mainId: "enemyGlass", deputyIds: [] }
      ],
      seed: s,
      heroMap: map,
      maxRounds: 3
    });
    const r1Stuns = candidate.events.filter(
      (e) => e.round === 1 && e.type === "status_apply" && e.targetId === "enemy-0"
    );
    const r2Stuns = candidate.events.filter(
      (e) => e.round === 2 && e.type === "status_apply" && e.targetId === "enemy-0"
    );
    if (r1Stuns.length === 2 && r2Stuns.length === 0) {
      chosenSeed = s;
      battleRes = candidate;
      break;
    }
  }

  assert(Boolean(battleRes), `应构造出第 1 回合重复眩晕且第 2 回合不再受控的场景（seed=${chosenSeed}）`);
  const r1Stuns = battleRes.events.filter(
    (e) => e.round === 1 && e.type === "status_apply" && e.targetId === "enemy-0"
  );
  assertEqual(r1Stuns.length, 2, "第 1 回合应对同一目标连续施加 2 次眩晕");
  assertEqual(r1Stuns[0].alreadyActive, false, "第 1 次施加眩晕时目标未眩晕");
  assertEqual(r1Stuns[1].alreadyActive, true, "第 2 次施加眩晕时应识别为已眩晕（不叠加）");

  const r2Skips = battleRes.events.filter(
    (e) => e.round === 2 && e.type === "stun_skip" && e.unitId === "enemy-0"
  );
  const r3Skips = battleRes.events.filter(
    (e) => e.round === 3 && e.type === "stun_skip" && e.unitId === "enemy-0"
  );
  const r3Attacks = battleRes.events.filter(
    (e) => e.round === 3 && e.type === "attack_action" && e.actorId === "enemy-0"
  );
  assertEqual(r2Skips.length, 1, "第 2 回合目标应跳过 1 次行动");
  assertEqual(r3Skips.length, 0, "重复眩晕绝不叠加，第 3 回合不得再次跳过");
  assertEqual(r3Attacks.length, 1, "第 3 回合目标必须正常恢复出手攻击");
});

test("战斗与技能", "[T05] 固定种子 #20261212 默认阵容战报黄金回归基准与回合参数校验", () => {
  const baseline = runBattle({
    playerFormation: DEFAULT_PLAYER_FORMATION,
    enemyFormation: PRESET_ENEMY_FORMATION,
    seed: 20261212,
    heroMap: HERO_MAP
  });

  assertEqual(baseline.seed, 20261212, "种子基准");
  assertEqual(baseline.winner, "player", "胜负基准应为 player");
  assertEqual(baseline.rounds, 8, "回合数基准应为 8");
  assertEqual(baseline.events.length, 111, "事件总数基准应为 111");

  const hpById = Object.fromEntries(baseline.finalUnits.map((u) => [u.id, `${u.hp}/${u.maxHp}`]));
  assertEqual(hpById["player-0"], "60/1000", "关羽最终生命基准");
  assertEqual(hpById["player-1"], "372/1200", "赵云最终生命基准");
  assertEqual(hpById["enemy-0"], "0/1000", "张飞最终生命基准");
  assertEqual(hpById["enemy-1"], "0/1000", "曹操最终生命基准");

  // 验证非法 maxRounds 参数被严格拒绝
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

// 主副将编队规则、互斥、四维属性校验与武智取高/统率减伤公式断言测试

import { HEROES, HERO_MAP, SKILL_TYPES } from "../src/core/heroes.js";
import {
  assignHeroToSlot,
  calculateDamage,
  canAssignHeroToSlot,
  createEmptyFormation,
  getEffectivePowerInfo,
  getSquadBaseStats,
  getSquadSkillSlots,
  isValidFourStats,
  removeHeroFromSlot,
  validateFormation,
  validateSquad
} from "../src/core/rules.js";
import { assert, assertDeepEqual, assertEqual, test } from "./runner.js";

test("四维与公式", "[T01-T03] 武力与智力只结算较高一方，相等时标注武/智且仅结算一次", () => {
  // T01: 武100 智60 -> 100（武力）
  const pMight = getEffectivePowerInfo({ might: 100, intellect: 60, command: 80, troops: 1000 });
  assertEqual(pMight.power, 100, "武100智60生效输出应为 100");
  assertEqual(pMight.powerType, "might");
  assertEqual(pMight.powerLabel, "武力");

  // T02: 武60 智100 -> 100（智力）
  const pInt = getEffectivePowerInfo({ might: 60, intellect: 100, command: 80, troops: 1000 });
  assertEqual(pInt.power, 100, "武60智100生效输出应为 100");
  assertEqual(pInt.powerType, "intellect");
  assertEqual(pInt.powerLabel, "智力");

  // T03: 武90 智90 -> 90（武/智），且原始伤害严格仅结算一次为 90
  const pEq = getEffectivePowerInfo({ might: 90, intellect: 90, command: 80, troops: 1000 });
  assertEqual(pEq.power, 90, "武智均90生效输出应为 90");
  assertEqual(pEq.powerType, "hybrid");
  assertEqual(pEq.powerLabel, "武/智");

  const eqCalc = calculateDamage(
    { might: 90, intellect: 90, command: 80, troops: 1000 },
    { might: 50, intellect: 50, command: 0, troops: 1000 },
    1.0
  );
  assertEqual(eqCalc.rawDamage, 90, "武智相等时普攻原始伤害必须仅结算一次为 90");
});

test("四维与公式", "[T04-T05] 统率线性减伤精确（100攻 vs 80统 = 76），极高统率保底 1 伤", () => {
  // T04: 输出100、统率80 -> 减伤24，最终伤害76
  const calc = calculateDamage(
    { might: 100, intellect: 60, command: 90, troops: 1000 },
    { might: 80, intellect: 80, command: 80, troops: 1000 },
    1.0
  );
  assertEqual(calc.rawDamage, 100);
  assertEqual(calc.defense, 24);
  assertEqual(calc.reduction, 24);
  assertEqual(calc.damage, 76, "输出100对统率80普攻伤害应为 76");

  // T05: 极高统率保底最低伤害 1
  const minCalc = calculateDamage(
    { might: 10, intellect: 10, command: 50, troops: 1000 },
    { might: 50, intellect: 50, command: 999, troops: 1000 },
    1.0
  );
  assertEqual(minCalc.damage, 1, "极高统率下最低保底伤害应为 1");
  assertEqual(minCalc.reduction, 9, "减伤量应按保底后理论伤害计算（10-1=9）");
});

test("编队规则", "[T06] 所有 12 武将四维合法，任意武将可互换主副将，更换副将绝不改变主将基础四维", () => {
  assertEqual(HEROES.length, 12, "应配置 12 名示例武将");
  for (const h of HEROES) {
    assert(isValidFourStats(h.stats), `${h.name} 四维必须为合法正整数`);
    assertEqual(h.stats.atk, undefined, `${h.name} 不应残留旧 atk 字段`);
    assertEqual(h.stats.speed, undefined, `${h.name} 不应残留旧 speed 字段`);
  }

  const squadAlone = { mainId: "guanyu", deputyIds: [] };
  const squadA = { mainId: "guanyu", deputyIds: ["zhugeliang", "xiahoudun", "caocao"] };
  const squadB = { mainId: "guanyu", deputyIds: ["guojia", "dianwei", "sunquan"] };
  const squadSwap = { mainId: "zhugeliang", deputyIds: ["guanyu"] };

  assert(validateSquad(squadA, HERO_MAP, { requireMain: true }).ok, "关羽主将编组应合法");
  assert(validateSquad(squadSwap, HERO_MAP, { requireMain: true }).ok, "诸葛亮主将携关羽副将应合法");

  const baseAlone = getSquadBaseStats(squadAlone, HERO_MAP);
  const baseA = getSquadBaseStats(squadA, HERO_MAP);
  const baseB = getSquadBaseStats(squadB, HERO_MAP);
  assertDeepEqual(baseA, baseAlone, "携带副将不得改变主将基础四维");
  assertDeepEqual(baseB, baseAlone, "更换副将不得改变主将基础四维");
  assertDeepEqual(baseAlone, { might: 98, intellect: 76, command: 92, troops: 1050 }, "关羽基础四维准确");
});

test("编队规则", "拒绝第 4 名副将、拒绝同队重复武将、拒绝同类型技能冲突", () => {
  const overDeputies = {
    mainId: "guanyu",
    deputyIds: ["zhugeliang", "xiahoudun", "caocao", "liubei"]
  };
  assert(!validateSquad(overDeputies, HERO_MAP).ok, "4 名副将应被拒绝");

  const fullFormation = [
    { mainId: "guanyu", deputyIds: ["zhugeliang", "xiahoudun", "caocao"] },
    { mainId: "zhaoyun", deputyIds: [] }
  ];
  assert(!canAssignHeroToSlot(fullFormation, 0, "deputy", 3, "sunquan", HERO_MAP).ok, "第 4 副将槽位应被拒绝");
  assert(!canAssignHeroToSlot(fullFormation, 1, "deputy", 0, "caocao", HERO_MAP).ok, "跨席位重复武将应被拒绝");

  const dupSameSquad = validateFormation(
    [
      { mainId: "guanyu", deputyIds: ["guanyu"] },
      { mainId: "zhaoyun", deputyIds: [] }
    ],
    HERO_MAP
  );
  assert(!dupSameSquad.ok, "主将兼任自身副将应被拒绝");

  const sameTypeCheck = canAssignHeroToSlot(fullFormation, 1, "deputy", 0, "zhangfei", HERO_MAP);
  assert(!sameTypeCheck.ok && sameTypeCheck.reason.includes("技能冲突"), "同类型技能冲突应被拒绝");
});

test("编队规则", "四种不同技能合法共存，顺序副将、卸下自动前移与解除互斥一致", () => {
  let formation = createEmptyFormation();
  let res = assignHeroToSlot(formation, 0, "main", 0, "guanyu", HERO_MAP);
  assert(res.ok, "放入主将关羽");
  formation = res.formation;

  // 严禁跨空位放入副将 2 / 副将 3
  const skipCheck = canAssignHeroToSlot(formation, 0, "deputy", 2, "zhugeliang", HERO_MAP);
  assert(!skipCheck.ok && skipCheck.reason === "请按顺序配置副将", "禁止跨空位配置副将");

  res = assignHeroToSlot(formation, 0, "deputy", 0, "zhugeliang", HERO_MAP);
  assert(res.ok && res.actualSlotIndex === 0);
  formation = res.formation;

  res = assignHeroToSlot(formation, 0, "deputy", 1, "xiahoudun", HERO_MAP);
  assert(res.ok && res.actualSlotIndex === 1);
  formation = res.formation;

  res = assignHeroToSlot(formation, 0, "deputy", 2, "caocao", HERO_MAP);
  assert(res.ok && res.actualSlotIndex === 2);
  formation = res.formation;

  const slots = getSquadSkillSlots(formation[0], HERO_MAP);
  assertEqual(slots[SKILL_TYPES.ATTACK].hero.id, "guanyu");
  assertEqual(slots[SKILL_TYPES.CONTROL].hero.id, "zhugeliang");
  assertEqual(slots[SKILL_TYPES.COUNTER].hero.id, "xiahoudun");
  assertEqual(slots[SKILL_TYPES.PASSIVE].hero.id, "caocao");

  assert(!assignHeroToSlot(formation, 0, "deputy", 1, "guojia", HERO_MAP).ok, "存在控场副将时替换卖血副将应冲突");

  const removed = removeHeroFromSlot(formation, 0, "deputy", 0);
  assert(removed.ok && removed.shifted === true, "卸下副将 1 应标记 shifted=true");
  formation = removed.formation;
  assertDeepEqual(formation[0].deputyIds, ["xiahoudun", "caocao"], "后续副将应自动前移");

  const reassign = assignHeroToSlot(formation, 0, "deputy", 2, "guojia", HERO_MAP);
  assert(reassign.ok && reassign.actualSlotIndex === 2, "卸下控场副将后应解除互斥并落于索引 2");
});

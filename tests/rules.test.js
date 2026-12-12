// 主副将编队规则、互斥与基础属性不变断言测试

import { HERO_MAP, SKILL_TYPES } from "../src/core/heroes.js";
import {
  assignHeroToSlot,
  canAssignHeroToSlot,
  createEmptyFormation,
  getSquadBaseStats,
  getSquadSkillSlots,
  removeHeroFromSlot,
  validateFormation,
  validateSquad
} from "../src/core/rules.js";
import { assert, assertDeepEqual, assertEqual, test } from "./runner.js";

test("编队规则", "任意武将既可任主将也可任副将，且副将不改变主将基础属性", () => {
  // 关羽任主将，诸葛亮/夏侯惇/曹操任副将
  const squadA = {
    mainId: "guanyu",
    deputyIds: ["zhugeliang", "xiahoudun", "caocao"]
  };
  // 诸葛亮任主将，关羽任副将
  const squadB = {
    mainId: "zhugeliang",
    deputyIds: ["guanyu"]
  };
  assert(validateSquad(squadA, HERO_MAP, { requireMain: true }).ok, "关羽主将编组应合法");
  assert(validateSquad(squadB, HERO_MAP, { requireMain: true }).ok, "诸葛亮主将携关羽副将应合法");

  const statsWithDeputies = getSquadBaseStats(squadA, HERO_MAP);
  const statsAlone = getSquadBaseStats({ mainId: "guanyu", deputyIds: [] }, HERO_MAP);
  assertDeepEqual(statsWithDeputies, statsAlone, "副将不得改变主将基础属性");
  assertDeepEqual(statsWithDeputies, { hp: 1000, atk: 100, speed: 100 }, "主将基础属性应严格等于自身数值");
});

test("编队规则", "拒绝第 4 名副将、拒绝同队重复武将、拒绝同类型技能冲突", () => {
  // 1) 拒绝第 4 名副将
  const overDeputies = {
    mainId: "guanyu",
    deputyIds: ["zhugeliang", "xiahoudun", "caocao", "liubei"]
  };
  assert(!validateSquad(overDeputies, HERO_MAP).ok, "4 名副将应被拒绝");

  const fullFormation = [
    { mainId: "guanyu", deputyIds: ["zhugeliang", "xiahoudun", "caocao"] },
    { mainId: "zhaoyun", deputyIds: [] }
  ];
  const fourthCheck = canAssignHeroToSlot(fullFormation, 0, "deputy", 3, "sunquan", HERO_MAP);
  assert(!fourthCheck.ok, "assign 第 4 副将槽位应被拒绝");

  // 2) 拒绝同队重复武将（跨席位 & 同席位）
  const dupAcross = canAssignHeroToSlot(fullFormation, 1, "deputy", 0, "caocao", HERO_MAP);
  assert(!dupAcross.ok, "跨席位重复武将应被拒绝");

  const dupSameSquad = validateFormation(
    [
      { mainId: "guanyu", deputyIds: ["guanyu"] },
      { mainId: "zhaoyun", deputyIds: [] }
    ],
    HERO_MAP
  );
  assert(!dupSameSquad.ok, "主将兼任自身副将应被拒绝");

  // 3) 拒绝同类型技能冲突（关羽攻击技 + 张飞攻击技）
  const sameTypeCheck = canAssignHeroToSlot(fullFormation, 1, "deputy", 0, "zhangfei", HERO_MAP);
  assert(!sameTypeCheck.ok, "赵云（攻击技）携带张飞（攻击技）应因类型冲突被拒绝");
  assert(sameTypeCheck.reason.includes("技能冲突"), "拒绝原因应明确指出技能冲突");
});

test("编队规则", "四种不同技能合法共存，卸下后正确解除互斥", () => {
  let formation = createEmptyFormation();
  let res = assignHeroToSlot(formation, 0, "main", 0, "guanyu", HERO_MAP);
  assert(res.ok, "放入主将关羽（攻击）");
  formation = res.formation;

  res = assignHeroToSlot(formation, 0, "deputy", 0, "zhugeliang", HERO_MAP);
  assert(res.ok, "放入副将诸葛亮（控场）");
  formation = res.formation;

  res = assignHeroToSlot(formation, 0, "deputy", 1, "xiahoudun", HERO_MAP);
  assert(res.ok, "放入副将夏侯惇（卖血）");
  formation = res.formation;

  res = assignHeroToSlot(formation, 0, "deputy", 2, "caocao", HERO_MAP);
  assert(res.ok, "放入副将曹操（被动）");
  formation = res.formation;

  const slots = getSquadSkillSlots(formation[0], HERO_MAP);
  assertEqual(slots[SKILL_TYPES.ATTACK].hero.id, "guanyu");
  assertEqual(slots[SKILL_TYPES.CONTROL].hero.id, "zhugeliang");
  assertEqual(slots[SKILL_TYPES.COUNTER].hero.id, "xiahoudun");
  assertEqual(slots[SKILL_TYPES.PASSIVE].hero.id, "caocao");

  // 此时尝试放入郭嘉（控场）到新位置或替换非控场位置应被拒
  const conflictBeforeRemove = assignHeroToSlot(formation, 0, "deputy", 1, "guojia", HERO_MAP);
  assert(!conflictBeforeRemove.ok, "存在诸葛亮时用郭嘉替换卖血副将应冲突");

  // 卸下诸葛亮（副将 0）后，郭嘉（控场）应可正常放入
  const removed = removeHeroFromSlot(formation, 0, "deputy", 0);
  assert(removed.ok, "卸下副将应成功");
  formation = removed.formation;

  const afterRemove = assignHeroToSlot(formation, 0, "deputy", 2, "guojia", HERO_MAP);
  assert(afterRemove.ok, "卸下控场副将后应解除控场互斥，允许放入郭嘉");
});

test("编队规则", "[T02] 副将严禁跨空位放入，卸下前位副将时自动前移且实际槽位一致", () => {
  let formation = [
    { mainId: "guanyu", deputyIds: [] },
    { mainId: "zhaoyun", deputyIds: [] }
  ];

  // 空副将时尝试跨空位放入副将 2 / 副将 3 必须被拒
  const skipTo3 = canAssignHeroToSlot(formation, 0, "deputy", 2, "zhugeliang", HERO_MAP);
  assert(!skipTo3.ok, "副将全空时直接放入副将 3 应被拒绝");
  assertEqual(skipTo3.reason, "请按顺序配置副将", "应明确提示按顺序配置副将");

  const skipAssign = assignHeroToSlot(formation, 0, "deputy", 1, "zhugeliang", HERO_MAP);
  assert(!skipAssign.ok, "副将全空时 assign 到副将 2 应被拒绝");

  // 依次放入副将 1（索引 0）与副将 2（索引 1）
  let res = assignHeroToSlot(formation, 0, "deputy", 0, "zhugeliang", HERO_MAP);
  assert(res.ok && res.actualSlotIndex === 0, "第 1 名副将应落在索引 0");
  formation = res.formation;

  res = assignHeroToSlot(formation, 0, "deputy", 1, "xiahoudun", HERO_MAP);
  assert(res.ok && res.actualSlotIndex === 1, "第 2 名副将应落在索引 1");
  formation = res.formation;

  // 卸下索引 0（诸葛亮），夏侯惇应前移至索引 0，并标记 shifted = true
  const rm = removeHeroFromSlot(formation, 0, "deputy", 0);
  assert(rm.ok, "卸下副将 1 应成功");
  assertEqual(rm.shifted, true, "卸下前位副将应标记 shifted=true");
  formation = rm.formation;
  assertDeepEqual(formation[0].deputyIds, ["xiahoudun"], "剩余副将应自动前移至索引 0");

  // 此时索引 2 仍为跨空位应被拒，索引 1 为下一个合法空位应成功且 actualSlotIndex === 1
  assert(!canAssignHeroToSlot(formation, 0, "deputy", 2, "zhouyu", HERO_MAP).ok, "前移后索引 2 仍为跨空位应被拒");
  const reassign = assignHeroToSlot(formation, 0, "deputy", 1, "zhouyu", HERO_MAP);
  assert(reassign.ok && reassign.actualSlotIndex === 1, "放入第一个可用空位索引 1 应成功且位置一致");
});

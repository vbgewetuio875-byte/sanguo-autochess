// 主副将编队规则、4/4/3/1 技能分类、新默认阵容、四维校验与统一状态伤害管线断言测试

import {
  DEFAULT_PLAYER_FORMATION,
  HEROES,
  HERO_MAP,
  PRESET_ENEMY_FORMATION,
  SKILL_TYPES
} from "../src/core/heroes.js";
import {
  assignHeroToSlot,
  calculateDamage,
  canAssignHeroToSlot,
  computeSafeSelfCost,
  createEmptyFormation,
  getEffectivePowerInfo,
  getSquadBaseStats,
  getSquadSkillSlots,
  isValidFourStats,
  removeHeroFromSlot,
  roundScaled,
  validateFormation,
  validateSquad
} from "../src/core/rules.js";
import { assert, assertDeepEqual, assertEqual, test } from "./runner.js";

test("四维与公式", "普攻武智取高（相等标武/智仅结算一次）、技能严格按指定属性、统率减伤与状态叠加保底", () => {
  const pMight = getEffectivePowerInfo({ might: 100, intellect: 60, command: 80, troops: 1000 });
  assertEqual(pMight.power, 100);
  assertEqual(pMight.powerType, "might");

  const pInt = getEffectivePowerInfo({ might: 60, intellect: 100, command: 80, troops: 1000 });
  assertEqual(pInt.power, 100);
  assertEqual(pInt.powerType, "intellect");

  const pEq = getEffectivePowerInfo({ might: 90, intellect: 90, command: 80, troops: 1000 });
  assertEqual(pEq.power, 90);
  assertEqual(pEq.powerType, "hybrid");
  assertEqual(pEq.powerLabel, "武/智");

  // 技能指定属性：即使智力 100 > 武力 40，指定 might 必须只取 40
  const specMight = calculateDamage(
    { might: 40, intellect: 100, command: 80, troops: 1000 },
    { might: 50, intellect: 50, command: 0, troops: 1000 },
    2.0,
    { statKey: "might" }
  );
  assertEqual(specMight.effectivePower, 40, "指定武力计算不得取更高的智力");
  assertEqual(specMight.rawDamage, 80);

  // 完整伤害管线：原始100 + 增伤50 - 降伤20 = 130 -> 统率80减24 = 106 -> 受击减免30 = 76
  const fullPipe = calculateDamage(
    { might: 100, intellect: 60, command: 90, troops: 1000 },
    { might: 80, intellect: 80, command: 80, troops: 1000 },
    1.0,
    { dealBonus: 50, dealPenalty: 20, takenReduction: 30 }
  );
  assertEqual(fullPipe.afterDealMods, 130);
  assertEqual(fullPipe.defense, 24);
  assertEqual(fullPipe.damage, 76);

  // 增减相抵且极高减免保底 1 伤
  const floorCalc = calculateDamage(
    { might: 50, intellect: 50, command: 50, troops: 1000 },
    { might: 50, intellect: 50, command: 300, troops: 1000 },
    1.0,
    { dealBonus: 20, dealPenalty: 200, takenReduction: 300 }
  );
  assertEqual(floorCalc.afterDealMods, 0, "增减伤后应非负截断为 0");
  assertEqual(floorCalc.damage, 1, "保底最低伤害必须为 1");

  // 自损兵力安全下限：1 兵时自损为 0，绝不致死
  assertEqual(computeSafeSelfCost(1, 1000, 0.04), 0, "1 兵时禁止自损");
  assertEqual(computeSafeSelfCost(20, 1000, 0.04), 19, "自损最多扣至保留 1 兵");
  assertEqual(computeSafeSelfCost(1000, 1000, 0.04), 40, "满兵 4% 自损应为 40");

  // [P1-01] 整数百分比精确舍入，消除 IEEE-754 浮点误差
  assertEqual(roundScaled(90, 1.15), 104, "90 × 1.15 精确舍入必须为 104（避免浮点 103.4999→103）");
  assertEqual(roundScaled(85, 2.3), 196, "85 × 2.30 精确舍入必须为 196（避免浮点 195.4999→195）");
});

test("编队规则", "技能分布严格为 攻击4/控场4/卖血3/被动1，新默认双方 2v2 编队完全合法且副将零属性加成", () => {
  assertEqual(HEROES.length, 12);
  const counts = { attack: 0, control: 0, counter: 0, passive: 0 };
  for (const h of HEROES) {
    assert(isValidFourStats(h.stats), `${h.name} 四维必须合法`);
    counts[h.skill.type] += 1;
  }
  assertDeepEqual(counts, { attack: 4, control: 4, counter: 3, passive: 1 }, "12 武将类型分布必须为 4/4/3/1");

  assert(validateFormation(DEFAULT_PLAYER_FORMATION, HERO_MAP, { requireMain: true }).ok, "新默认我方编队必须合法");
  assert(validateFormation(PRESET_ENEMY_FORMATION, HERO_MAP, { requireMain: true }).ok, "新预设敌方编队必须合法");

  // 副将零基础属性加成
  const baseAlone = getSquadBaseStats({ mainId: "guanyu", deputyIds: [] }, HERO_MAP);
  const baseWithDeputies = getSquadBaseStats(DEFAULT_PLAYER_FORMATION[0], HERO_MAP);
  assertDeepEqual(baseWithDeputies, baseAlone, "副将绝不提供任何基础属性加成");
});

test("编队规则", "四类技能互斥（攻/控/卖/被）、顺序副将、卸下前移与禁止第4副将/重复上阵", () => {
  let formation = createEmptyFormation();
  let res = assignHeroToSlot(formation, 0, "main", 0, "guanyu", HERO_MAP); // attack
  assert(res.ok);
  formation = res.formation;

  // 禁止跨空位放副将
  const skip = canAssignHeroToSlot(formation, 0, "deputy", 2, "zhaoyun", HERO_MAP);
  assert(!skip.ok && skip.reason === "请按顺序配置副将");

  // 诸葛亮现为攻击技，与关羽冲突
  const conflict = canAssignHeroToSlot(formation, 0, "deputy", 0, "zhugeliang", HERO_MAP);
  assert(!conflict.ok && conflict.reason.includes("技能冲突"), "关羽(攻)与诸葛亮(攻)应冲突");

  // 按顺序装配 赵云(控)、夏侯惇(卖)、孙权(被)
  res = assignHeroToSlot(formation, 0, "deputy", 0, "zhaoyun", HERO_MAP);
  assert(res.ok && res.actualSlotIndex === 0);
  formation = res.formation;
  res = assignHeroToSlot(formation, 0, "deputy", 1, "xiahoudun", HERO_MAP);
  assert(res.ok && res.actualSlotIndex === 1);
  formation = res.formation;
  res = assignHeroToSlot(formation, 0, "deputy", 2, "sunquan", HERO_MAP);
  assert(res.ok && res.actualSlotIndex === 2);
  formation = res.formation;

  // 拒绝第 4 副将 & 跨席位重复武将
  assert(!canAssignHeroToSlot(formation, 0, "deputy", 3, "liubei", HERO_MAP).ok);
  assert(!canAssignHeroToSlot(formation, 1, "main", 0, "sunquan", HERO_MAP).ok);

  const slots = getSquadSkillSlots(formation[0], HERO_MAP);
  assertEqual(slots[SKILL_TYPES.ATTACK].hero.id, "guanyu");
  assertEqual(slots[SKILL_TYPES.CONTROL].hero.id, "zhaoyun");
  assertEqual(slots[SKILL_TYPES.COUNTER].hero.id, "xiahoudun");
  assertEqual(slots[SKILL_TYPES.PASSIVE].hero.id, "sunquan");

  // 卸下副将 1（赵云）后自动前移并解除控场互斥，可放入周瑜(控)
  const rm = removeHeroFromSlot(formation, 0, "deputy", 0);
  assert(rm.ok && rm.shifted === true);
  formation = rm.formation;
  assertDeepEqual(formation[0].deputyIds, ["xiahoudun", "sunquan"]);

  const afterRm = assignHeroToSlot(formation, 0, "deputy", 2, "zhouyu", HERO_MAP);
  assert(afterRm.ok && afterRm.actualSlotIndex === 2, "卸下控场副将后应允许放入周瑜");
});

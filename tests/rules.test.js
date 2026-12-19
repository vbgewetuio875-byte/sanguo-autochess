// 主副将 3v3+后备编队规则、5/5/3/1 技能分类、新默认阵容、四维校验与统一状态伤害管线断言测试

import {
  DEFAULT_PLAYER_FORMATION,
  HEROES,
  HERO_MAP,
  PRESET_ENEMY_FORMATION,
  SKILL_TYPES
} from "../src/core/heroes.js";
import {
  MAX_DEPUTIES,
  MAX_RESERVES,
  MAX_STARTERS,
  assignHeroToSlot,
  calculateDamage,
  canAssignHeroToSlot,
  computeSafeSelfCost,
  createEmptyFormation,
  createEmptySquad,
  getEffectivePowerInfo,
  getSquadBaseStats,
  getSquadSkillSlots,
  isValidFourStats,
  removeHeroFromSlot,
  roundScaled,
  swapReserveOrder,
  validateFormation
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

test("编队规则", "技能分布严格为 攻击12/控场15/卖血7/被动4，新默认双方 3+2 编队完全合法且副将零属性加成", () => {
  assertEqual(HEROES.length, 52);
  assertEqual(MAX_STARTERS, 3);
  assertEqual(MAX_RESERVES, 3);
  assertEqual(MAX_DEPUTIES, 3);

  const counts = { attack: 0, control: 0, counter: 0, passive: 0 };
  for (const h of HEROES) {
    assert(isValidFourStats(h.stats), `${h.name} 四维必须合法`);
    counts[h.skill.type] += 1;
  }
  assertDeepEqual(counts, { attack: 16, control: 20, counter: 10, passive: 6 }, "52 武将类型分布必须为 16/20/10/6");

  assert(
    validateFormation(DEFAULT_PLAYER_FORMATION, HERO_MAP, { requireAtLeastOneStarter: true }).ok,
    "新默认我方 3+2 编队必须合法"
  );
  assert(
    validateFormation(PRESET_ENEMY_FORMATION, HERO_MAP, { requireAtLeastOneStarter: true }).ok,
    "新预设敌方 3+2 编队必须合法"
  );
  assertEqual(DEFAULT_PLAYER_FORMATION.starters.length, 3);
  assertEqual(DEFAULT_PLAYER_FORMATION.reserves.length, 2);
  assertEqual(PRESET_ENEMY_FORMATION.starters.length, 3);
  assertEqual(PRESET_ENEMY_FORMATION.reserves.length, 2);

  // 副将零基础属性加成
  const baseAlone = getSquadBaseStats({ mainId: "guanyu", deputyIds: [] }, HERO_MAP);
  const baseWithDeputies = getSquadBaseStats(DEFAULT_PLAYER_FORMATION.starters[0], HERO_MAP);
  assertDeepEqual(baseWithDeputies, baseAlone, "副将绝不提供任何基础属性加成");
});

test("编队规则", "四类技能互斥（攻/控/卖/被）、顺序副将、卸下前移与禁止第4副将/重复上阵", () => {
  let formation = createEmptyFormation();
  let res = assignHeroToSlot(formation, "starters", 0, "main", 0, "guanyu", HERO_MAP); // attack
  assert(res.ok);
  formation = res.formation;

  // 禁止跨空位放副将
  const skip = canAssignHeroToSlot(formation, "starters", 0, "deputy", 2, "zhaoyun", HERO_MAP);
  assert(!skip.ok && skip.reason === "请按顺序配置副将");

  // 诸葛亮现为攻击技，与关羽冲突
  const conflict = canAssignHeroToSlot(formation, "starters", 0, "deputy", 0, "zhugeliang", HERO_MAP);
  assert(!conflict.ok && conflict.reason.includes("技能冲突"), "关羽(攻)与诸葛亮(攻)应冲突");

  // 按顺序装配 赵云(控)、夏侯惇(卖)、孙权(被)
  res = assignHeroToSlot(formation, "starters", 0, "deputy", 0, "zhaoyun", HERO_MAP);
  assert(res.ok && res.actualSlotIndex === 0);
  formation = res.formation;
  res = assignHeroToSlot(formation, "starters", 0, "deputy", 1, "xiahoudun", HERO_MAP);
  assert(res.ok && res.actualSlotIndex === 1);
  formation = res.formation;
  res = assignHeroToSlot(formation, "starters", 0, "deputy", 2, "sunquan", HERO_MAP);
  assert(res.ok && res.actualSlotIndex === 2);
  formation = res.formation;

  // 拒绝第 4 副将 & 跨席位重复武将
  assert(!canAssignHeroToSlot(formation, "starters", 0, "deputy", 3, "liubei", HERO_MAP).ok);
  assert(!canAssignHeroToSlot(formation, "starters", 1, "main", 0, "sunquan", HERO_MAP).ok);

  const slots = getSquadSkillSlots(formation.starters[0], HERO_MAP);
  assertEqual(slots[SKILL_TYPES.ATTACK].hero.id, "guanyu");
  assertEqual(slots[SKILL_TYPES.CONTROL].hero.id, "zhaoyun");
  assertEqual(slots[SKILL_TYPES.COUNTER].hero.id, "xiahoudun");
  assertEqual(slots[SKILL_TYPES.PASSIVE].hero.id, "sunquan");

  // 卸下副将 1（赵云）后自动前移并解除控场互斥，可放入周瑜(控)
  const rm = removeHeroFromSlot(formation, "starters", 0, "deputy", 0);
  assert(rm.ok && rm.shifted === true);
  formation = rm.formation;
  assertDeepEqual(formation.starters[0].deputyIds, ["xiahoudun", "sunquan"]);

  const afterRm = assignHeroToSlot(formation, "starters", 0, "deputy", 2, "zhouyu", HERO_MAP);
  assert(afterRm.ok && afterRm.actualSlotIndex === 2, "卸下控场副将后应允许放入周瑜");
});

test("MVP-1.4 编队专项", "[专项#02] 空首发拦截、超限后备拦截、跨区重复/技能冲突/空席副将拦截与后备排序调整", () => {
  // 1) 空首发即使有后备也不允许开战
  const onlyReserve = {
    starters: [createEmptySquad(), createEmptySquad(), createEmptySquad()],
    reserves: [{ mainId: "guanyu", deputyIds: [] }]
  };
  const noStarterBattle = validateFormation(onlyReserve, HERO_MAP, { requireAtLeastOneStarter: true });
  assert(!noStarterBattle.ok && noStarterBattle.errors.some((e) => e.includes("至少需要配置 1 名首发主将")), "仅配置后备不得开战");

  // 2) 超限后备（4 名后备 > MAX_RESERVES=3）拦截
  const tooManyReserves = {
    starters: [{ mainId: "guanyu", deputyIds: [] }, createEmptySquad(), createEmptySquad()],
    reserves: [
      { mainId: "zhangfei", deputyIds: [] },
      { mainId: "dianwei", deputyIds: [] },
      { mainId: "zhaoyun", deputyIds: [] },
      { mainId: "liubei", deputyIds: [] }
    ]
  };
  const overRes = validateFormation(tooManyReserves, HERO_MAP, { requireAtLeastOneStarter: true });
  assert(!overRes.ok && overRes.errors.some((e) => e.includes("后备武将最多配置 3 名")), "超过 3 名后备必须拦截");

  // 3) 跨区（首发与后备）重复武将拦截
  const crossDup = {
    starters: [{ mainId: "guanyu", deputyIds: ["zhaoyun"] }, createEmptySquad(), createEmptySquad()],
    reserves: [{ mainId: "zhangfei", deputyIds: ["zhaoyun"] }]
  };
  const crossDupCheck = validateFormation(crossDup, HERO_MAP, { requireAtLeastOneStarter: true });
  assert(!crossDupCheck.ok && crossDupCheck.errors.some((e) => e.includes("不可重复")), "首发与后备跨区重复武将必须拦截");

  // 4) 空首发席位不得携带副将
  const ghostDeputy = {
    starters: [{ mainId: null, deputyIds: ["zhaoyun"] }, { mainId: "guanyu", deputyIds: [] }, createEmptySquad()],
    reserves: []
  };
  const ghostCheck = validateFormation(ghostDeputy, HERO_MAP, { requireAtLeastOneStarter: true });
  assert(!ghostCheck.ok && ghostCheck.errors.some((e) => e.includes("空席位不得携带副将")), "空席携带副将必须拦截");

  // 5) 后备必须顺序配置、交换顺序、移除前移、以及卸下首发主将同步清空副将
  let form = createEmptyFormation();
  form = assignHeroToSlot(form, "starters", 0, "main", 0, "guanyu", HERO_MAP).formation;
  form = assignHeroToSlot(form, "starters", 0, "deputy", 0, "zhaoyun", HERO_MAP).formation;

  // 禁止跳过后备 1 直接配置后备 2
  const skipReserve = canAssignHeroToSlot(form, "reserves", 1, "main", 0, "zhangfei", HERO_MAP);
  assert(!skipReserve.ok && skipReserve.reason.includes("按顺序"), "后备必须按顺序配置");

  // 禁止首发已有武将再次放入后备
  const dupToReserve = canAssignHeroToSlot(form, "reserves", 0, "main", 0, "zhaoyun", HERO_MAP);
  assert(!dupToReserve.ok && dupToReserve.reason.includes("同队不可重复"), "首发已有武将不得放入后备");

  // 正常添加后备 1(张飞)、后备 2(典韦)，交换顺序后应为 [典韦, 张飞]
  form = assignHeroToSlot(form, "reserves", 0, "main", 0, "zhangfei", HERO_MAP).formation;
  form = assignHeroToSlot(form, "reserves", 1, "main", 0, "dianwei", HERO_MAP).formation;
  assertEqual(form.reserves.length, 2);

  // 禁止在后备 1 放置与张飞同为攻击技的诸葛亮
  const resConflict = canAssignHeroToSlot(form, "reserves", 0, "deputy", 0, "zhugeliang", HERO_MAP);
  assert(!resConflict.ok && resConflict.reason.includes("技能冲突"), "后备席内同类型技能必须拦截");

  const swapped = swapReserveOrder(form, 0, 1);
  assert(swapped.ok);
  assertEqual(swapped.formation.reserves[0].mainId, "dianwei");
  assertEqual(swapped.formation.reserves[1].mainId, "zhangfei");
  assert(!swapReserveOrder(form, 0, 0).ok, "相同索引交换应拒绝");
  assert(!swapReserveOrder(form, 0, 2).ok, "越界索引交换应拒绝");

  // 移除后备 1（典韦）后，后备 2（张飞）自动前移为后备 1
  const rmReserve = removeHeroFromSlot(swapped.formation, "reserves", 0, "main", 0);
  assert(rmReserve.ok && rmReserve.shifted === true);
  assertEqual(rmReserve.formation.reserves.length, 1);
  assertEqual(rmReserve.formation.reserves[0].mainId, "zhangfei");

  // 卸下首发 1 主将时一并清空该席副将（不留孤立副将）
  const rmStarterMain = removeHeroFromSlot(rmReserve.formation, "starters", 0, "main", 0);
  assert(rmStarterMain.ok && rmStarterMain.clearedDeputies === true);
  assertEqual(rmStarterMain.formation.starters[0].mainId, null);
  assertDeepEqual(rmStarterMain.formation.starters[0].deputyIds, []);
});

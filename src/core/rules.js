// 编队规则常量、四维校验、武智取高与统一一次性状态/统率伤害管线（纯逻辑，零 DOM 依赖）

import {
  HERO_MAP,
  SKILL_TYPES,
  SKILL_TYPE_META,
  SKILL_TYPE_ORDER,
  getHeroById
} from "./heroes.js";

export const SQUAD_COUNT = 2;
export const MAX_DEPUTIES = 3;
export const MAX_ROUNDS = 50;
export const COMMAND_DEFENSE_PCT = 30;
export const STATUS_CAP = 300;

/**
 * 精确整数百分比四舍五入，消除 JS 二进制浮点误差（如 90*1.15=103.49999999999999 → 104）。
 */
export function roundScaled(baseValue, ratio) {
  if (!Number.isFinite(baseValue) || !Number.isFinite(ratio) || baseValue <= 0 || ratio <= 0) {
    return 0;
  }
  const pct = Math.round(ratio * 100);
  return Math.floor((baseValue * pct + 50) / 100);
}

export function computeCommandDefense(command) {
  if (!Number.isFinite(command) || command <= 0) return 0;
  return Math.floor((command * COMMAND_DEFENSE_PCT) / 100);
}

export const STAT_LABELS = Object.freeze({
  might: "武力",
  intellect: "智力",
  command: "统率",
  hybrid: "武/智"
});

export function isValidFourStats(stats) {
  if (!stats || typeof stats !== "object") return false;
  return (
    Number.isInteger(stats.might) &&
    stats.might > 0 &&
    Number.isInteger(stats.intellect) &&
    stats.intellect > 0 &&
    Number.isInteger(stats.command) &&
    stats.command > 0 &&
    Number.isInteger(stats.troops) &&
    stats.troops > 0
  );
}

/**
 * 普攻：武力与智力只结算较高一方，严禁相加、平均或双重加成。
 */
export function getEffectivePowerInfo(stats) {
  const might = stats.might;
  const intellect = stats.intellect;
  if (might > intellect) {
    return { power: might, powerType: "might", powerLabel: "武力" };
  }
  if (intellect > might) {
    return { power: intellect, powerType: "intellect", powerLabel: "智力" };
  }
  return { power: might, powerType: "hybrid", powerLabel: "武/智" };
}

/**
 * 获取技能指定的单一计算属性，禁止自动取武智较高项。
 */
export function getSpecifiedStatInfo(stats, statKey) {
  if (statKey === "might") {
    return { power: stats.might, powerType: "might", powerLabel: "武力" };
  }
  if (statKey === "intellect") {
    return { power: stats.intellect, powerType: "intellect", powerLabel: "智力" };
  }
  if (statKey === "command") {
    return { power: stats.command, powerType: "command", powerLabel: "统率" };
  }
  return getEffectivePowerInfo(stats);
}

/**
 * 计算自损兵力安全值：至少保留 1 兵，绝不致死（采用精确整数百分比舍入）。
 */
export function computeSafeSelfCost(hp, maxHp, ratio) {
  if (hp <= 1 || maxHp <= 0 || ratio <= 0) return 0;
  return Math.max(0, Math.min(hp - 1, roundScaled(maxHp, ratio)));
}

/**
 * 统一伤害管线（严格按 Codex MVP-1.3 顺序，全程整数精确计算）：
 * 原始伤害 → +nextDealBonus → -nextDealPenalty → 非负截断
 * → 统率减伤一次 → -nextTakenReduction → 最低保底 1 伤
 */
export function calculateDamage(attackerStats, defenderStats, multiplier = 1, options = {}) {
  const {
    statKey = null,
    dealBonus = 0,
    dealPenalty = 0,
    takenReduction = 0
  } = options;

  const powerInfo = statKey
    ? getSpecifiedStatInfo(attackerStats, statKey)
    : getEffectivePowerInfo(attackerStats);

  const rawDamage = Math.max(1, roundScaled(powerInfo.power, multiplier));
  const safeDealBonus = Math.max(0, Math.round(dealBonus));
  const safeDealPenalty = Math.max(0, Math.round(dealPenalty));
  const safeTakenReduction = Math.max(0, Math.round(takenReduction));

  const afterDealMods = Math.max(0, rawDamage + safeDealBonus - safeDealPenalty);
  const defense = computeCommandDefense(defenderStats.command);
  const afterCommand = Math.max(0, afterDealMods - defense);
  const damage = Math.max(1, afterCommand - safeTakenReduction);

  // 统率实际减伤口径：不含保底和溢出，兼容旧字段 reduction
  const commandReduction = Math.max(0, afterDealMods - Math.max(1, afterCommand));
  const totalReduction = Math.max(0, afterDealMods - damage);

  return {
    effectivePower: powerInfo.power,
    powerType: powerInfo.powerType,
    powerLabel: powerInfo.powerLabel,
    rawDamage,
    dealBonus: safeDealBonus,
    dealPenalty: safeDealPenalty,
    afterDealMods,
    command: defenderStats.command,
    defense,
    commandReduction,
    takenReduction: safeTakenReduction,
    reduction: commandReduction,
    totalReduction,
    damage
  };
}

export function createEmptyFormation() {
  return Array.from({ length: SQUAD_COUNT }, () => ({
    mainId: null,
    deputyIds: []
  }));
}

export function cloneFormation(formation) {
  if (!Array.isArray(formation)) return createEmptyFormation();
  return formation.map((squad) => ({
    mainId: squad && typeof squad.mainId === "string" ? squad.mainId : null,
    deputyIds: Array.isArray(squad?.deputyIds)
      ? squad.deputyIds.filter((id) => typeof id === "string" && id.length > 0)
      : []
  }));
}

export function getSquadMemberIds(squad) {
  const ids = [];
  if (squad && typeof squad.mainId === "string" && squad.mainId.length > 0) {
    ids.push(squad.mainId);
  }
  if (squad && Array.isArray(squad.deputyIds)) {
    for (const id of squad.deputyIds) {
      if (typeof id === "string" && id.length > 0) {
        ids.push(id);
      }
    }
  }
  return ids;
}

export function getTeamUsedHeroIds(formation) {
  const used = new Set();
  if (!Array.isArray(formation)) return used;
  for (const squad of formation) {
    for (const id of getSquadMemberIds(squad)) {
      used.add(id);
    }
  }
  return used;
}

/**
 * 副将不提供任何基础属性加成：主将基础四维严格只取主将自身数据。
 */
export function getSquadBaseStats(squad, heroMap = HERO_MAP) {
  const mainHero = getHeroById(squad?.mainId, heroMap);
  if (!mainHero || !isValidFourStats(mainHero.stats)) return null;
  return {
    might: mainHero.stats.might,
    intellect: mainHero.stats.intellect,
    command: mainHero.stats.command,
    troops: mainHero.stats.troops
  };
}

export function getSquadSkillSlots(squad, heroMap = HERO_MAP) {
  const slots = {
    [SKILL_TYPES.ATTACK]: null,
    [SKILL_TYPES.CONTROL]: null,
    [SKILL_TYPES.COUNTER]: null,
    [SKILL_TYPES.PASSIVE]: null
  };
  if (!squad || typeof squad !== "object") return slots;

  const entries = [];
  if (typeof squad.mainId === "string") {
    const mainHero = getHeroById(squad.mainId, heroMap);
    if (mainHero) entries.push({ hero: mainHero, isMain: true });
  }
  if (Array.isArray(squad.deputyIds)) {
    for (const deputyId of squad.deputyIds) {
      const deputyHero = getHeroById(deputyId, heroMap);
      if (deputyHero) entries.push({ hero: deputyHero, isMain: false });
    }
  }

  for (const entry of entries) {
    const type = entry.hero.skill.type;
    if (!slots[type]) {
      slots[type] = {
        hero: entry.hero,
        skill: entry.hero.skill,
        isMain: entry.isMain
      };
    }
  }
  return slots;
}

export function validateSquad(squad, heroMap = HERO_MAP, options = {}) {
  const { requireMain = false } = options;
  const errors = [];

  if (!squad || typeof squad !== "object" || Array.isArray(squad)) {
    return { ok: false, errors: ["编组数据格式无效"] };
  }

  if (squad.mainId !== null && squad.mainId !== undefined && typeof squad.mainId !== "string") {
    errors.push("主将 ID 类型无效");
  }

  if (!Array.isArray(squad.deputyIds)) {
    errors.push("副将列表必须为数组");
    return { ok: false, errors };
  }

  const deputyIds = squad.deputyIds;
  if (deputyIds.length > MAX_DEPUTIES) {
    errors.push(`每名主将最多携带 ${MAX_DEPUTIES} 名副将`);
  }

  if (requireMain && (!squad.mainId || typeof squad.mainId !== "string")) {
    errors.push("该席位尚未配置主将");
  }

  const seenHeroes = new Set();
  const seenSkillTypes = new Map();

  const checkHero = (heroId, label) => {
    if (typeof heroId !== "string" || heroId.length === 0) {
      errors.push(`${label}武将 ID 类型无效`);
      return;
    }
    const hero = getHeroById(heroId, heroMap);
    if (!hero) {
      errors.push(`${label}武将 ID 无效：${heroId}`);
      return;
    }
    if (!isValidFourStats(hero.stats)) {
      errors.push(`${label}武将四维属性非法：${hero.name}`);
      return;
    }
    if (seenHeroes.has(hero.id)) {
      errors.push(`同一编组内武将重复：${hero.name}`);
      return;
    }
    seenHeroes.add(hero.id);

    const skillType = hero.skill.type;
    if (!SKILL_TYPE_ORDER.includes(skillType)) {
      errors.push(`未知技能类型：${skillType}`);
      return;
    }
    if (seenSkillTypes.has(skillType)) {
      const prevHero = seenSkillTypes.get(skillType);
      const typeName = SKILL_TYPE_META[skillType]?.name || skillType;
      errors.push(
        `技能类型冲突：${hero.name}与${prevHero.name}同为${typeName}`
      );
      return;
    }
    seenSkillTypes.set(skillType, hero);
  };

  if (typeof squad.mainId === "string" && squad.mainId.length > 0) {
    checkHero(squad.mainId, "主将");
  }
  for (let i = 0; i < deputyIds.length; i += 1) {
    checkHero(deputyIds[i], `副将${i + 1}`);
  }

  return { ok: errors.length === 0, errors };
}

export function validateFormation(formation, heroMap = HERO_MAP, options = {}) {
  const { requireMain = false } = options;
  const errors = [];

  if (!Array.isArray(formation) || formation.length !== SQUAD_COUNT) {
    return {
      ok: false,
      errors: [`编队必须包含 ${SQUAD_COUNT} 组主副将席位`]
    };
  }

  const teamSeen = new Map();
  for (let i = 0; i < formation.length; i += 1) {
    const squad = formation[i];
    const squadResult = validateSquad(squad, heroMap, { requireMain });
    if (!squadResult.ok) {
      for (const err of squadResult.errors) {
        errors.push(`第 ${i + 1} 席：${err}`);
      }
      continue;
    }

    for (const heroId of getSquadMemberIds(squad)) {
      const hero = getHeroById(heroId, heroMap);
      if (!hero) continue;
      if (teamSeen.has(heroId)) {
        errors.push(
          `同队武将不可重复上阵：${hero.name}（已存在于第 ${teamSeen.get(heroId) + 1} 席）`
        );
      } else {
        teamSeen.set(heroId, i);
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

export function canAssignHeroToSlot(
  formation,
  squadIndex,
  role,
  slotIndex,
  heroId,
  heroMap = HERO_MAP
) {
  const hero = getHeroById(heroId, heroMap);
  if (!hero) {
    return { ok: false, reason: "武将不存在" };
  }
  if (!isValidFourStats(hero.stats)) {
    return { ok: false, reason: "武将四维属性非法" };
  }
  if (
    !Array.isArray(formation) ||
    !Number.isInteger(squadIndex) ||
    squadIndex < 0 ||
    squadIndex >= formation.length
  ) {
    return { ok: false, reason: "席位索引无效" };
  }
  if (role !== "main" && role !== "deputy") {
    return { ok: false, reason: "位置类型无效" };
  }

  const next = cloneFormation(formation);
  const targetSquad = next[squadIndex];

  if (role === "main") {
    if (targetSquad.mainId === heroId) {
      return { ok: false, reason: "该武将已是当前席位主将" };
    }
    targetSquad.mainId = null;
  } else {
    if (!Number.isInteger(slotIndex) || slotIndex < 0) {
      return { ok: false, reason: "副将槽位无效" };
    }
    if (slotIndex >= MAX_DEPUTIES) {
      return { ok: false, reason: `最多只能携带 ${MAX_DEPUTIES} 名副将` };
    }
    if (slotIndex > targetSquad.deputyIds.length) {
      return { ok: false, reason: "请按顺序配置副将" };
    }
    if (slotIndex < targetSquad.deputyIds.length) {
      if (targetSquad.deputyIds[slotIndex] === heroId) {
        return { ok: false, reason: "该武将已在此副将槽位" };
      }
      targetSquad.deputyIds.splice(slotIndex, 1);
    } else if (targetSquad.deputyIds.length >= MAX_DEPUTIES) {
      return { ok: false, reason: `最多只能携带 ${MAX_DEPUTIES} 名副将` };
    }
  }

  for (let i = 0; i < next.length; i += 1) {
    const members = getSquadMemberIds(next[i]);
    if (members.includes(heroId)) {
      const where = i === squadIndex ? "当前席位" : `第 ${i + 1} 席`;
      return { ok: false, reason: `同队不可重复：${hero.name}已在${where}` };
    }
  }

  const skillType = hero.skill.type;
  const typeName = SKILL_TYPE_META[skillType]?.name || skillType;
  for (const existingId of getSquadMemberIds(targetSquad)) {
    const existingHero = getHeroById(existingId, heroMap);
    if (existingHero && existingHero.skill.type === skillType) {
      return {
        ok: false,
        reason: `技能冲突：与${existingHero.name}同为【${typeName}】`
      };
    }
  }

  return { ok: true, reason: "" };
}

export function assignHeroToSlot(
  formation,
  squadIndex,
  role,
  slotIndex,
  heroId,
  heroMap = HERO_MAP
) {
  const check = canAssignHeroToSlot(
    formation,
    squadIndex,
    role,
    slotIndex,
    heroId,
    heroMap
  );
  if (!check.ok) {
    return {
      ok: false,
      reason: check.reason,
      actualSlotIndex: -1,
      formation: cloneFormation(formation)
    };
  }

  const next = cloneFormation(formation);
  const squad = next[squadIndex];
  let actualSlotIndex = 0;

  if (role === "main") {
    squad.mainId = heroId;
    actualSlotIndex = 0;
  } else if (slotIndex < squad.deputyIds.length) {
    squad.deputyIds[slotIndex] = heroId;
    actualSlotIndex = slotIndex;
  } else {
    squad.deputyIds.push(heroId);
    actualSlotIndex = squad.deputyIds.length - 1;
  }

  const finalCheck = validateFormation(next, heroMap, { requireMain: false });
  if (!finalCheck.ok) {
    return {
      ok: false,
      reason: finalCheck.errors[0] || "编队校验失败",
      actualSlotIndex: -1,
      formation: cloneFormation(formation)
    };
  }

  return { ok: true, reason: "", actualSlotIndex, formation: next };
}

export function removeHeroFromSlot(formation, squadIndex, role, slotIndex = 0) {
  const next = cloneFormation(formation);
  if (!Number.isInteger(squadIndex) || squadIndex < 0 || squadIndex >= next.length) {
    return { ok: false, reason: "席位索引无效", shifted: false, formation: next };
  }
  const squad = next[squadIndex];
  if (role === "main") {
    squad.mainId = null;
    return { ok: true, reason: "", shifted: false, formation: next };
  }
  if (role === "deputy") {
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= squad.deputyIds.length) {
      return { ok: false, reason: "副将槽位为空", shifted: false, formation: next };
    }
    const shifted = slotIndex < squad.deputyIds.length - 1;
    squad.deputyIds.splice(slotIndex, 1);
    return { ok: true, reason: "", shifted, formation: next };
  }
  return { ok: false, reason: "位置类型无效", shifted: false, formation: next };
}

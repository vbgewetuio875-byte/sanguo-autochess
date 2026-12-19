// 3v3 首发+后备编队规则、四维校验、武智取高与统一一次性状态/统率伤害管线（纯逻辑，零 DOM 依赖）

import {
  HERO_MAP,
  SKILL_TYPES,
  SKILL_TYPE_META,
  SKILL_TYPE_ORDER,
  getHeroById
} from "./heroes.js";

export const MAX_STARTERS = 3;
export const MAX_RESERVES = 3;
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

export function computeSafeSelfCost(hp, maxHp, ratio) {
  if (hp <= 1 || maxHp <= 0 || ratio <= 0) return 0;
  return Math.max(0, Math.min(hp - 1, roundScaled(maxHp, ratio)));
}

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
  const defense = Math.floor(computeCommandDefense(defenderStats.command) / (options.defenseDivisor ?? 1));
  const afterCommand = Math.max(0, afterDealMods - defense);
  const damage = Math.max(1, afterCommand - safeTakenReduction);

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

// ===== 3 首发 + 0~3 后备编队结构工具 =====

export function createEmptySquad() {
  return { mainId: null, deputyIds: [] };
}

export function createEmptyFormation() {
  return {
    starters: Array.from({ length: MAX_STARTERS }, () => createEmptySquad()),
    reserves: []
  };
}

function cloneSquad(squad) {
  return {
    mainId: squad && typeof squad.mainId === "string" && squad.mainId.length > 0 ? squad.mainId : null,
    deputyIds: Array.isArray(squad?.deputyIds)
      ? squad.deputyIds.filter((id) => typeof id === "string" && id.length > 0)
      : []
  };
}

export function cloneFormation(formation) {
  if (!formation || typeof formation !== "object" || Array.isArray(formation)) {
    return createEmptyFormation();
  }
  const starters = Array.from({ length: MAX_STARTERS }, (_, idx) =>
    cloneSquad(Array.isArray(formation.starters) ? formation.starters[idx] : null)
  );
  const reserves = Array.isArray(formation.reserves)
    ? formation.reserves.map(cloneSquad)
    : [];
  return { starters, reserves };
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
  if (!formation || typeof formation !== "object") return used;
  for (const list of [formation.starters, formation.reserves]) {
    if (!Array.isArray(list)) continue;
    for (const squad of list) {
      for (const id of getSquadMemberIds(squad)) {
        used.add(id);
      }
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
  const { requireMain = false, allowEmpty = true } = options;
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

  const hasMain = typeof squad.mainId === "string" && squad.mainId.length > 0;
  const deputyIds = squad.deputyIds;

  if (!hasMain && deputyIds.length > 0) {
    errors.push("空席位不得携带副将");
  }
  if ((requireMain || !allowEmpty) && !hasMain) {
    errors.push("该席位尚未配置主将");
  }
  if (deputyIds.length > MAX_DEPUTIES) {
    errors.push(`每名主将最多携带 ${MAX_DEPUTIES} 名副将`);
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
      errors.push(`技能类型冲突：${hero.name}与${prevHero.name}同为${typeName}`);
      return;
    }
    seenSkillTypes.set(skillType, hero);
  };

  if (hasMain) {
    checkHero(squad.mainId, "主将");
  }
  for (let i = 0; i < deputyIds.length; i += 1) {
    checkHero(deputyIds[i], `副将${i + 1}`);
  }

  return { ok: errors.length === 0, errors };
}

export function validateFormation(formation, heroMap = HERO_MAP, options = {}) {
  const { requireAtLeastOneStarter = false } = options;
  const errors = [];

  if (!formation || typeof formation !== "object" || Array.isArray(formation)) {
    return { ok: false, errors: ["编队数据必须包含 starters 与 reserves"] };
  }
  if (!Array.isArray(formation.starters) || formation.starters.length !== MAX_STARTERS) {
    return { ok: false, errors: [`首发席位必须固定为 ${MAX_STARTERS} 席`] };
  }
  if (!Array.isArray(formation.reserves)) {
    return { ok: false, errors: ["后备队列必须为数组"] };
  }
  if (formation.reserves.length > MAX_RESERVES) {
    errors.push(`后备武将最多配置 ${MAX_RESERVES} 名`);
  }

  const teamSeen = new Map();
  let starterCount = 0;

  for (let i = 0; i < formation.starters.length; i += 1) {
    const sq = formation.starters[i];
    const sqRes = validateSquad(sq, heroMap, { requireMain: false, allowEmpty: true });
    if (!sqRes.ok) {
      for (const err of sqRes.errors) errors.push(`首发第 ${i + 1} 席：${err}`);
      continue;
    }
    if (sq.mainId) starterCount += 1;

    for (const heroId of getSquadMemberIds(sq)) {
      const hero = getHeroById(heroId, heroMap);
      if (!hero) continue;
      if (teamSeen.has(heroId)) {
        errors.push(`同队武将不可重复上阵：${hero.name}（已存在于${teamSeen.get(heroId)}）`);
      } else {
        teamSeen.set(heroId, `首发第 ${i + 1} 席`);
      }
    }
  }

  for (let i = 0; i < formation.reserves.length; i += 1) {
    const sq = formation.reserves[i];
    const sqRes = validateSquad(sq, heroMap, { requireMain: true, allowEmpty: false });
    if (!sqRes.ok) {
      for (const err of sqRes.errors) errors.push(`后备第 ${i + 1} 位：${err}`);
      continue;
    }
    for (const heroId of getSquadMemberIds(sq)) {
      const hero = getHeroById(heroId, heroMap);
      if (!hero) continue;
      if (teamSeen.has(heroId)) {
        errors.push(`同队武将不可重复上阵：${hero.name}（已存在于${teamSeen.get(heroId)}）`);
      } else {
        teamSeen.set(heroId, `后备第 ${i + 1} 位`);
      }
    }
  }

  if (requireAtLeastOneStarter && starterCount === 0) {
    errors.push("至少需要配置 1 名首发主将才能开战");
  }

  return { ok: errors.length === 0, errors };
}

/**
 * 判定将 heroId 放入指定区域（section: "starters" | "reserves"）、席位索引、位置（"main" | "deputy"）是否合法。
 */
export function canAssignHeroToSlot(
  formation,
  section,
  squadIndex,
  role,
  slotIndex,
  heroId,
  heroMap = HERO_MAP,
  assist = []
) {
  const hero = getHeroById(heroId, heroMap);
  if (!hero) return { ok: false, reason: "武将不存在" };
  if (!isValidFourStats(hero.stats)) return { ok: false, reason: "武将四维属性非法" };
  const assistIndex = Array.isArray(assist) ? assist.indexOf(heroId) : -1;
  if (assistIndex >= 0) {
    return { ok: false, reason: `同队不可重复：${hero.name}已在助战第 ${assistIndex + 1} 位` };
  }
  if (section !== "starters" && section !== "reserves") {
    return { ok: false, reason: "编队区域无效" };
  }
  if (role !== "main" && role !== "deputy") {
    return { ok: false, reason: "位置类型无效" };
  }
  if (!Number.isInteger(squadIndex) || squadIndex < 0) {
    return { ok: false, reason: "席位索引无效" };
  }

  const next = cloneFormation(formation);

  if (section === "starters") {
    if (squadIndex >= MAX_STARTERS) return { ok: false, reason: `首发最多 ${MAX_STARTERS} 席` };
  } else {
    if (squadIndex >= MAX_RESERVES) return { ok: false, reason: `后备最多 ${MAX_RESERVES} 位` };
    if (squadIndex > next.reserves.length) {
      return { ok: false, reason: "请按顺序配置后备武将" };
    }
    if (squadIndex === next.reserves.length) {
      if (role === "deputy") {
        return { ok: false, reason: "请先配置该后备主将" };
      }
      next.reserves.push(createEmptySquad());
    }
  }

  const targetSquad = section === "starters" ? next.starters[squadIndex] : next.reserves[squadIndex];

  if (role === "main") {
    if (targetSquad.mainId === heroId) {
      return { ok: false, reason: "该武将已是当前席位主将" };
    }
    targetSquad.mainId = null;
  } else {
    if (!targetSquad.mainId) {
      return { ok: false, reason: "请先配置该席位主将" };
    }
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
    }
  }

  // 全队唯一查重（跨首发与后备）
  const checkSectionDup = (list, labelPrefix) => {
    for (let i = 0; i < list.length; i += 1) {
      if (getSquadMemberIds(list[i]).includes(heroId)) {
        const isSelf =
          (labelPrefix === "首发" && section === "starters" && i === squadIndex) ||
          (labelPrefix === "后备" && section === "reserves" && i === squadIndex);
        return isSelf ? "当前席位" : `${labelPrefix}第 ${i + 1} 席`;
      }
    }
    return null;
  };
  const dupWhere =
    checkSectionDup(next.starters, "首发") || checkSectionDup(next.reserves, "后备");
  if (dupWhere) {
    return { ok: false, reason: `同队不可重复：${hero.name}已在${dupWhere}` };
  }

  // 同席位四大技能类型互斥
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
  section,
  squadIndex,
  role,
  slotIndex,
  heroId,
  heroMap = HERO_MAP,
  assist = []
) {
  const check = canAssignHeroToSlot(
    formation,
    section,
    squadIndex,
    role,
    slotIndex,
    heroId,
    heroMap,
    assist
  );
  if (!check.ok) {
    return {
      ok: false,
      reason: check.reason,
      actualSquadIndex: -1,
      actualSlotIndex: -1,
      formation: cloneFormation(formation)
    };
  }

  const next = cloneFormation(formation);
  let actualSquadIndex = squadIndex;
  if (section === "reserves" && squadIndex === next.reserves.length) {
    next.reserves.push(createEmptySquad());
    actualSquadIndex = next.reserves.length - 1;
  }

  const squad =
    section === "starters" ? next.starters[actualSquadIndex] : next.reserves[actualSquadIndex];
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

  const finalCheck = validateFormation(next, heroMap, { requireAtLeastOneStarter: false });
  if (!finalCheck.ok) {
    return {
      ok: false,
      reason: finalCheck.errors[0] || "编队校验失败",
      actualSquadIndex: -1,
      actualSlotIndex: -1,
      formation: cloneFormation(formation)
    };
  }

  return { ok: true, reason: "", actualSquadIndex, actualSlotIndex, formation: next };
}

export function removeHeroFromSlot(formation, section, squadIndex, role, slotIndex = 0) {
  const next = cloneFormation(formation);
  if (section !== "starters" && section !== "reserves") {
    return { ok: false, reason: "编队区域无效", shifted: false, clearedDeputies: false, formation: next };
  }
  const list = section === "starters" ? next.starters : next.reserves;
  if (!Number.isInteger(squadIndex) || squadIndex < 0 || squadIndex >= list.length) {
    return { ok: false, reason: "席位索引无效", shifted: false, clearedDeputies: false, formation: next };
  }

  const squad = list[squadIndex];
  if (role === "main") {
    const clearedDeputies = squad.deputyIds.length > 0;
    if (section === "reserves") {
      const shifted = squadIndex < list.length - 1;
      list.splice(squadIndex, 1);
      return { ok: true, reason: "", shifted, clearedDeputies, formation: next };
    }
    // 首发空席不得携带副将：卸下主将时一并清空该席副将
    squad.mainId = null;
    squad.deputyIds = [];
    return { ok: true, reason: "", shifted: false, clearedDeputies, formation: next };
  }

  if (role === "deputy") {
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= squad.deputyIds.length) {
      return { ok: false, reason: "副将槽位为空", shifted: false, clearedDeputies: false, formation: next };
    }
    const shifted = slotIndex < squad.deputyIds.length - 1;
    squad.deputyIds.splice(slotIndex, 1);
    return { ok: true, reason: "", shifted, clearedDeputies: false, formation: next };
  }

  return { ok: false, reason: "位置类型无效", shifted: false, clearedDeputies: false, formation: next };
}

export function swapReserveOrder(formation, indexA, indexB) {
  const next = cloneFormation(formation);
  if (
    !Number.isInteger(indexA) ||
    !Number.isInteger(indexB) ||
    indexA < 0 ||
    indexB < 0 ||
    indexA >= next.reserves.length ||
    indexB >= next.reserves.length ||
    indexA === indexB
  ) {
    return { ok: false, reason: "后备顺序索引无效", formation: next };
  }
  const temp = next.reserves[indexA];
  next.reserves[indexA] = next.reserves[indexB];
  next.reserves[indexB] = temp;
  return { ok: true, reason: "", formation: next };
}

// 四大技能类型判定与结算逻辑（纯逻辑，零 DOM 依赖）

import { SKILL_TYPES } from "./heroes.js";

/**
 * 开战被动技初始化：全局生效且严格防止重复叠加。
 */
export function applyPassiveSkill(unit, events) {
  if (!unit || unit.passiveApplied) return false;
  const entry = unit.skills[SKILL_TYPES.PASSIVE];
  if (!entry) return false;

  const { skill, hero } = entry;
  unit.passiveApplied = true;

  let detail = "";
  if (skill.stat === "atk") {
    const before = unit.atk;
    unit.atk = Math.round(unit.baseStats.atk * (1 + skill.bonusRatio));
    detail = `攻击 ${before} → ${unit.atk}`;
  } else if (skill.stat === "maxHp") {
    const before = unit.maxHp;
    unit.maxHp = Math.round(unit.baseStats.hp * (1 + skill.bonusRatio));
    unit.hp = unit.maxHp;
    detail = `生命上限 ${before} → ${unit.maxHp}`;
  } else if (skill.stat === "speed") {
    const before = unit.speed;
    unit.speed = Math.round(unit.baseStats.speed * (1 + skill.bonusRatio));
    detail = `速度 ${before} → ${unit.speed}`;
  }

  events.push({
    type: "passive_apply",
    round: 0,
    unitId: unit.id,
    unitName: unit.name,
    side: unit.side,
    skillId: skill.id,
    skillName: skill.name,
    skillType: SKILL_TYPES.PASSIVE,
    sourceHeroName: hero.name,
    detail,
    hp: unit.hp,
    maxHp: unit.maxHp,
    atk: unit.atk,
    speed: unit.speed
  });

  return true;
}

/**
 * 控场技判定（前置 timing === "before" / 后置 timing === "after"）。
 * 眩晕跳过目标下一次行动，不叠加。
 */
export function tryTriggerControlSkill(actor, target, timing, rng, events, round) {
  if (!actor.alive || !target.alive) return false;
  const entry = actor.skills[SKILL_TYPES.CONTROL];
  if (!entry || entry.skill.timing !== timing) return false;

  const { skill, hero } = entry;
  if (!rng.roll(skill.chance)) return false;

  const alreadyStunned = target.stunned;
  target.stunned = true;

  events.push({
    type: "skill_trigger",
    round,
    actorId: actor.id,
    actorName: actor.name,
    targetId: target.id,
    targetName: target.name,
    skillId: skill.id,
    skillName: skill.name,
    skillType: SKILL_TYPES.CONTROL,
    timing,
    sourceHeroName: hero.name
  });

  events.push({
    type: "status_apply",
    round,
    actorId: actor.id,
    actorName: actor.name,
    targetId: target.id,
    targetName: target.name,
    status: "stun",
    alreadyActive: alreadyStunned,
    skillName: skill.name
  });

  return true;
}

/**
 * 攻击技判定：普攻时概率触发，若命中则返回技能条目以替代普攻。
 */
export function tryRollAttackSkill(actor, rng) {
  if (!actor.alive) return null;
  const entry = actor.skills[SKILL_TYPES.ATTACK];
  if (!entry) return null;
  if (!rng.roll(entry.skill.chance)) return null;
  return entry;
}

/**
 * 卖血技判定：
 * 仅当 damageSource === "normal"、实际造成伤害 > 0 且受击者仍存活时判定。
 * 卖血伤害来源为 "counter"，绝不递归触发卖血技；治疗绝不溢出生命上限。
 */
export function tryTriggerCounterSkill({
  defender,
  attacker,
  damageSource,
  actualDamage,
  rng,
  events,
  round,
  applyDamage
}) {
  if (damageSource !== "normal") return false;
  if (actualDamage <= 0) return false;
  if (!defender.alive) return false;

  const entry = defender.skills[SKILL_TYPES.COUNTER];
  if (!entry) return false;
  if (!rng.roll(entry.skill.chance)) return false;

  const { skill, hero } = entry;
  events.push({
    type: "skill_trigger",
    round,
    actorId: defender.id,
    actorName: defender.name,
    targetId: skill.effect === "heal" ? defender.id : attacker.id,
    targetName: skill.effect === "heal" ? defender.name : attacker.name,
    skillId: skill.id,
    skillName: skill.name,
    skillType: SKILL_TYPES.COUNTER,
    sourceHeroName: hero.name
  });

  if (skill.effect === "heal") {
    const missing = Math.max(0, defender.maxHp - defender.hp);
    const actualHeal = Math.min(skill.healAmount, missing);
    defender.hp += actualHeal;
    events.push({
      type: "heal",
      round,
      actorId: defender.id,
      actorName: defender.name,
      targetId: defender.id,
      targetName: defender.name,
      source: "counter",
      skillName: skill.name,
      amount: actualHeal,
      hp: defender.hp,
      maxHp: defender.maxHp
    });
    return true;
  }

  if (skill.effect === "damage" && attacker.alive) {
    const rawDamage = Math.max(1, Math.round(defender.atk * skill.multiplier));
    applyDamage(defender, attacker, rawDamage, "counter", skill.name);
    return true;
  }

  return false;
}

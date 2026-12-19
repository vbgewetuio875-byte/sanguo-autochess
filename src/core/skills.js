// MVP-1.3 十二武将专属技能结算与一次性状态管理（纯逻辑，零 DOM 依赖）

import { SKILL_TYPES } from "./heroes.js";
import { STATUS_CAP, computeSafeSelfCost, roundScaled } from "./rules.js";

function scaledHeal(unit, amount) {
  return Math.max(0, Math.round(amount * (unit?.healFactor ?? 1)));
}

const COUNTER_ALLOWED_SOURCES = new Set(["normal", "attack", "control"]);

export function triggers(skill, rng, round) {
  return (round === 1 && skill.tier >= 4) || rng.roll(skill.chance);
}

export function rollHits(skill, rng) {
  return skill.minHits + Math.floor(rng.next() * (skill.maxHits - skill.minHits + 1));
}

export function changeStat(target, stat, delta, skillName, events, round) {
  target[stat] += delta;
  events.push({ type:"stat_change", round, targetId:target.id, targetName:target.name,
    skillName, stat, delta, value:target[stat] });
}

// 临时封印按实际行动计数。施术时若目标正在行动，不把本次行动算作下一次。
export function sealSkills(unit, skill, events, round) {
  if (!unit.alive || unit.silence?.all) return;
  const permanent = skill.kind === "duan_chang";
  if (unit.silence?.permanent && !permanent) return;
  const all = permanent && skill.tier === 5;
  const original = unit.silence?.original || unit.skills;
  unit.silence = {original, permanent, all, remaining:unit.acting ? 2 : 1};
  unit.skills = all ? {} : {passive:original.passive};
  if (all && unit.passiveGain) {
    for (const [key,gain] of Object.entries(unit.passiveGain)) {
      unit[key] = Math.max(1,unit[key]-gain);
    }
    unit.hp = Math.min(unit.hp,unit.maxHp);
  }
  events.push({type:"skill_seal", round, targetId:unit.id, targetName:unit.name, active:true,
    permanent, all, skillName:skill.name, might:unit.might, command:unit.command,
    intellect:unit.intellect, hp:unit.hp, maxHp:unit.maxHp});
}

export function endAction(actor, events, round) {
  actor.acting = false;
  if (actor.alive && actor.silence && !actor.silence.permanent && --actor.silence.remaining === 0) {
    actor.skills = actor.silence.original;
    actor.silence = null;
    events.push({type:"skill_seal",round,targetId:actor.id,targetName:actor.name,active:false});
  }
  if (!actor.alive) return;
  if (actor.raidLoss) {
    changeStat(actor, "command", actor.raidLoss, "奇袭消退", events, round);
    actor.raidLoss = 0;
  }
  const skill = actor.skills[SKILL_TYPES.PASSIVE]?.skill;
  if (skill?.kind !== "tian_ming") return;
  const amount = Math.min(actor.maxHp - actor.hp, scaledHeal(actor, actor.maxHp * skill.bonusRatio));
  if (amount <= 0) return;
  actor.hp += amount;
  events.push({type:"heal", round, actorId:actor.id, actorName:actor.name, targetId:actor.id,
    targetName:actor.name, source:"passive", skillName:skill.name, amount, hp:actor.hp, maxHp:actor.maxHp});
}

export function getStatusSnapshot(unit) {
  return {
    nextDealBonus: unit.nextDealBonus,
    nextDealPenalty: unit.nextDealPenalty,
    nextTakenReduction: unit.nextTakenReduction
  };
}

export function addOneShotStatus({
  actor,
  target,
  field,
  amount,
  skillName,
  events,
  round
}) {
  if (!target || !target.alive) return 0;
  const delta = Math.max(0, Math.round(amount));
  if (delta <= 0) return 0;

  const before = target[field] || 0;
  const after = Math.min(STATUS_CAP, before + delta);
  const applied = after - before;
  target[field] = after;

  events.push({
    type: "status_apply",
    round,
    actorId: actor.id,
    actorName: actor.name,
    targetId: target.id,
    targetName: target.name,
    field,
    amount: delta,
    applied,
    value: after,
    capped: after >= STATUS_CAP && before + delta > STATUS_CAP,
    skillName,
    statuses: getStatusSnapshot(target)
  });

  return applied;
}

export function applySelfCost(unit, ratio, skillName, events, round, triggerIndex = 1) {
  const cost = computeSafeSelfCost(unit.hp, unit.maxHp, ratio);
  if (cost <= 0) return 0;
  unit.hp -= cost;
  events.push({
    type: "self_cost",
    round,
    unitId: unit.id,
    unitName: unit.name,
    skillName,
    amount: cost,
    triggerIndex,
    hp: unit.hp,
    maxHp: unit.maxHp
  });
  return cost;
}

/**
 * 开战/入场被动技（孙权·制衡）：必定生效，不消耗随机数，按基础统率与智力分别提高 15%，幂等防叠加。
 * 替补入场时传入实际回合号 round。
 */
export function applyPassiveSkill(unit, _rng, events, round = 0) {
  if (!unit || unit.passiveEvaluated || unit.passiveApplied) return false;
  const entry = unit.skills[SKILL_TYPES.PASSIVE];
  if (!entry) return false;

  unit.passiveEvaluated = true;
  const { skill, hero } = entry;
  unit.passiveApplied = true;
  const before = {might:unit.might,intellect:unit.intellect,command:unit.command,maxHp:unit.maxHp};
  let detail = "";
  if (skill.kind === "tian_ming") {
    detail = skill.description;
  } else if (skill.kind === "beng_huai") {
    unit.command = roundScaled(unit.baseStats.command, 1 + skill.bonusRatio);
    unit.maxHp = roundScaled(unit.baseStats.troops, 1 + skill.bonusRatio);
    unit.hp = unit.maxHp;
    detail = `统率提高至 ${unit.command}，兵力提高至 ${unit.maxHp}`;
  } else if (skill.stat === "command_might") {
    unit.might = roundScaled(unit.baseStats.might, 1 + skill.bonusRatio);
    unit.command = roundScaled(unit.baseStats.command, 1 + skill.bonusRatio);
    detail = `武力 ${unit.baseStats.might} → ${unit.might}，统率 ${unit.baseStats.command} → ${unit.command}`;
  } else if (skill.stat === "command_intellect") {
    const prevCmd = unit.command;
    const prevInt = unit.intellect;
    unit.command = roundScaled(unit.baseStats.command, 1 + skill.bonusRatio);
    unit.intellect = roundScaled(unit.baseStats.intellect, 1 + skill.bonusRatio);
    detail = `统率 ${prevCmd} → ${unit.command}，智力 ${prevInt} → ${unit.intellect}`;
  }

  unit.passiveGain = Object.fromEntries(Object.keys(before).map(key=>[key,unit[key]-before[key]]));
  events.push({
    type: "passive_apply",
    round,
    unitId: unit.id,
    unitName: unit.name,
    side: unit.side,
    slotIndex: unit.slotIndex,
    skillId: skill.id,
    skillName: skill.name,
    skillType: SKILL_TYPES.PASSIVE,
    sourceHeroName: hero.name,
    detail,
    hp: unit.hp,
    maxHp: unit.maxHp,
    might: unit.might,
    intellect: unit.intellect,
    command: unit.command
  });

  return true;
}

/**
 * 攻击前控场技（赵云·龙胆、周瑜·反间、黄盖·苦肉、刘备·仁德、卢植·经略）。
 */
export function executePreAttackControl({
  confuse,
  actor,
  target,
  units,
  rng,
  events,
  round,
  applyDamage
}) {
  if (!actor.alive || !target || !target.alive) return false;
  const entry = actor.skills[SKILL_TYPES.CONTROL];
  if (!entry || entry.skill.timing !== "before") return false;

  const { skill, hero } = entry;

  if (skill.kind === "li_jian") {
    const pool = units.filter(u=>u.alive && u.side!==actor.side && (skill.tier===5 || u.male));
    if (pool.length<2 || !triggers(skill,rng,round)) return false;
    const pick = () => pool.splice(Math.floor(rng.next()*pool.length),1)[0];
    const a = pick(), b = pick();
    events.push({type:"skill_trigger",round,actorId:actor.id,actorName:actor.name,
      targetId:a.id,targetName:a.name+"、"+b.name,skillId:skill.id,skillName:skill.name,
      skillType:skill.type,sourceHeroName:hero.name});
    // 同时互攻，锁定原单位，第一击致死也结算已发出的另一击。
    for (const [attacker,victim] of [[a,b],[b,a]]) {
      applyDamage({attacker,target:victim,intellectOverride:actor.intellect,statKey:"intellect",
        multiplier:skill.damageMultiplier,source:"duel",skillName:skill.name,round});
      confuse(actor,victim,skill,0.5);
    }
    return true;
  }

  // 黄盖·苦肉：自损至少留 1 兵，cost <= 0 时禁止发动
  if (skill.kind === "ku_rou") {
    const firstCost = computeSafeSelfCost(actor.hp, actor.maxHp, skill.selfCostRatio);
    if (firstCost <= 0) return false;
    if (!triggers(skill, rng, round)) return false;

    let count = 0;
    const maxTriggers = skill.maxTriggers || 3;
    while (count < maxTriggers && actor.alive) {
      const nextCost = computeSafeSelfCost(actor.hp, actor.maxHp, skill.selfCostRatio);
      if (nextCost <= 0) break;

      if (count > 0 && !(skill.tier === 5 && count === 1) && !rng.roll(skill.chainChance)) {
        break;
      }

      count += 1;
      events.push({
        type: "skill_trigger",
        round,
        actorId: actor.id,
        actorName: actor.name,
        targetId: actor.id,
        targetName: actor.name,
        skillId: skill.id,
        skillName: skill.name,
        skillType: SKILL_TYPES.CONTROL,
        sourceHeroName: hero.name,
        triggerIndex: count,
        isChain: count > 1
      });

      applySelfCost(actor, skill.selfCostRatio, skill.name, events, round, count);
      const bonus = roundScaled(actor.might, skill.dealBonusRatio);
      addOneShotStatus({
        actor,
        target: actor,
        field: "nextDealBonus",
        amount: bonus,
        skillName: skill.name,
        events,
        round
      });
    }
    return count > 0;
  }

  if (!triggers(skill, rng, round)) return false;

  if (["qi_cai","qi_xi","tu_xi"].includes(skill.kind)) {
    // 只锁定施放时在场的目标，不追击替补。
    const enemies = units.filter(u => u.alive && u.side !== actor.side);
    let victims = enemies;
    if (skill.kind === "qi_xi" && skill.tier !== 5) victims = [target];
    if (skill.kind === "tu_xi") {
      victims = [];
      while (enemies.length && victims.length < 2) {
        const i = enemies.length === 1 ? 0 : Math.floor(rng.next() * enemies.length);
        victims.push(enemies.splice(i,1)[0]);
      }
    }
    const totalHits = skill.minHits ? rollHits(skill,rng) : 1;
    events.push({type:"skill_trigger", round, actorId:actor.id, actorName:actor.name,
      targetId:victims[0].id, targetName:victims.map(v=>v.name).join("、"),
      targetIds:victims.map(v=>v.id), isAoe:victims.length>1, totalHits,
      skillId:skill.id, skillName:skill.name, skillType:skill.type, sourceHeroName:hero.name});
    if (skill.kind === "tu_xi") {
      const power = actor.might;
      for (const victim of victims) {
        addOneShotStatus({actor,target:victim,field:"nextDealPenalty",amount:power*skill.dealPenaltyRatio,
          skillName:skill.name,events,round});
        if (skill.tier === 5 && victim.might > 1) {
          const stolen = Math.min(victim.might-1, Math.max(1,Math.round(victim.might*0.1)));
          changeStat(victim,"might",-stolen,skill.name,events,round);
          changeStat(actor,"might",stolen,skill.name,events,round);
        }
      }
      addOneShotStatus({actor,target:actor,field:"nextDealBonus",amount:power*skill.dealBonusRatio,
        skillName:skill.name,events,round});
      return true;
    }
    const counterWindow = new Map();
    for (let hitIndex=1; hitIndex<=totalHits && actor.alive; hitIndex++) {
      for (const victim of victims) {
        if (!actor.alive) break;
        if (!victim.alive) continue;
        const dealt = applyDamage({attacker:actor,target:victim,multiplier:skill.damageMultiplier,
          statKey:skill.stat,source:"control",skillName:skill.name,round,hitIndex,totalHits,counterWindow,
          defenseDivisor:skill.kind==="qi_cai" ? 3.5 : 1});
        if (skill.kind==="qi_xi" && dealt && victim.alive && !victim.raidLoss) {
          victim.raidLoss = Math.round(victim.command*0.25);
          changeStat(victim,"command",-victim.raidLoss,skill.name,events,round);
        }
      }
    }
    if (actor.alive && skill.kind==="qi_cai" && skill.tier===5) {
      addOneShotStatus({actor,target:actor,field:"nextDealBonus",amount:actor.intellect*0.5,
        skillName:skill.name,events,round});
    }
    return true;
  }

  if (skill.kind === "luo_shen" || skill.kind === "guo_se") {
    const cast = (victim, index) => events.push({ type:"skill_trigger", round,
      actorId:actor.id, actorName:actor.name, targetId:victim.id, targetName:victim.name,
      skillId:skill.id, skillName:skill.name, skillType:skill.type, sourceHeroName:hero.name,
      triggerIndex:index, isChain:index>1 });
    if (skill.kind === "luo_shen") {
      const allies = skill.tier === 5 ? units.filter(u=>u.alive && u.side===actor.side) : [actor];
      for (let i=1; i<=skill.maxTriggers; i++) {
        if (i>1 && !rng.roll(skill.chainChance)) break;
        cast(actor,i);
        for (const ally of allies) addOneShotStatus({actor,target:ally,field:"nextDealBonus",
          amount:actor.intellect*skill.dealBonusRatio,skillName:skill.name,events,round});
      }
    } else {
      cast(target,1);
      const dealt = applyDamage({attacker:actor,target,multiplier:skill.damageMultiplier,
        statKey:"intellect",source:"control",skillName:skill.name,round});
      if (dealt && target.alive) {
        if (target.controlImmune) {
          events.push({
            type: "gear_trigger", round, actorId: target.id, actorName: target.name,
            gearName: "玄武盾", detail: "免疫跳过行动", targetId: actor.id, targetName: actor.name
          });
          const heal = Math.min(Math.max(0, target.maxHp - target.hp), roundScaled(target.command, 0.18));
          if (heal > 0) {
            target.hp += heal;
            events.push({
              type: "heal", round, actorId: target.id, actorName: target.name,
              targetId: target.id, targetName: target.name, source: "gear", skillName: "玄武盾",
              amount: heal, hp: target.hp, maxHp: target.maxHp
            });
          }
        } else {
          target.skipTurns = Math.max(target.skipTurns || 0, skill.tier===5 ? 2 : 1);
          events.push({type:"seal",round,targetId:target.id,targetName:target.name,remaining:target.skipTurns});
        }
      }
    }
    return true;
  }

  if (skill.kind === "mai_guan" || skill.kind === "feng_yi") {
    const heal = skill.kind === "feng_yi";
    const ally = units.filter(u => u.alive && u.side === actor.side)
      .sort((a,b) => (skill.id==="an_min" ? (b.maxHp-b.hp)-(a.maxHp-a.hp) : heal ? a.hp*b.maxHp - b.hp*a.maxHp : b.intellect-a.intellect) || a.slotIndex-b.slotIndex)[0];
    const info = { round, actorId:actor.id, actorName:actor.name, targetId:ally.id,
      targetName:ally.name, skillName:skill.name };
    events.push({ ...info, type:"skill_trigger", skillId:skill.id, skillType:skill.type, sourceHeroName:hero.name });
    if (heal) {
      const amount = Math.min(ally.maxHp-ally.hp, scaledHeal(ally, roundScaled(actor.intellect,skill.healRatio)));
      ally.hp += amount;
      events.push({ ...info, type:"heal", source:"control", amount, hp:ally.hp, maxHp:ally.maxHp });
    } else {
      addOneShotStatus({ actor, target:ally, field:"nextDealBonus", amount:roundScaled(actor.command,skill.dealBonusRatio),
        skillName:skill.name, events, round });
    }
    return true;
  }

  if (skill.kind === "di_fu") {
    const enemies = units.filter(u => u.alive && u.side !== actor.side)
      .sort((a,b) => (skill.id==="chou_mou" ? b.intellect-a.intellect : b.might-a.might) || a.slotIndex-b.slotIndex).slice(0,2);
    events.push({ type: "skill_trigger", round, actorId: actor.id, actorName: actor.name,
      targetId: enemies[0].id, targetName: enemies.map(u => u.name).join("、"),
      skillId: skill.id, skillName: skill.name, skillType: skill.type, sourceHeroName: hero.name });
    for (const enemy of enemies) {
      addOneShotStatus({ actor, target: enemy, field: "nextDealPenalty",
        amount: roundScaled(actor.intellect, skill.dealPenaltyRatio), skillName: skill.name, events, round });
    }
    return true;
  }

  if (skill.kind === "long_dan") {
    events.push({
      type: "skill_trigger",
      round,
      actorId: actor.id,
      actorName: actor.name,
      targetId: actor.id,
      targetName: actor.name,
      skillId: skill.id,
      skillName: skill.name,
      skillType: SKILL_TYPES.CONTROL,
      sourceHeroName: hero.name
    });
    addOneShotStatus({
      actor,
      target: actor,
      field: "nextDealBonus",
      amount: roundScaled(actor.might, skill.dealBonusRatio),
      skillName: skill.name,
      events,
      round
    });
    addOneShotStatus({
      actor,
      target: actor,
      field: "nextTakenReduction",
      amount: roundScaled(actor.might, skill.takenReductionRatio),
      skillName: skill.name,
      events,
      round
    });
    if (skill.tier === 5) {
      const ally = units.filter(u => u.alive && u.side === actor.side && u !== actor)
        .sort((a,b) => a.hp*b.maxHp - b.hp*a.maxHp || a.slotIndex-b.slotIndex)[0];
      addOneShotStatus({ actor, target:ally, field:"nextTakenReduction",
        amount:actor.might * skill.takenReductionRatio, skillName:skill.name, events, round });
    }
    return true;
  }

  if (skill.kind === "huang_tian_ling") {
    const ally = units.filter(u => u.alive && u.side === actor.side && u.id !== actor.id)
      .sort((a,b) => (skill.id==="mi_zhao" ? b.intellect-a.intellect : b.might-a.might) || a.slotIndex-b.slotIndex)[0];
    events.push({
      type: "skill_trigger", round, actorId: actor.id, actorName: actor.name,
      targetId: actor.id, targetName: actor.name, skillId: skill.id, skillName: skill.name,
      skillType: SKILL_TYPES.CONTROL, sourceHeroName: hero.name
    });
    const amount = roundScaled(actor.command, skill.dealBonusRatio);
    for (const recipient of ally ? [actor, ally] : [actor]) {
      addOneShotStatus({ actor, target: recipient, field: "nextDealBonus", amount,
        skillName: skill.name, events, round });
    }
    return true;
  }

  if (skill.kind === "jing_lue") {
    // 只比较场上存活武将，兵力比例相同时按阵位从前到后。
    const protectedUnit = units.filter(u => u.alive && u.side === actor.side)
      .sort((a, b) => a.hp * b.maxHp - b.hp * a.maxHp || a.slotIndex - b.slotIndex)[0] || actor;
    events.push({
      type: "skill_trigger", round, actorId: actor.id, actorName: actor.name,
      targetId: protectedUnit.id, targetName: protectedUnit.name,
      skillId: skill.id, skillName: skill.name, skillType: SKILL_TYPES.CONTROL,
      sourceHeroName: hero.name
    });
    addOneShotStatus({
      actor, target: protectedUnit, field: "nextTakenReduction",
      amount: roundScaled(actor.intellect, skill.takenReductionRatio),
      skillName: skill.name, events, round
    });
    return true;
  }

  if (skill.kind === "fan_jian") {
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
      sourceHeroName: hero.name
    });

    const others = skill.tier === 5 ? units.filter(u => u.alive && u.side !== actor.side && u !== target) : [];
    // 先造成智力直伤（触发卖血与阵亡判定），再仅对仍存活的原目标施加降伤
    applyDamage({
      attacker: actor,
      target,
      multiplier: skill.damageMultiplier,
      statKey: "intellect",
      source: "control",
      skillName: skill.name,
      round
    });

    for (const victim of [target, ...others]) {
      if (!actor.alive || !victim.alive) continue;
      addOneShotStatus({
        actor,
        target: victim,
        field: "nextDealPenalty",
        amount: roundScaled(actor.intellect, skill.dealPenaltyRatio),
        skillName: skill.name,
        events,
        round
      });
    }
    return true;
  }

  if (skill.kind === "ren_de") {
    events.push({
      type: "skill_trigger",
      round,
      actorId: actor.id,
      actorName: actor.name,
      targetId: actor.id,
      targetName: actor.name,
      skillId: skill.id,
      skillName: skill.name,
      skillType: SKILL_TYPES.CONTROL,
      sourceHeroName: hero.name
    });

    const healTargetAmount = scaledHeal(actor, roundScaled(actor.command, skill.healRatio));
    const missing = Math.max(0, actor.maxHp - actor.hp);
    const actualHeal = Math.min(healTargetAmount, missing);
    actor.hp += actualHeal;

    events.push({
      type: "heal",
      round,
      actorId: actor.id,
      actorName: actor.name,
      targetId: actor.id,
      targetName: actor.name,
      source: "control",
      skillName: skill.name,
      amount: actualHeal,
      hp: actor.hp,
      maxHp: actor.maxHp
    });

    // 随机选一名其他存活队友（不含自身）
    const otherAllies = units
      .filter((u) => u.side === actor.side && u.id !== actor.id && u.alive)
      .sort((a, b) => a.slotIndex - b.slotIndex);

    if (skill.tier === 5) {
      for (const ally of otherAllies) {
        const amount = Math.min(ally.maxHp - ally.hp, scaledHeal(ally, Math.round(healTargetAmount / 2)));
        ally.hp += amount;
        events.push({ type:"heal", round, actorId:actor.id, actorName:actor.name,
          targetId:ally.id, targetName:ally.name, source:"control", skillName:skill.name,
          amount, hp:ally.hp, maxHp:ally.maxHp });
      }
    }
    if (otherAllies.length > 0) {
      const pickedIndex =
        otherAllies.length === 1
          ? 0
          : Math.min(otherAllies.length - 1, Math.floor(rng.next() * otherAllies.length));
      const ally = otherAllies[pickedIndex];
      addOneShotStatus({
        actor,
        target: ally,
        field: "nextDealBonus",
        amount: roundScaled(actor.command, skill.allyDealBonusRatio),
        skillName: skill.name,
        events,
        round
      });
    }
    return true;
  }

  return false;
}

/**
 * 攻击技替代普攻判定（典韦·强袭在 1 兵无法自损时禁止发动并回退普攻）。
 */
export function tryRollAttackSkill(actor, rng, round) {
  if (!actor.alive) return null;
  const entry = actor.skills[SKILL_TYPES.ATTACK];
  if (!entry) return null;

  if (entry.skill.kind === "qiang_xi") {
    const cost = computeSafeSelfCost(actor.hp, actor.maxHp, entry.skill.selfCostRatio);
    if (cost <= 0) return null;
  }

  if (!triggers(entry.skill, rng, round)) return null;
  return entry;
}

/**
 * 郭嘉·遗计（受伤概率触发 / 阵亡独立必发），按席位顺序最多选 2 名其他存活队友。
 */
export function executeYiJi({ defender, entry, units, events, round, isDeathTrigger }) {
  const { skill, hero } = entry;
  const otherAllies = units
    .filter((u) => u.side === defender.side && u.id !== defender.id && u.alive)
    .sort((a, b) => a.slotIndex - b.slotIndex)
    .slice(0, skill.maxTargets || 2);

  events.push({
    type: "skill_trigger",
    round,
    actorId: defender.id,
    actorName: defender.name,
    targetId: otherAllies[0]?.id || null,
    targetName: otherAllies.map((a) => a.name).join("、") || "无有效队友",
    skillId: skill.id,
    skillName: skill.name,
    skillType: SKILL_TYPES.COUNTER,
    sourceHeroName: hero.name,
    isDeathTrigger: Boolean(isDeathTrigger),
    noValidTarget: otherAllies.length === 0
  });

  if (otherAllies.length === 0) return true;

  const reductionAmount = roundScaled(defender.intellect, skill.takenReductionRatio);
  for (const ally of otherAllies) {
    if (skill.tier === 5) addOneShotStatus({ actor:defender, target:ally, field:"nextDealBonus",
      amount:defender.intellect * 0.45, skillName:skill.name, events, round });
    addOneShotStatus({
      actor: defender,
      target: ally,
      field: "nextTakenReduction",
      amount: reductionAmount,
      skillName: skill.name,
      events,
      round
    });
  }
  return true;
}

/**
 * 存活卖血技判定（仅 normal / attack / control 有效伤害且受击者仍存活时判定；严禁 counter 与 self_cost 触发）。
 */
export function tryTriggerCounterOnDamaged({
  defender,
  attacker,
  damageSource,
  actualDamage,
  units,
  rng,
  events,
  round,
  applyDamage
}) {
  if (!COUNTER_ALLOWED_SOURCES.has(damageSource)) return false;
  if (actualDamage <= 0) return false;
  if (!defender.alive) return false;

  const entry = defender.skills[SKILL_TYPES.COUNTER];
  if (!entry || ["lei_ji","tian_xiang","duan_chang"].includes(entry.skill.kind)) return false;
  if (!triggers(entry.skill, rng, round)) return false;

  const { skill, hero } = entry;

  if (skill.kind === "fang_zhu") {
    const pool = units.filter(u=>u.alive && u.side!==defender.side);
    const targets = [];
    if (skill.tier === 5) {
      while (targets.length<2 && pool.length) {
        const index = pool.length===1 ? 0 : Math.floor(rng.next()*pool.length);
        targets.push(pool.splice(index,1)[0]);
      }
    } else if (attacker?.alive) targets.push(attacker);
    if (!targets.length) return false;
    events.push({type:"skill_trigger",round,actorId:defender.id,actorName:defender.name,
      targetId:targets[0].id,targetName:targets.map(t=>t.name).join("、"),targetIds:targets.map(t=>t.id),
      skillId:skill.id,skillName:skill.name,skillType:skill.type,sourceHeroName:hero.name});
    for (const victim of targets) {
      applyDamage({attacker:defender,target:victim,multiplier:skill.damageMultiplier,
        statKey:"command",source:"counter",skillName:skill.name,round});
      sealSkills(victim,skill,events,round);
    }
    return true;
  }

  if (skill.kind === "yi_ji") {
    return executeYiJi({
      defender,
      entry,
      units,
      events,
      round,
      isDeathTrigger: false
    });
  }

  if (skill.kind === "nong_quan" && attacker?.alive) {
    events.push({ type:"skill_trigger", round, actorId:defender.id, actorName:defender.name,
      targetId:attacker.id, targetName:attacker.name, skillId:skill.id, skillName:skill.name,
      skillType:skill.type, sourceHeroName:hero.name });
    addOneShotStatus({ actor:defender, target:attacker, field:"nextDealPenalty",
      amount:roundScaled(defender.intellect,skill.dealPenaltyRatio), skillName:skill.name, events, round });
    return true;
  }

  if (skill.kind === "gang_lie") {
    if (!attacker || !attacker.alive) return false;
    events.push({
      type: "skill_trigger",
      round,
      actorId: defender.id,
      actorName: defender.name,
      targetId: attacker.id,
      targetName: attacker.name,
      skillId: skill.id,
      skillName: skill.name,
      skillType: SKILL_TYPES.COUNTER,
      sourceHeroName: hero.name
    });
    applyDamage({
      attacker: defender,
      target: attacker,
      multiplier: skill.damageMultiplier,
      statKey: "command",
      source: "counter",
      skillName: skill.name,
      round
    });
    if (skill.tier === 5) addOneShotStatus({ actor:defender, target:attacker, field:"nextDealPenalty",
      amount:defender.command * 0.5, skillName:skill.name, events, round });
    return true;
  }

  if (skill.kind === "jian_xiong") {
    if (skill.tier === 5) addOneShotStatus({ actor:defender, target:defender, field:"nextTakenReduction",
      amount:defender.command * 0.5, skillName:skill.name, events, round });
    events.push({
      type: "skill_trigger",
      round,
      actorId: defender.id,
      actorName: defender.name,
      targetId: attacker?.id || defender.id,
      targetName: attacker?.name || defender.name,
      skillId: skill.id,
      skillName: skill.name,
      skillType: SKILL_TYPES.COUNTER,
      sourceHeroName: hero.name
    });
    if (attacker && attacker.alive) {
      addOneShotStatus({
        actor: defender,
        target: attacker,
        field: "nextDealPenalty",
        amount: roundScaled(defender.command, skill.enemyDealPenaltyRatio),
        skillName: skill.name,
        events,
        round
      });
    }
    addOneShotStatus({
      actor: defender,
      target: defender,
      field: "nextDealBonus",
      amount: roundScaled(defender.command, skill.selfDealBonusRatio),
      skillName: skill.name,
      events,
      round
    });
    return true;
  }

  return false;
}

/**
 * 阵亡独立必发卖血（仅郭嘉·遗计，含被刚烈击杀；不消耗概率、不产生反击递归）。
 */
export function triggerDeathCounterIfApplicable({ defender, units, events, round, attacker, applyDamage }) {
  const entry = defender?.skills?.[SKILL_TYPES.COUNTER];
  if (entry?.skill.kind === "duan_chang") {
    const {skill,hero} = entry;
    const target = attacker?.alive && attacker.side!==defender.side ? attacker :
      units.find(u=>u.alive && u.side!==defender.side);
    if (!target) return false;
    events.push({type:"skill_trigger",round,actorId:defender.id,actorName:defender.name,
      targetId:target.id,targetName:target.name,skillId:skill.id,skillName:skill.name,
      skillType:skill.type,sourceHeroName:hero.name,isDeathTrigger:true});
    applyDamage({attacker:defender,target,multiplier:skill.damageMultiplier,statKey:"intellect",
      source:"counter",skillName:skill.name,round,ignoreGuard:true});
    sealSkills(target,skill,events,round);
    return true;
  }
  if (!entry || !entry.skill.triggerOnDeath || entry.skill.kind !== "yi_ji") {
    return false;
  }
  return executeYiJi({
    defender,
    entry,
    units,
    events,
    round,
    isDeathTrigger: true
  });
}

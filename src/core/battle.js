// 2v2 回合制自动战斗核心引擎（MVP-1.3 十二武将专属技能、统一伤害管线、一次性状态、确定性事件流）

import { HERO_MAP, SKILL_TYPES, getHeroById } from "./heroes.js";
import {
  MAX_ROUNDS,
  calculateDamage,
  getEffectivePowerInfo,
  getSquadBaseStats,
  getSquadSkillSlots,
  validateFormation
} from "./rules.js";
import { createRng } from "./rng.js";
import {
  applyPassiveSkill,
  applySelfCost,
  executePreAttackControl,
  getStatusSnapshot,
  triggerDeathCounterIfApplicable,
  tryRollAttackSkill,
  tryTriggerCounterOnDamaged
} from "./skills.js";

function buildUnit(side, slotIndex, squad, heroMap) {
  const mainHero = getHeroById(squad.mainId, heroMap);
  const baseStats = getSquadBaseStats(squad, heroMap);
  const skills = getSquadSkillSlots(squad, heroMap);
  const deputies = (squad.deputyIds || [])
    .map((id) => getHeroById(id, heroMap))
    .filter(Boolean);

  // 同统率固定席位顺序：我方1(0) → 敌方1(1) → 我方2(2) → 敌方2(3)
  const seatOrder = slotIndex * 2 + (side === "player" ? 0 : 1);

  return {
    id: `${side}-${slotIndex}`,
    side,
    slotIndex,
    seatOrder,
    heroId: mainHero.id,
    name: mainHero.name,
    faction: mainHero.faction,
    emblem: mainHero.emblem,
    color: mainHero.color,
    deputyNames: deputies.map((d) => d.name),
    baseStats: { ...baseStats },
    might: baseStats.might,
    intellect: baseStats.intellect,
    command: baseStats.command,
    maxHp: baseStats.troops,
    hp: baseStats.troops,
    alive: true,
    nextDealBonus: 0,
    nextDealPenalty: 0,
    nextTakenReduction: 0,
    passiveEvaluated: false,
    passiveApplied: false,
    skills
  };
}

function snapshotUnit(unit) {
  const powerInfo = getEffectivePowerInfo(unit);
  return {
    id: unit.id,
    side: unit.side,
    slotIndex: unit.slotIndex,
    heroId: unit.heroId,
    name: unit.name,
    faction: unit.faction,
    emblem: unit.emblem,
    color: unit.color,
    deputyNames: [...unit.deputyNames],
    baseStats: { ...unit.baseStats },
    might: unit.might,
    intellect: unit.intellect,
    command: unit.command,
    effectivePower: powerInfo.power,
    powerType: powerInfo.powerType,
    powerLabel: powerInfo.powerLabel,
    hp: unit.hp,
    maxHp: unit.maxHp,
    alive: unit.alive,
    nextDealBonus: unit.nextDealBonus,
    nextDealPenalty: unit.nextDealPenalty,
    nextTakenReduction: unit.nextTakenReduction,
    skills: {
      [SKILL_TYPES.ATTACK]: unit.skills[SKILL_TYPES.ATTACK]
        ? {
            name: unit.skills[SKILL_TYPES.ATTACK].skill.name,
            heroName: unit.skills[SKILL_TYPES.ATTACK].hero.name
          }
        : null,
      [SKILL_TYPES.CONTROL]: unit.skills[SKILL_TYPES.CONTROL]
        ? {
            name: unit.skills[SKILL_TYPES.CONTROL].skill.name,
            heroName: unit.skills[SKILL_TYPES.CONTROL].hero.name
          }
        : null,
      [SKILL_TYPES.COUNTER]: unit.skills[SKILL_TYPES.COUNTER]
        ? {
            name: unit.skills[SKILL_TYPES.COUNTER].skill.name,
            heroName: unit.skills[SKILL_TYPES.COUNTER].hero.name
          }
        : null,
      [SKILL_TYPES.PASSIVE]: unit.skills[SKILL_TYPES.PASSIVE]
        ? {
            name: unit.skills[SKILL_TYPES.PASSIVE].skill.name,
            heroName: unit.skills[SKILL_TYPES.PASSIVE].hero.name
          }
        : null
    }
  };
}

function selectTarget(actor, units) {
  const enemies = units
    .filter((u) => u.side !== actor.side && u.alive)
    .sort((a, b) => a.slotIndex - b.slotIndex);
  if (enemies.length === 0) return null;

  const opposite = enemies.find((e) => e.slotIndex === actor.slotIndex);
  return opposite || enemies[0];
}

function getLivingEnemiesSorted(actor, units) {
  return units
    .filter((u) => u.side !== actor.side && u.alive)
    .sort((a, b) => a.slotIndex - b.slotIndex);
}

function getWinner(units) {
  const playerAlive = units.some((u) => u.side === "player" && u.alive);
  const enemyAlive = units.some((u) => u.side === "enemy" && u.alive);
  if (playerAlive && enemyAlive) return null;
  if (playerAlive && !enemyAlive) return "player";
  if (!playerAlive && enemyAlive) return "enemy";
  return "draw";
}

export function runBattle({
  playerFormation,
  enemyFormation,
  seed = 20261212,
  heroMap = HERO_MAP,
  maxRounds = MAX_ROUNDS
}) {
  if (!Number.isInteger(maxRounds) || maxRounds < 1 || maxRounds > 1000) {
    throw new Error(`最大回合数参数非法：${maxRounds}（须为 1–1000 的整数）`);
  }
  const playerCheck = validateFormation(playerFormation, heroMap, {
    requireMain: true
  });
  if (!playerCheck.ok) {
    throw new Error(`我方编队非法：${playerCheck.errors.join("；")}`);
  }
  const enemyCheck = validateFormation(enemyFormation, heroMap, {
    requireMain: true
  });
  if (!enemyCheck.ok) {
    throw new Error(`敌方编队非法：${enemyCheck.errors.join("；")}`);
  }

  const rng = createRng(seed);
  const events = [];

  const units = [
    ...playerFormation.map((sq, idx) => buildUnit("player", idx, sq, heroMap)),
    ...enemyFormation.map((sq, idx) => buildUnit("enemy", idx, sq, heroMap))
  ];

  events.push({
    type: "battle_start",
    round: 0,
    seed: rng.seed,
    units: units.map(snapshotUnit)
  });

  // 开战被动初始化（按固定席位顺序，先于首回合统率排序生效，禁止重复叠加）
  const initOrder = [...units].sort((a, b) => a.seatOrder - b.seatOrder);
  for (const unit of initOrder) {
    applyPassiveSkill(unit, rng, events);
  }

  const initialUnits = units.map(snapshotUnit);

  let winner = getWinner(units);
  let lastRound = 0;

  /**
   * 统一伤害入口：
   * 1) 消耗攻防双方当前一次性状态
   * 2) 经过一次统率减伤与保底 1 伤
   * 3) 若致死：清除阵亡者状态、发 unit_defeated、独立触发遗计阵亡必发、再检查胜负
   * 4) 若存活：对允许的敌方伤害来源立即判定存活卖血技、再检查胜负
   */
  const applyDamage = ({
    attacker,
    target,
    multiplier = 1.0,
    statKey = null,
    source = "normal",
    skillName = "普攻",
    round,
    hitIndex = null,
    totalHits = null
  }) => {
    if (!attacker || !target || !target.alive) return 0;

    const usedDealBonus = attacker.nextDealBonus;
    const usedDealPenalty = attacker.nextDealPenalty;
    const usedTakenReduction = target.nextTakenReduction;

    const calc = calculateDamage(attacker, target, multiplier, {
      statKey,
      dealBonus: usedDealBonus,
      dealPenalty: usedDealPenalty,
      takenReduction: usedTakenReduction
    });

    // 状态参与本次单次伤害计算后立即清零
    if (usedDealBonus > 0 || usedDealPenalty > 0) {
      attacker.nextDealBonus = 0;
      attacker.nextDealPenalty = 0;
      events.push({
        type: "status_consume",
        round,
        unitId: attacker.id,
        unitName: attacker.name,
        consumed: {
          nextDealBonus: usedDealBonus,
          nextDealPenalty: usedDealPenalty,
          nextTakenReduction: 0
        },
        statuses: getStatusSnapshot(attacker)
      });
    }
    if (usedTakenReduction > 0) {
      target.nextTakenReduction = 0;
      events.push({
        type: "status_consume",
        round,
        unitId: target.id,
        unitName: target.name,
        consumed: {
          nextDealBonus: 0,
          nextDealPenalty: 0,
          nextTakenReduction: usedTakenReduction
        },
        statuses: getStatusSnapshot(target)
      });
    }

    const actualDamage = Math.min(target.hp, calc.damage);
    target.hp = Math.max(0, target.hp - actualDamage);

    events.push({
      type: "damage",
      round,
      actorId: attacker.id,
      actorName: attacker.name,
      targetId: target.id,
      targetName: target.name,
      source,
      skillName: skillName || "普攻",
      hitIndex,
      totalHits,
      effectivePower: calc.effectivePower,
      powerType: calc.powerType,
      powerLabel: calc.powerLabel,
      rawDamage: calc.rawDamage,
      dealBonus: calc.dealBonus,
      dealPenalty: calc.dealPenalty,
      command: calc.command,
      reduction: calc.commandReduction,
      takenReduction: calc.takenReduction,
      amount: actualDamage,
      hp: target.hp,
      maxHp: target.maxHp
    });

    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      target.nextDealBonus = 0;
      target.nextDealPenalty = 0;
      target.nextTakenReduction = 0;
      events.push({
        type: "unit_defeated",
        round,
        unitId: target.id,
        unitName: target.name,
        side: target.side,
        byId: attacker.id,
        byName: attacker.name,
        source
      });
      // 阵亡事件后独立触发郭嘉·遗计必发，随后再检查胜负
      triggerDeathCounterIfApplicable({ defender: target, units, events, round });
      winner = getWinner(units);
      return actualDamage;
    }

    // 受击者存活：判定允许来源的卖血技
    tryTriggerCounterOnDamaged({
      defender: target,
      attacker,
      damageSource: source,
      actualDamage,
      units,
      rng,
      events,
      round,
      applyDamage
    });

    winner = getWinner(units);
    return actualDamage;
  };

  for (let round = 1; round <= maxRounds && !winner; round += 1) {
    lastRound = round;
    events.push({ type: "round_start", round });

    // 按生效统率降序，同统率按固定席位：我方1 → 敌方1 → 我方2 → 敌方2
    const turnOrder = units
      .filter((u) => u.alive)
      .sort((a, b) => {
        if (b.command !== a.command) return b.command - a.command;
        return a.seatOrder - b.seatOrder;
      });

    for (const actor of turnOrder) {
      if (!actor.alive || winner) continue;

      let target = selectTarget(actor, units);
      if (!target) {
        winner = getWinner(units);
        break;
      }

      // 1. 攻击前控场技（赵云龙胆 / 周瑜反间 / 黄盖苦肉 / 刘备仁德）
      executePreAttackControl({
        actor,
        target,
        units,
        rng,
        events,
        round,
        applyDamage
      });

      if (!actor.alive || winner) {
        if (winner) break;
        continue;
      }

      // 反间可能击杀原目标，需重新选择合法目标
      if (!target.alive) {
        target = selectTarget(actor, units);
        if (!target) {
          winner = getWinner(units);
          break;
        }
      }

      // 2. 攻击技替代普攻判定（关羽武圣 / 张飞咆哮 / 诸葛亮火计 / 典韦强袭）
      const attackEntry = tryRollAttackSkill(actor, rng);

      if (!attackEntry) {
        events.push({
          type: "attack_action",
          round,
          actorId: actor.id,
          actorName: actor.name,
          targetId: target.id,
          targetName: target.name,
          source: "normal",
          actionName: "普攻"
        });
        applyDamage({
          attacker: actor,
          target,
          multiplier: 1.0,
          statKey: null,
          source: "normal",
          skillName: "普攻",
          round
        });
        if (winner) break;
        continue;
      }

      const { skill, hero } = attackEntry;

      if (skill.kind === "wu_sheng") {
        const bonusActive = actor.might > target.might;
        const mult = bonusActive ? skill.bonusMultiplier : skill.baseMultiplier;
        events.push({
          type: "skill_trigger",
          round,
          actorId: actor.id,
          actorName: actor.name,
          targetId: target.id,
          targetName: target.name,
          skillId: skill.id,
          skillName: skill.name,
          skillType: SKILL_TYPES.ATTACK,
          sourceHeroName: hero.name,
          bonusActive
        });
        events.push({
          type: "attack_action",
          round,
          actorId: actor.id,
          actorName: actor.name,
          targetId: target.id,
          targetName: target.name,
          source: "attack",
          actionName: skill.name
        });
        applyDamage({
          attacker: actor,
          target,
          multiplier: mult,
          statKey: "might",
          source: "attack",
          skillName: skill.name,
          round
        });
      } else if (skill.kind === "pao_xiao") {
        const totalHits = skill.hits || 3;
        events.push({
          type: "skill_trigger",
          round,
          actorId: actor.id,
          actorName: actor.name,
          targetId: target.id,
          targetName: target.name,
          skillId: skill.id,
          skillName: skill.name,
          skillType: SKILL_TYPES.ATTACK,
          sourceHeroName: hero.name,
          totalHits
        });
        events.push({
          type: "attack_action",
          round,
          actorId: actor.id,
          actorName: actor.name,
          targetId: target.id,
          targetName: target.name,
          source: "attack",
          actionName: skill.name
        });
        for (let hit = 1; hit <= totalHits; hit += 1) {
          if (!actor.alive || !target.alive || winner) break;
          applyDamage({
            attacker: actor,
            target,
            multiplier: skill.multiplier,
            statKey: "might",
            source: "attack",
            skillName: skill.name,
            round,
            hitIndex: hit,
            totalHits
          });
        }
      } else if (skill.kind === "huo_ji") {
        const enemies = getLivingEnemiesSorted(actor, units);
        events.push({
          type: "skill_trigger",
          round,
          actorId: actor.id,
          actorName: actor.name,
          targetId: enemies[0]?.id || target.id,
          targetName: enemies.map((e) => e.name).join("、"),
          skillId: skill.id,
          skillName: skill.name,
          skillType: SKILL_TYPES.ATTACK,
          sourceHeroName: hero.name,
          isAoe: true
        });
        events.push({
          type: "attack_action",
          round,
          actorId: actor.id,
          actorName: actor.name,
          targetId: enemies[0]?.id || target.id,
          targetName: enemies.map((e) => e.name).join("、"),
          source: "attack",
          actionName: skill.name
        });
        for (const enemyTarget of enemies) {
          if (!actor.alive || !enemyTarget.alive || winner) break;
          applyDamage({
            attacker: actor,
            target: enemyTarget,
            multiplier: skill.multiplier,
            statKey: "intellect",
            source: "attack",
            skillName: skill.name,
            round
          });
        }
      } else if (skill.kind === "qiang_xi") {
        events.push({
          type: "skill_trigger",
          round,
          actorId: actor.id,
          actorName: actor.name,
          targetId: target.id,
          targetName: target.name,
          skillId: skill.id,
          skillName: skill.name,
          skillType: SKILL_TYPES.ATTACK,
          sourceHeroName: hero.name
        });
        applySelfCost(actor, skill.selfCostRatio, skill.name, events, round, 1);
        events.push({
          type: "attack_action",
          round,
          actorId: actor.id,
          actorName: actor.name,
          targetId: target.id,
          targetName: target.name,
          source: "attack",
          actionName: skill.name
        });
        applyDamage({
          attacker: actor,
          target,
          multiplier: skill.multiplier,
          statKey: "might",
          source: "attack",
          skillName: skill.name,
          round
        });
      }

      if (winner) break;
    }

    events.push({ type: "round_end", round });
    if (winner) break;
  }

  if (!winner) {
    winner = "draw";
  }

  const finalUnits = units.map(snapshotUnit);
  events.push({
    type: "battle_end",
    round: lastRound,
    winner,
    reason: lastRound >= maxRounds && winner === "draw" ? "max_rounds" : "eliminated",
    units: finalUnits
  });

  return {
    seed: rng.seed,
    winner,
    rounds: lastRound,
    initialUnits,
    finalUnits,
    events
  };
}

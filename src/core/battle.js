import { battleRoster } from "./bonds.js";
import {
  afterActionCombo,
  afterDamage,
  afterHitControl,
  applyOpeningGear,
  applyPreActionGear,
  applyRoundGear,
  attachGear,
  applyTeamOpeningGear,
  gearDodge,
  gearIgnoresDodge,
  modifyDamage,
  preventFatalGear,
  sortTurnOrder,
  tryConfuse
} from "./gear-effects.js?v=gear3";
// 最多 3v3 回合制自动战斗核心引擎（含后备 FIFO 顺序补位、独立 unitId 与确定性事件流）

import { HERO_MAP, SKILL_TYPES, getHeroById } from "./heroes.js";
import {
  MAX_ROUNDS,
  MAX_STARTERS,
  calculateDamage,
  getEffectivePowerInfo,
  getSquadBaseStats,
  getSquadSkillSlots,
  validateFormation
} from "./rules.js";
import { createRng } from "./rng.js";
import {
  addOneShotStatus,
  triggers,
  applyPassiveSkill,
  applySelfCost,
  executePreAttackControl,
  getStatusSnapshot,
  triggerDeathCounterIfApplicable,
  rollHits, changeStat, endAction,
  tryRollAttackSkill,
  tryTriggerCounterOnDamaged
} from "./skills.js?v=gear3";

function tyrant(unit, passive) {
  return passive.tier === 5 && unit.hp * 2 <= unit.maxHp;
}

function computeSeatOrder(side, slotIndex) {
  // 同统率固定席位顺序：我1(0) → 敌1(1) → 我2(2) → 敌2(3) → 我3(4) → 敌3(5)
  return slotIndex * 2 + (side === "player" ? 0 : 1);
}

function buildUnit({ side, origin, originIndex, slotIndex, squad, heroMap }) {
  const mainHero = getHeroById(squad.mainId, heroMap);
  const baseStats = getSquadBaseStats(squad, heroMap);
  const skills = getSquadSkillSlots(squad, heroMap);
  const deputies = (squad.deputyIds || [])
    .map((id) => getHeroById(id, heroMap))
    .filter(Boolean);

  const unit = {
    id: `${side}-${origin}-${originIndex}`,
    side,
    origin,
    originIndex,
    slotIndex,
    seatOrder: computeSeatOrder(side, slotIndex),
    male: /^(shuchief|wuchief|weichief|panfeng|hanchief|yellowchief|yellow_a|yellow_b|yellow_mage|yellow_strong|han_guard|palace_guard|eunuch_attendant)(?:_b)?$/.test(mainHero.id),
    heroId: mainHero.id,
    stars: mainHero.stars,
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
    skipTurns: 0,
    passiveEvaluated: false,
    passiveApplied: false,
    skills
  };
  attachGear(unit, mainHero);
  return unit;
}

function snapshotUnit(unit) {
  const powerInfo = getEffectivePowerInfo(unit);
  return {
    id: unit.id,
    side: unit.side,
    origin: unit.origin,
    originIndex: unit.originIndex,
    slotIndex: unit.slotIndex,
    heroId: unit.heroId,
    stars: unit.stars,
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
    gearShield: unit.gearShield || 0,
    gearNames: [...(unit.gearNames || [])],
    gearEffects: [...(unit.gearEffects || [])],
    skipTurns: unit.skipTurns || 0,
    skills: {
      [SKILL_TYPES.ATTACK]: unit.skills[SKILL_TYPES.ATTACK]
        ? {
            name: unit.skills[SKILL_TYPES.ATTACK].skill.name,
            description: unit.skills[SKILL_TYPES.ATTACK].skill.description,
            heroName: unit.skills[SKILL_TYPES.ATTACK].hero.name
          }
        : null,
      [SKILL_TYPES.CONTROL]: unit.skills[SKILL_TYPES.CONTROL]
        ? {
            name: unit.skills[SKILL_TYPES.CONTROL].skill.name,
            description: unit.skills[SKILL_TYPES.CONTROL].skill.description,
            heroName: unit.skills[SKILL_TYPES.CONTROL].hero.name
          }
        : null,
      [SKILL_TYPES.COUNTER]: unit.skills[SKILL_TYPES.COUNTER]
        ? {
            name: unit.skills[SKILL_TYPES.COUNTER].skill.name,
            description: unit.skills[SKILL_TYPES.COUNTER].skill.description,
            heroName: unit.skills[SKILL_TYPES.COUNTER].hero.name
          }
        : null,
      [SKILL_TYPES.PASSIVE]: unit.skills[SKILL_TYPES.PASSIVE]
        ? {
            name: unit.skills[SKILL_TYPES.PASSIVE].skill.name,
            description: unit.skills[SKILL_TYPES.PASSIVE].skill.description,
            heroName: unit.skills[SKILL_TYPES.PASSIVE].hero.name
          }
        : null
    }
  };
}

function snapshotReserveEntry(side, reserveIndex, squad, heroMap) {
  const mainHero = getHeroById(squad.mainId, heroMap);
  const deputies = (squad.deputyIds || [])
    .map((id) => getHeroById(id, heroMap))
    .filter(Boolean);
  return {
    id: `${side}-reserve-${reserveIndex}`,
    side,
    reserveIndex,
    heroId: mainHero.id,
    name: mainHero.name,
    faction: mainHero.faction,
    emblem: mainHero.emblem,
    color: mainHero.color,
    deputyNames: deputies.map((d) => d.name)
  };
}

function selectTarget(actor, activeUnits) {
  const enemies = activeUnits
    .filter((u) => u.side !== actor.side && u.alive)
    .sort((a, b) => a.slotIndex - b.slotIndex);
  if (enemies.length === 0) return null;

  const opposite = enemies.find((e) => e.slotIndex === actor.slotIndex);
  return opposite || enemies[0];
}

function getLivingEnemiesSorted(actor, activeUnits) {
  return activeUnits
    .filter((u) => u.side !== actor.side && u.alive)
    .sort((a, b) => a.slotIndex - b.slotIndex);
}

function getWinner(activeUnits, reserveQueues) {
  const playerHasForce =
    activeUnits.some((u) => u.side === "player" && u.alive) || reserveQueues.player.length > 0;
  const enemyHasForce =
    activeUnits.some((u) => u.side === "enemy" && u.alive) || reserveQueues.enemy.length > 0;

  if (playerHasForce && enemyHasForce) return null;
  if (playerHasForce && !enemyHasForce) return "player";
  if (!playerHasForce && enemyHasForce) return "enemy";
  return "draw";
}

export function runBattle({
  playerFormation,
  enemyFormation,
  seed = 20261212,
  heroMap = HERO_MAP,
  enemyHeroMap = heroMap,
  maxRounds = MAX_ROUNDS,
  assist = []
}) {
  if (!Number.isInteger(maxRounds) || maxRounds < 1 || maxRounds > 1000) {
    throw new Error(`最大回合数参数非法：${maxRounds}（须为 1–1000 的整数）`);
  }
  const playerCheck = validateFormation(playerFormation, heroMap, {
    requireAtLeastOneStarter: true
  });
  if (!playerCheck.ok) {
    throw new Error(`我方编队非法：${playerCheck.errors.join("；")}`);
  }
  const enemyCheck = validateFormation(enemyFormation, enemyHeroMap, {
    requireAtLeastOneStarter: true
  });
  if (!enemyCheck.ok) {
    throw new Error(`敌方编队非法：${enemyCheck.errors.join("；")}`);
  }

  heroMap = battleRoster(heroMap, playerFormation, assist);
  const rng = createRng(seed);
  const events = [];

  // 场上当前活跃席位单位列表（保留原始 slotIndex 0..2，空席不占单位）
  const activeUnits = [];
  // 全部参战过（含已阵亡）的独立单位档案
  const allUnits = [];

  const registerStarterSide = (side, formation) => {
    for (let slotIndex = 0; slotIndex < MAX_STARTERS; slotIndex += 1) {
      const sq = formation.starters[slotIndex];
      if (sq && sq.mainId) {
        const unit = buildUnit({
          side,
          origin: "starter",
          originIndex: slotIndex,
          slotIndex,
          squad: sq,
          heroMap: side === "player" ? heroMap : enemyHeroMap
        });
        activeUnits.push(unit);
        allUnits.push(unit);
      }
    }
  };
  registerStarterSide("player", playerFormation);
  registerStarterSide("enemy", enemyFormation);

  // 双方后备有序队列（FIFO）
  const reserveQueues = {
    player: (playerFormation.reserves || []).map((squad, idx) => ({
      reserveIndex: idx,
      squad
    })),
    enemy: (enemyFormation.reserves || []).map((squad, idx) => ({
      reserveIndex: idx,
      squad
    }))
  };

  const getReservesSnapshot = () => ({
    player: reserveQueues.player.map((item) =>
      snapshotReserveEntry("player", item.reserveIndex, item.squad, heroMap)
    ),
    enemy: reserveQueues.enemy.map((item) =>
      snapshotReserveEntry("enemy", item.reserveIndex, item.squad, enemyHeroMap)
    )
  });

  const initialReserves = getReservesSnapshot();

  events.push({
    type: "battle_start",
    round: 0,
    seed: rng.seed,
    maxStarters: MAX_STARTERS,
    units: activeUnits.map(snapshotUnit),
    reserves: initialReserves
  });

  // 开战被动初始化（仅首发场上单位判定，后备待命期间不判定；按固定席位顺序，先于首轮统率排序）
  const initOrder = [...activeUnits].sort((a, b) => a.seatOrder - b.seatOrder);
  for (const unit of initOrder) {
    applyPassiveSkill(unit, rng, events, 0);
    applyOpeningGear(unit, events, 0);
  }
  applyTeamOpeningGear(activeUnits, events, 0);

  const initialUnits = activeUnits.map(snapshotUnit);

  let winner = getWinner(activeUnits, reserveQueues);
  let lastRound = 0;

  /**
   * 阵亡后替补补位流程（FIFO）：
   * 1) 弹出己方队首后备
   * 2) 创建全新独立单位对象补入原 slotIndex（满兵、零继承状态）
   * 3) 发射 reserve_enter
   * 4) 独立判定一次入场被动（孙权·制衡，使用当前 round，幂等防叠加）
   */
  const tryDeployReserve = (defeatedUnit, round) => {
    const queue = reserveQueues[defeatedUnit.side];
    if (!queue || queue.length === 0) return null;

    const nextItem = queue.shift();
    const enteringUnit = buildUnit({
      side: defeatedUnit.side,
      origin: "reserve",
      originIndex: nextItem.reserveIndex,
      slotIndex: defeatedUnit.slotIndex,
      squad: nextItem.squad,
      heroMap: defeatedUnit.side === "player" ? heroMap : enemyHeroMap
    });

    // 从场上活跃列表中移除已阵亡单位，换入全新替补对象（不覆盖、不复用旧对象）
    const oldIdx = activeUnits.indexOf(defeatedUnit);
    if (oldIdx >= 0) {
      activeUnits.splice(oldIdx, 1, enteringUnit);
    } else {
      activeUnits.push(enteringUnit);
    }
    allUnits.push(enteringUnit);

    events.push({
      type: "reserve_enter",
      round,
      side: enteringUnit.side,
      slotIndex: enteringUnit.slotIndex,
      defeatedUnitId: defeatedUnit.id,
      defeatedUnitName: defeatedUnit.name,
      unit: snapshotUnit(enteringUnit),
      remainingReserves: getReservesSnapshot()[enteringUnit.side]
    });

    // 替补入场时独立判定一次被动技（如孙权·制衡）
    applyPassiveSkill(enteringUnit, rng, events, round);
    applyOpeningGear(enteringUnit, events, round);
    applyTeamOpeningGear(activeUnits, events, round);

    return enteringUnit;
  };

  /**
   * 统一伤害入口：
   * 伤害结算 → 若致死：hp=0/alive=false/清状态 → unit_defeated → 郭嘉遗计必发(仅护当前场上队友，不含即将入场替补)
   * → 己方后备 FIFO 补入原 slotIndex → reserve_enter → 入场被动判定 → 检查胜负
   */
  // 普通伤害和回合初灼烧共用阵亡结算。先处理场上被动和遗计，再让后备入场。
  function onDefeat(defender, round, attacker, counterUsed) {
    for (const unit of activeUnits) {
      const fate = unit.skills[SKILL_TYPES.PASSIVE]?.skill;
      if (unit.alive && fate?.kind === "tian_ming" && fate.tier === 5) {
        const gain = Math.max(1, Math.round(unit.baseStats.intellect * 0.1));
        unit.passiveGain.intellect += gain;
        changeStat(unit, "intellect", gain, fate.name, events, round);
      }
    }
    if (!counterUsed) triggerDeathCounterIfApplicable({ defender, units:activeUnits, events, round, attacker, applyDamage });
    tryDeployReserve(defender, round);
  }

  const applyDamage = ({
    attacker,
    target,
    intellectOverride,
    multiplier = 1.0,
    statKey = null,
    source = "normal",
    skillName = "普攻",
    round,
    counterWindow = null,
    hitIndex = null,
    totalHits = null,
    fixedDamage = null,
    element = null,
    ignoreGuard = false,
    chaining = false,
    defenseDivisor = 1,
    combo = false
  }) => {
    if (!attacker || !target || !target.alive) return 0;

    const dodgeGear = !ignoreGuard && !gearIgnoresDodge(attacker) && gearDodge(target, source, rng);
    if (dodgeGear) {
      events.push({
        type: "gear_trigger", round, actorId: target.id, actorName: target.name,
        targetId: attacker.id, targetName: attacker.name, gearName: dodgeGear,
        detail: "闪避本次攻击", dodged: true
      });
      if (dodgeGear === "绝影" && target.alive && attacker.alive) {
        applyDamage({
          attacker: target, target: attacker, multiplier: 0.4, statKey: "might",
          source: "counter", skillName: "绝影", round, chaining: true
        });
      }
      return 0;
    }

    const guard = target.skills[SKILL_TYPES.COUNTER];
    // 每次施放按受击单位记录判定，闪避不占用，郭嘉未成功时仍可阵亡触发。
    const canCounter = !counterWindow?.has(target);
    if (canCounter && guard?.skill.kind === "tian_xiang") counterWindow?.set(target,false);
    if (canCounter && !ignoreGuard && guard?.skill.kind === "tian_xiang" && ["normal","attack","control"].includes(source)
        && triggers(guard.skill,rng,round)) {
      counterWindow?.set(target,true);
      const {skill,hero} = guard;
      events.push({type:"skill_trigger",round,actorId:target.id,actorName:target.name,
        targetId:attacker.id,targetName:attacker.name,skillId:skill.id,skillName:skill.name,
        skillType:skill.type,sourceHeroName:hero.name,prevented:true});
      applyDamage({attacker:target,target:attacker,multiplier:skill.damageMultiplier,
        statKey:"intellect",source:"counter",skillName:skill.name,round});
      if (skill.tier===5 && attacker.alive) {
        attacker.fragrant = true;
        events.push({type:"fragrance",round,targetId:attacker.id,targetName:attacker.name,active:true});
      }
      return 0;
    }
    const usedDealBonus = attacker.nextDealBonus;
    const usedDealPenalty = attacker.nextDealPenalty;
    const usedTakenReduction = target.nextTakenReduction;

    const passive = attacker.skills[SKILL_TYPES.PASSIVE]?.skill;
    if (passive?.kind === "beng_huai") {
      if (tyrant(attacker, passive)) multiplier *= 1.2;
      multiplier *= 1 + passive.rage * (1 - attacker.hp / attacker.maxHp);
    }
    const calc = fixedDamage == null
      ? calculateDamage(intellectOverride == null ? attacker : {...attacker,intellect:intellectOverride}, target, multiplier, {
        statKey,
        defenseDivisor,
        dealBonus: usedDealBonus,
        dealPenalty: usedDealPenalty,
        takenReduction: usedTakenReduction
      })
      : {
        effectivePower: attacker.might, powerType: "might", powerLabel: "武力",
        rawDamage: fixedDamage, dealBonus: 0, dealPenalty: 0, command: target.command,
        commandReduction: 0, takenReduction: 0, reduction: 0, damage: Math.max(1, Math.round(fixedDamage))
      };
    const geared = modifyDamage({ attacker, target, source, skillName, calc, rng, element, events, round });
    calc.damage = geared.damage;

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

    const damage = target.fragrant ? Math.round(calc.damage * 1.35) : calc.damage;
    if (damage <= 0) {
      events.push({
        type: "gear_trigger", round, actorId: target.id, actorName: target.name,
        gearName: "护盾", detail: "护盾完全抵消本次伤害", targetId: attacker.id, targetName: attacker.name
      });
      return 0;
    }
    if (target.fragrant) {
      target.fragrant = false;
      events.push({type:"fragrance",round,targetId:target.id,targetName:target.name,active:false});
    }
    const actualDamage = Math.min(target.hp, damage);
    target.hp = Math.max(0, target.hp - actualDamage);
    if (target.hp <= 0) preventFatalGear(target, events, round);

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
        slotIndex: target.slotIndex,
        byId: attacker.id,
        byName: attacker.name,
        source
      });

      onDefeat(target, round, attacker, counterWindow?.get(target));

      // 补位完成后再检查胜负（场上存活为 0 且后备剩余为 0 才判负）
      winner = getWinner(activeUnits, reserveQueues);
      afterDamage({ attacker, target, actualDamage, source, skillName, events, round, applyDamage, units: activeUnits, chaining, element });
      afterHitControl({ attacker, target, rng, events, round, source });
      return actualDamage;
    }

    afterDamage({ attacker, target, actualDamage, source, skillName, events, round, applyDamage, units: activeUnits, chaining, element });
    afterHitControl({ attacker, target, rng, events, round, source });

    // 受击者存活：判定允许来源的卖血技
    const triggered = canCounter && tryTriggerCounterOnDamaged({
      defender: target,
      attacker,
      damageSource: source,
      actualDamage,
      units: activeUnits,
      rng,
      events,
      round,
      applyDamage
    });

    if (canCounter) counterWindow?.set(target,triggered);
    winner = getWinner(activeUnits, reserveQueues);
    return actualDamage;
  };

  for (let round = 1; round <= maxRounds && !winner; round += 1) {
    lastRound = round;
    events.push({ type: "round_start", round });

    // 回合初快照当前场上存活单位，按生效统率降序，同统率按六席固定顺序；
    // 本回合中新入场的替补不在本次 turnOrder 快照内，下回合起参与排序。
    applyRoundGear({
      units: activeUnits, events, round, applyDamage, rng,
      onDefeat
    });
    winner = getWinner(activeUnits, reserveQueues);
    if (winner) break;

    const turnOrder = sortTurnOrder(activeUnits.filter((u) => u.alive), round);

    for (const actor of turnOrder) {
      const skill = actor.skills[SKILL_TYPES.PASSIVE]?.skill;
      if (skill?.kind === "zhi_heng" && skill.tier === 5) {
        addOneShotStatus({ actor, target:actor, field:"nextTakenReduction",
          amount:actor.intellect * 0.35, skillName:skill.name, events, round });
      }
    }
    for (const actor of turnOrder) {
      if (!actor.alive || winner) continue;

      let target = selectTarget(actor, activeUnits);
      if (!target) {
        winner = getWinner(activeUnits, reserveQueues);
        break;
      }

      if (actor.skipTurns > 0) {
        actor.skipTurns--;
        events.push({type:"seal",round,targetId:actor.id,targetName:actor.name,remaining:actor.skipTurns,skipped:true});
        continue;
      }
      actor.acting = true;
      takeAction(actor, target);
      endAction(actor, events, round);
      const passive = actor.skills[SKILL_TYPES.PASSIVE]?.skill;
      if (actor.alive && passive?.kind === "beng_huai" && !tyrant(actor, passive)) {
        applySelfCost(actor, passive.selfCostRatio, passive.name, events, round);
      }
      if (winner) break;
    }

    function confuse(actor, target, skill, chance) {
      if (!target.alive || skill.tier !== 5 || !rng.roll(chance)) return;
      tryConfuse(target, events, round, {
        actorId:actor.id,actorName:actor.name,skillName:skill.name
      });
    }

    function takeAction(actor, target) {
      if (actor.confused) {
        actor.confused = false;
        const allies = activeUnits.filter(u=>u.alive && u.side===actor.side && u!==actor);
        const misfire = allies.length && rng.roll(0.5);
        events.push({type:"confusion",round,targetId:actor.id,targetName:actor.name,active:false});
        if (misfire) {
          target = allies[Math.floor(rng.next()*allies.length)];
          return basicAttack(actor,target);
        }
      }
      target = applyPreActionGear({ actor, target, rng, events, round, applyDamage, units: activeUnits }) || target;
      if (!actor.alive) return;
      if (!target.alive) {
        target = selectTarget(actor, activeUnits);
        if (!target) {
          winner = getWinner(activeUnits, reserveQueues);
          return;
        }
      }

      // 1. 攻击前控场技
      executePreAttackControl({
        actor,
        target,
        units: activeUnits,
        confuse,
        rng,
        events,
        round,
        applyDamage
      });

      if (!actor.alive || winner) {
        return;
      }

      // 反间击杀原目标后（即使敌方新替补补入该席位），重新选择当前合法存活目标
      if (!target.alive) {
        target = selectTarget(actor, activeUnits);
        if (!target) {
          winner = getWinner(activeUnits, reserveQueues);
          return;
        }
      }

      // 2. 攻击技替代普攻判定
      const attackEntry = tryRollAttackSkill(actor, rng, round);

      if (!attackEntry) return basicAttack(actor,target);

      function basicAttack(actor,target) {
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
        // 雷击仅拦截普攻，闪避不消耗双方的下一次伤害状态。
        const counter = target.skills[SKILL_TYPES.COUNTER];
        if (counter?.skill.kind === "lei_ji" && triggers(counter.skill, rng, round)) {
          const { skill, hero } = counter;
          const enemies = getLivingEnemiesSorted(target, activeUnits);
          const struck = enemies.length === 1 ? enemies[0] : enemies[Math.floor(rng.next() * enemies.length)];
          events.push({ type: "skill_trigger", round, actorId: target.id, actorName: target.name,
            targetId: struck.id, targetName: struck.name, skillId: skill.id, skillName: skill.name,
            skillType: skill.type, sourceHeroName: hero.name, dodged: true });
          applyDamage({ attacker: target, target: struck, multiplier: skill.damageMultiplier,
            statKey: "command", source: "counter", skillName: skill.name, round });
          const second = enemies.find(u => u !== struck);
          if (skill.tier === 5 && second) applyDamage({ attacker:target, target:second, multiplier:0.8,
            statKey:"command", source:"counter", skillName:skill.name, round });
          return;
        }
        applyDamage({
          attacker: actor,
          target,
          multiplier: 1.0,
          statKey: null,
          source: "normal",
          skillName: "普攻",
          round
        });
        afterActionCombo({ actor, target, rng, events, round, applyDamage, source: "normal" });
        return;
      }

      const { skill, hero } = attackEntry;

      if (skill.kind === "wu_sheng") {
        const second = skill.tier === 5 && getLivingEnemiesSorted(actor, activeUnits).find(u => u !== target);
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
        if (second && !target.alive && actor.alive) applyDamage({ attacker:actor, target:second,
          multiplier:1.2, statKey:"might", source:"attack", skillName:skill.name, round });
        afterActionCombo({ actor, target, rng, events, round, applyDamage, source: "attack" });
      } else if (skill.kind === "lian_ying" || skill.kind === "pao_xiao" || skill.kind === "single_strike") {
        const focus = { wu_shuang:"might", hu_zhao:"command", zhen_du:"intellect", man_chong:"hp" }[skill.id];
        if (focus) {
          target = getLivingEnemiesSorted(actor, activeUnits).sort((a,b) => b[focus]-a[focus])[0];
        } else if (skill.id === "cheng_sheng") {
          target = getLivingEnemiesSorted(actor, activeUnits)
            .sort((a,b) => a.hp * b.maxHp - b.hp * a.maxHp || a.slotIndex - b.slotIndex)[0];
        }
        const totalHits = skill.minHits ? rollHits(skill,rng) : skill.kind === "single_strike" ? 1 : skill.hits || 3;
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
        // 锁定原单位 target：原目标阵亡立即停段，不波及刚补位的新替补
        const counterWindow = new Map();
        for (let hit = 1; hit <= totalHits; hit += 1) {
          if (!actor.alive || !target.alive || winner) break;
          applyDamage({
            attacker: actor,
            target,
            multiplier: skill.multiplier,
            statKey: skill.stat === "intellect" ? "intellect" : "might",
            source: "attack",
            skillName: skill.name,
            round,
            defenseDivisor: skill.kind === "lian_ying" ? 5 : 1,
            counterWindow, hitIndex: hit,
            totalHits
          });
        }
        afterActionCombo({ actor, target, rng, events, round, applyDamage, source: "attack" });
      } else if (skill.kind === "huo_ji") {
        // 施放瞬间快照当前场上存活敌将，逐个结算，途中补位的新替补不受本次火计影响
        const enemySnapshot = getLivingEnemiesSorted(actor, activeUnits);
        events.push({
          type: "skill_trigger",
          round,
          actorId: actor.id,
          actorName: actor.name,
          targetId: enemySnapshot[0]?.id || target.id,
          targetName: enemySnapshot.map((e) => e.name).join("、"),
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
          targetId: enemySnapshot[0]?.id || target.id,
          targetName: enemySnapshot.map((e) => e.name).join("、"),
          source: "attack",
          actionName: skill.name
        });
        for (const enemyTarget of enemySnapshot) {
          if (!actor.alive || !enemyTarget.alive || winner) break;
          applyDamage({
            attacker: actor,
            target: enemyTarget,
            multiplier: skill.multiplier,
            statKey: "intellect",
            source: "attack",
            skillName: skill.name,
            round,
            element: skill.kind === "huo_ji" ? "fire" : null
          });
          if (skill.id === "luan_ji") confuse(actor,enemyTarget,skill,0.4);
          else if (skill.tier === 5 && actor.alive) addOneShotStatus({ actor, target:enemyTarget,
            field:"nextDealPenalty", amount:actor.intellect * 0.4, skillName:skill.name, events, round });
        }
        afterActionCombo({ actor, target: enemySnapshot.find(u => u.alive) || target, rng, events, round, applyDamage, source: "attack" });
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
        const paid = applySelfCost(actor, skill.selfCostRatio, skill.name, events, round, 1);
        if (skill.tier === 5) addOneShotStatus({ actor, target:actor, field:"nextTakenReduction",
          amount:paid * 2, skillName:skill.name, events, round });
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
        afterActionCombo({ actor, target, rng, events, round, applyDamage, source: "attack" });
      }
    }

    events.push({ type: "round_end", round });
    if (winner) break;
  }

  if (!winner) {
    winner = "draw";
  }

  const finalUnits = activeUnits.map(snapshotUnit);
  const allFinalUnits = allUnits.map(snapshotUnit);
  const remainingReserves = getReservesSnapshot();

  events.push({
    type: "battle_end",
    round: lastRound,
    winner,
    reason: lastRound >= maxRounds && winner === "draw" ? "max_rounds" : "eliminated",
    units: finalUnits,
    remainingReserves
  });

  return {
    seed: rng.seed,
    winner,
    rounds: lastRound,
    initialUnits,
    initialReserves,
    finalUnits,
    allFinalUnits,
    remainingReserves,
    events
  };
}

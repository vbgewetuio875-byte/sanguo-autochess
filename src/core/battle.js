// 2v2 回合制自动战斗核心引擎（纯 JS、确定性事件流、零 DOM / 真实时间依赖）

import { HERO_MAP, SKILL_TYPES, getHeroById } from "./heroes.js";
import {
  MAX_ROUNDS,
  getSquadBaseStats,
  getSquadSkillSlots,
  validateFormation
} from "./rules.js";
import { createRng } from "./rng.js";
import {
  applyPassiveSkill,
  tryRollAttackSkill,
  tryTriggerControlSkill,
  tryTriggerCounterSkill
} from "./skills.js";

function buildUnit(side, slotIndex, squad, heroMap) {
  const mainHero = getHeroById(squad.mainId, heroMap);
  const baseStats = getSquadBaseStats(squad, heroMap);
  const skills = getSquadSkillSlots(squad, heroMap);
  const deputies = (squad.deputyIds || [])
    .map((id) => getHeroById(id, heroMap))
    .filter(Boolean);

  // 同速固定席位顺序：player-0(0), enemy-0(1), player-1(2), enemy-1(3)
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
    maxHp: baseStats.hp,
    hp: baseStats.hp,
    atk: baseStats.atk,
    speed: baseStats.speed,
    alive: true,
    stunned: false,
    passiveApplied: false,
    skills
  };
}

function snapshotUnit(unit) {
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
    hp: unit.hp,
    maxHp: unit.maxHp,
    atk: unit.atk,
    speed: unit.speed,
    alive: unit.alive,
    stunned: unit.stunned,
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
            heroName: unit.skills[SKILL_TYPES.CONTROL].hero.name,
            timing: unit.skills[SKILL_TYPES.CONTROL].skill.timing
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

  // 开战被动技初始化（按固定席位顺序，绝不重复叠加）
  const initOrder = [...units].sort((a, b) => a.seatOrder - b.seatOrder);
  for (const unit of initOrder) {
    applyPassiveSkill(unit, events);
  }

  const initialUnits = units.map(snapshotUnit);

  let winner = getWinner(units);
  let lastRound = 0;

  const applyDamage = (attacker, target, rawDamage, source, skillName, round) => {
    if (!target.alive) return 0;
    const damage = Math.max(0, Math.round(rawDamage));
    const actualDamage = Math.min(target.hp, damage);
    target.hp -= actualDamage;

    events.push({
      type: "damage",
      round,
      actorId: attacker.id,
      actorName: attacker.name,
      targetId: target.id,
      targetName: target.name,
      source,
      skillName: skillName || "普攻",
      amount: actualDamage,
      hp: target.hp,
      maxHp: target.maxHp
    });

    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      target.stunned = false;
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
    }
    return actualDamage;
  };

  for (let round = 1; round <= maxRounds && !winner; round += 1) {
    lastRound = round;
    events.push({ type: "round_start", round });

    const turnOrder = units
      .filter((u) => u.alive)
      .sort((a, b) => {
        if (b.speed !== a.speed) return b.speed - a.speed;
        return a.seatOrder - b.seatOrder;
      });

    for (const actor of turnOrder) {
      if (!actor.alive) continue;

      // 检查眩晕：跳过本次行动并消耗眩晕状态
      if (actor.stunned) {
        actor.stunned = false;
        events.push({
          type: "stun_skip",
          round,
          unitId: actor.id,
          unitName: actor.name,
          side: actor.side
        });
        continue;
      }

      const target = selectTarget(actor, units);
      if (!target) {
        winner = getWinner(units);
        break;
      }

      // 1. 前置控场技
      tryTriggerControlSkill(actor, target, "before", rng, events, round);

      // 2. 攻击技替代普攻判定
      const attackEntry = tryRollAttackSkill(actor, rng);
      let damageSource = "normal";
      let rawDamage = actor.atk;
      let actionName = "普攻";

      if (attackEntry) {
        damageSource = "attack";
        rawDamage = Math.max(1, Math.round(actor.atk * attackEntry.skill.multiplier));
        actionName = attackEntry.skill.name;
        events.push({
          type: "skill_trigger",
          round,
          actorId: actor.id,
          actorName: actor.name,
          targetId: target.id,
          targetName: target.name,
          skillId: attackEntry.skill.id,
          skillName: attackEntry.skill.name,
          skillType: SKILL_TYPES.ATTACK,
          sourceHeroName: attackEntry.hero.name
        });
      }

      events.push({
        type: "attack_action",
        round,
        actorId: actor.id,
        actorName: actor.name,
        targetId: target.id,
        targetName: target.name,
        source: damageSource,
        actionName
      });

      // 3. 结算伤害并立即检查死亡与胜负
      const actualDamage = applyDamage(
        actor,
        target,
        rawDamage,
        damageSource,
        actionName,
        round
      );

      winner = getWinner(units);
      if (winner) break;

      // 4. 卖血技判定（仅普攻造成实际伤害且受击者存活时触发）
      tryTriggerCounterSkill({
        defender: target,
        attacker: actor,
        damageSource,
        actualDamage,
        rng,
        events,
        round,
        applyDamage: (d, a, dmg, src, sName) =>
          applyDamage(d, a, dmg, src, sName, round)
      });

      winner = getWinner(units);
      if (winner) break;

      // 5. 后置控场技（行动者未因反击阵亡且目标存活时判定）
      if (actor.alive && target.alive) {
        tryTriggerControlSkill(actor, target, "after", rng, events, round);
      }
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

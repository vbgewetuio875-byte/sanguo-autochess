import { GEAR } from "./equipment.js";
import { addOneShotStatus } from "./skills.js";
import { roundScaled } from "./rules.js";

export function gearIds(unit) {
  return new Set((unit?.gear || []).map((item) => item.template || item.id).filter(Boolean));
}

export function hasGear(unit, id) {
  return gearIds(unit).has(id);
}

export function attachGear(unit, hero) {
  const worn = Array.isArray(hero?.gear) ? hero.gear : [];
  unit.gear = worn.map((item) => ({
    template: item.template || item.id,
    name: item.name || GEAR[item.template || item.id]?.name || "",
    effect: item.effect || GEAR[item.template || item.id]?.effect || "",
    level: item.level || 1
  }));
  unit.gearShield = 0;
  unit.burn = 0;
  unit.healFactor = 1;
  unit.firstHitGuard = hasGear(unit, "mount3_jingfan");
  unit.controlImmune = hasGear(unit, "armor3_tortoise");
  unit.gearNames = unit.gear.map((item) => item.name).filter(Boolean);
  unit.gearEffects = unit.gear.map((item) => item.effect).filter(Boolean);
}

export function trySeal(target, events, round, turns = 1) {
  if (!target?.alive) return false;
  if (target.controlImmune) {
    log(events, round, target, "玄武盾", "免疫跳过行动");
    healUnit(target, roundScaled(target.command, 0.18), events, round, target, "玄武盾");
    return false;
  }
  target.skipTurns = Math.max(target.skipTurns || 0, turns);
  events.push({ type: "seal", round, targetId: target.id, targetName: target.name, remaining: target.skipTurns });
  return true;
}

export function tryConfuse(target, events, round, extra = {}) {
  if (!target?.alive) return false;
  if (target.controlImmune) {
    log(events, round, target, "玄武盾", "免疫混乱");
    healUnit(target, roundScaled(target.command, 0.18), events, round, target, "玄武盾");
    return false;
  }
  target.confused = true;
  events.push({
    type: "confusion", round, targetId: target.id, targetName: target.name, active: true, ...extra
  });
  return true;
}

export function preventFatalGear(target, events, round) {
  if (!target || target.hp > 0) return false;
  if (hasGear(target, "armor3") && !target.qinglongSaved) {
    target.hp = 1;
    target.alive = true;
    target.qinglongSaved = true;
    log(events, round, target, "青龙铠", "青龙护体，保留 1 点兵力");
    return true;
  }
  return false;
}

export function afterSurviveGear(target, events, round) {
  if (!target?.alive) return;
  if (hasGear(target, "mount3_dilu") && !target.diluSaved && target.hp * 10 < target.maxHp * 3) {
    target.diluSaved = true;
    const amount = Math.max(1, Math.round(target.maxHp * 0.18));
    healUnit(target, amount, events, round, target, "的卢");
    log(events, round, target, "的卢", "跃溪急救，回复兵力");
  }
}

function log(events, round, actor, gearName, detail, extra = {}) {
  events.push({
    type: "gear_trigger",
    round,
    actorId: actor.id,
    actorName: actor.name,
    gearName,
    detail,
    ...extra
  });
}

function living(units, side, exceptId) {
  return units.filter((unit) => unit.alive && unit.side === side && unit.id !== exceptId)
    .sort((a, b) => a.slotIndex - b.slotIndex);
}

export function healUnit(unit, amount, events, round, actor, skillName) {
  if (!unit?.alive || amount <= 0) return 0;
  const scaled = Math.max(0, Math.round(amount * (unit.healFactor ?? 1)));
  const actual = Math.min(Math.max(0, unit.maxHp - unit.hp), scaled);
  if (actual <= 0) return 0;
  unit.hp += actual;
  events.push({
    type: "heal",
    round,
    actorId: actor.id,
    actorName: actor.name,
    targetId: unit.id,
    targetName: unit.name,
    source: "gear",
    skillName,
    amount: actual,
    hp: unit.hp,
    maxHp: unit.maxHp
  });
  return actual;
}

export function applyOpeningGear(unit, events, round) {
  if (!unit?.alive) return;
  if (hasGear(unit, "mount2_wuzhui")) {
    unit.command += 10;
    log(events, round, unit, "乌骓", "统率提高 10 点");
  }
  if (hasGear(unit, "mount3_baihu")) {
    unit.command += 18;
    unit.baihuLead = true;
    log(events, round, unit, "白鹄", "统率提高 18 点，首回合优先");
  }
  if (hasGear(unit, "pouch2_sanlue")) {
    unit.intellect = Math.round(unit.intellect * 1.08);
    log(events, round, unit, "三略", "智力提高 8%");
  }
  if (hasGear(unit, "armor2_taiping")) {
    const amount = roundScaled(unit.command, 0.5);
    unit.nextTakenReduction = Math.min(300, (unit.nextTakenReduction || 0) + amount);
    events.push({
      type: "status_apply", round, actorId: unit.id, actorName: unit.name,
      targetId: unit.id, targetName: unit.name, skillName: "太平要术",
      field: "nextTakenReduction", amount, applied: amount, value: unit.nextTakenReduction,
      statuses: { nextDealBonus: unit.nextDealBonus, nextDealPenalty: unit.nextDealPenalty, nextTakenReduction: unit.nextTakenReduction }
    });
    log(events, round, unit, "太平要术", `获得受击减免 ${amount}`);
  }
  if (hasGear(unit, "armor3_taipingshu")) {
    unit.gearShield += roundScaled(unit.intellect, 0.8);
    log(events, round, unit, "太平天书", `获得护盾 ${unit.gearShield}`);
  }
  if (hasGear(unit, "mount3_jingfan")) {
    const shield = Math.max(1, Math.round(unit.maxHp * 0.15));
    unit.gearShield += shield;
    log(events, round, unit, "惊帆", `获得护盾 ${shield}`);
  }
  if (hasGear(unit, "mount3")) {
    unit.might += 12;
    unit.chituRush = true;
    log(events, round, unit, "赤兔", "武力提高 12 点，首回合伤害提高");
  }
  if (hasGear(unit, "mount3_feidian")) {
    const shield = Math.max(1, Math.round(unit.maxHp * 0.12));
    unit.gearShield += shield;
    log(events, round, unit, "爪黄飞电", `获得护盾 ${shield}`);
  }
}

export function applyRoundGear({ units, events, round, applyDamage, onDefeat, rng }) {
  for (const unit of units.filter((item) => item.alive)) {
    unit.healFactor = 1;
    if (unit.floodSlow) {
      unit.command += unit.floodSlow;
      unit.floodSlow = 0;
    }
  }
  const cutters = units.filter((unit) => unit.alive && hasGear(unit, "pouch3_bingliang"));
  for (const cutter of cutters) {
    for (const enemy of living(units, cutter.side === "player" ? "enemy" : "player")) {
      enemy.healFactor = 0.5;
      addOneShotStatus({
        actor: cutter, target: enemy, field: "nextDealPenalty",
        amount: roundScaled(cutter.intellect, 0.18), skillName: "兵粮寸断", events, round
      });
    }
    log(events, round, cutter, "兵粮寸断", "压制敌方回复并降低其下次输出");
  }

  for (const unit of units.filter((item) => item.alive && item.burn > 0)) {
    const raw = unit.burn;
    unit.burn = 0;
    const fire = hasGear(unit, "armor3_tengjia") ? Math.round(raw * 1.4) : raw;
    const actual = Math.min(unit.hp, Math.max(1, fire));
    unit.hp = Math.max(0, unit.hp - actual);
    events.push({
      type: "damage", round, actorId: unit.id, actorName: unit.name,
      targetId: unit.id, targetName: unit.name, source: "gear", skillName: "灼烧",
      rawDamage: raw, dealBonus: 0, dealPenalty: 0, command: unit.command,
      reduction: 0, takenReduction: 0, amount: actual, hp: unit.hp, maxHp: unit.maxHp
    });
    log(events, round, unit, "灼烧", `受到灼烧伤害 ${actual}`);
    if (unit.hp <= 0 && !preventFatalGear(unit, events, round)) {
      unit.hp = 0;
      unit.alive = false;
      unit.nextDealBonus = 0;
      unit.nextDealPenalty = 0;
      unit.nextTakenReduction = 0;
      events.push({
        type: "unit_defeated", round, unitId: unit.id, unitName: unit.name,
        side: unit.side, slotIndex: unit.slotIndex, byId: unit.id, byName: "灼烧", source: "gear"
      });
      onDefeat?.(unit, round);
    } else {
      afterSurviveGear(unit, events, round);
    }
  }

  for (const unit of units.filter((item) => item.alive)) {
    if (hasGear(unit, "armor3_trigrams")) {
      const amount = roundScaled(unit.command, 0.2);
      unit.nextTakenReduction = Math.min(300, (unit.nextTakenReduction || 0) + amount);
      events.push({
        type: "status_apply", round, actorId: unit.id, actorName: unit.name,
        targetId: unit.id, targetName: unit.name, skillName: "八卦阵",
        field: "nextTakenReduction", amount, applied: amount, value: unit.nextTakenReduction,
        statuses: { nextDealBonus: unit.nextDealBonus, nextDealPenalty: unit.nextDealPenalty, nextTakenReduction: unit.nextTakenReduction }
      });
      log(events, round, unit, "八卦阵", `获得受击减免 ${amount}`);
    }
    if (hasGear(unit, "pouch3") && rng?.roll(0.4)) {
      const enemies = living(units, unit.side === "player" ? "enemy" : "player");
      if (enemies.length) {
        const struck = enemies[Math.floor((rng.next?.() ?? 0) * enemies.length)] || enemies[0];
        log(events, round, unit, "闪电", "雷击敌军", { targetId: struck.id, targetName: struck.name });
        applyDamage({
          attacker: unit, target: struck, multiplier: 0.7, statKey: "intellect",
          source: "gear", skillName: "闪电", round
        });
      }
    }
    if (hasGear(unit, "pouch2_dunjia")) {
      healUnit(unit, roundScaled(unit.intellect, 0.15), events, round, unit, "遁甲天书");
      log(events, round, unit, "遁甲天书", "回合开始回复兵力");
    }
    if (hasGear(unit, "armor3_taipingshu")) {
      healUnit(unit, roundScaled(unit.intellect, 0.2), events, round, unit, "太平天书");
      log(events, round, unit, "太平天书", "回合开始回复兵力");
    }
    if (hasGear(unit, "pouch3_wugu")) {
      for (const ally of units.filter((item) => item.alive && item.side === unit.side)) {
        healUnit(ally, roundScaled(unit.intellect, 0.18), events, round, unit, "五谷丰登");
      }
      log(events, round, unit, "五谷丰登", "为己方全体回复兵力");
    }
    if (hasGear(unit, "pouch3_huoshao")) {
      const enemies = living(units, unit.side === "player" ? "enemy" : "player");
      log(events, round, unit, "火烧连营", "点燃敌方连营", { targetName: enemies.map((e) => e.name).join("、") });
      for (const enemy of enemies) {
        if (!unit.alive || !enemy.alive) break;
        applyDamage({
          attacker: unit, target: enemy, multiplier: 0.35, statKey: "intellect",
          source: "gear", skillName: "火烧连营", round, element: "fire"
        });
        if (enemy.alive) enemy.burn = Math.max(enemy.burn || 0, roundScaled(unit.intellect, 0.12));
      }
    }
    if (hasGear(unit, "pouch3_qingnang")) {
      unit.skipTurns = 0;
      unit.burn = 0;
      unit.nextDealPenalty = 0;
      unit.confused = false;
      healUnit(unit, roundScaled(unit.intellect, 0.28), events, round, unit, "青囊经");
      if (unit.alive && unit.hp * 10 < unit.maxHp * 3) {
        healUnit(unit, roundScaled(unit.intellect, 0.4), events, round, unit, "青囊经");
        log(events, round, unit, "青囊经", "濒危急救并净化负面状态");
      } else {
        log(events, round, unit, "青囊经", "回复兵力并净化负面状态");
      }
    }
    if (hasGear(unit, "pouch3_shuiyan")) {
      const enemies = living(units, unit.side === "player" ? "enemy" : "player");
      log(events, round, unit, "水淹七军", "洪流冲击敌阵", { targetName: enemies.map((e) => e.name).join("、") });
      for (const enemy of enemies) {
        if (!unit.alive || !enemy.alive) break;
        applyDamage({
          attacker: unit, target: enemy, multiplier: 0.32, statKey: "intellect",
          source: "gear", skillName: "水淹七军", round
        });
        if (!enemy.alive) continue;
        addOneShotStatus({
          actor: unit, target: enemy, field: "nextDealPenalty",
          amount: roundScaled(unit.intellect, 0.2), skillName: "水淹七军", events, round
        });
        const slow = Math.min(8, Math.max(0, enemy.command - 1));
        if (slow > 0) {
          enemy.command -= slow;
          enemy.floodSlow = (enemy.floodSlow || 0) + slow;
        }
      }
    }
  }
}

export function applyPreActionGear({ actor, target, rng, events, round, applyDamage, units }) {
  if (!actor?.alive || !target?.alive) return target;
  if (hasGear(actor, "pouch3_chencang") && rng.roll(0.3) && Array.isArray(units)) {
    const weakest = living(units, actor.side === "player" ? "enemy" : "player")
      .sort((a, b) => a.hp - b.hp || a.slotIndex - b.slotIndex)[0];
    if (weakest) {
      target = weakest;
      actor.chencangAmbush = true;
      log(events, round, actor, "暗度陈仓", "奇袭兵力最低的敌军", { targetId: target.id, targetName: target.name });
    }
  }
  if (hasGear(actor, "pouch3_steal")) {
    const stolenBonus = target.nextDealBonus || 0;
    const stolenShield = target.gearShield || 0;
    if (stolenBonus > 0 || stolenShield > 0) {
      target.nextDealBonus = 0;
      target.gearShield = 0;
      actor.nextDealBonus = Math.min(300, (actor.nextDealBonus || 0) + stolenBonus);
      actor.gearShield = (actor.gearShield || 0) + stolenShield;
      log(events, round, actor, "顺手牵羊", "夺取目标护佑", { targetId: target.id, targetName: target.name });
    } else {
      addOneShotStatus({
        actor, target, field: "nextDealPenalty",
        amount: roundScaled(actor.intellect, 0.22), skillName: "顺手牵羊", events, round
      });
      log(events, round, actor, "顺手牵羊", "牵走目标锐气", { targetId: target.id, targetName: target.name });
    }
  }
  if (hasGear(actor, "pouch3_duel") && applyDamage) {
    log(events, round, actor, "决斗", "发起单挑", { targetId: target.id, targetName: target.name });
    applyDamage({
      attacker: actor, target, multiplier: 0.5, statKey: "might",
      source: "gear", skillName: "决斗", round, chaining: true
    });
    if (actor.alive && target.alive) {
      applyDamage({
        attacker: target, target: actor, multiplier: 0.35, statKey: "might",
        source: "gear", skillName: "决斗", round, chaining: true
      });
    }
    if (!target.alive) return target;
  }
  if (hasGear(actor, "pouch2_liutao") && rng.roll(0.25)) {
    addOneShotStatus({
      actor, target, field: "nextDealPenalty",
      amount: roundScaled(actor.intellect, 0.2), skillName: "六韬", events, round
    });
    log(events, round, actor, "六韬", "削弱目标下次输出", { targetId: target.id, targetName: target.name });
  }
  if (hasGear(actor, "pouch3_guohe")) {
    target.nextTakenReduction = 0;
    target.nextDealBonus = 0;
    target.gearShield = 0;
    addOneShotStatus({
      actor, target, field: "nextDealPenalty",
      amount: roundScaled(actor.intellect, 0.3), skillName: "过河拆桥", events, round
    });
    log(events, round, actor, "过河拆桥", "驱散目标护佑并削弱输出", { targetId: target.id, targetName: target.name });
  }
  if (hasGear(actor, "pouch3_lebu") && rng.roll(0.35)) {
    if (trySeal(target, events, round, 1)) {
      log(events, round, actor, "乐不思蜀", "使目标沉湎，跳过下次行动", { targetId: target.id, targetName: target.name });
    }
  }
  return target;
}

export function gearIgnoresDodge(attacker) {
  return hasGear(attacker, "weapon3_guanshi");
}

export function gearDodge(target, source, rng) {
  if (!target?.alive) return null;
  if (hasGear(target, "mount3_kuaihang") && ["normal", "attack", "control"].includes(source) && rng.roll(0.22)) {
    return "快航";
  }
  if (hasGear(target, "mount2_baixue") && source === "normal" && rng.roll(0.15)) {
    return "白雪";
  }
  if (hasGear(target, "mount3_jueying") && ["normal", "attack", "control"].includes(source) && rng.roll(0.18)) {
    return "绝影";
  }
  return null;
}

export function applyTeamOpeningGear(units, events, round) {
  for (const side of ["player", "enemy"]) {
    const wearer = units.find((unit) => unit.alive && unit.side === side && hasGear(unit, "weapon3_yuxi"));
    if (!wearer) continue;
    let blessed = 0;
    for (const ally of units.filter((unit) => unit.alive && unit.side === side)) {
      if (ally.yuxiBlessed) continue;
      ally.might = Math.round(ally.might * 1.08);
      ally.intellect = Math.round(ally.intellect * 1.08);
      ally.command = Math.round(ally.command * 1.08);
      ally.yuxiBlessed = true;
      blessed += 1;
    }
    if (blessed > 0) log(events, round, wearer, "传国玉玺", "全队武力、智力、统率提高 8%");
  }
  for (const side of ["player", "enemy"]) {
    const king = units.find((unit) => unit.alive && unit.side === side && hasGear(unit, "armor3_king"));
    if (king) {
      let shielded = 0;
      const shield = roundScaled(king.command, 0.28);
      for (const ally of units.filter((unit) => unit.alive && unit.side === side)) {
        if (ally.kingShielded) continue;
        ally.gearShield = (ally.gearShield || 0) + shield;
        ally.kingShielded = true;
        shielded += 1;
      }
      if (shielded > 0) log(events, round, king, "仁王盾", `全队获得护盾 ${shield}`);
    }
    const peach = units.find((unit) => unit.alive && unit.side === side && hasGear(unit, "pouch3_peach"));
    if (peach) {
      let blessed = 0;
      for (const ally of units.filter((unit) => unit.alive && unit.side === side)) {
        if (ally.peachBlessed) continue;
        const extra = Math.max(1, Math.round(ally.maxHp * 0.08));
        ally.maxHp += extra;
        ally.hp += extra;
        ally.peachBlessed = true;
        blessed += 1;
      }
      if (blessed > 0) log(events, round, peach, "桃园结义", "全队兵力上限提高 8%");
    }
  }
}

export function modifyDamage({ attacker, target, source, skillName, calc, rng, element, events, round }) {
  let damage = calc.damage;
  let command = target.command;
  const fire = element === "fire" || skillName === "火计" || skillName === "火烧连营" || skillName === "灼烧" || skillName === "符火";
  const physical = !fire && (source === "normal" || calc.powerType === "might");

  if (hasGear(attacker, "mount3_zixing")) {
    command = Math.round(target.command * 0.7);
    damage = Math.max(1, Math.round(damage * 1.12) + Math.floor((target.command - command) * 0.3));
  }
  if (hasGear(attacker, "weapon3_guanshi")) {
    command = Math.round(command * 0.75);
    damage = Math.max(1, Math.round(damage * 1.15) + Math.floor((target.command - command) * 0.3));
  }
  if (hasGear(attacker, "weapon2_guding") && ["normal", "attack"].includes(source)) {
    damage = Math.max(1, Math.round(damage * 1.12));
  }
  if (hasGear(attacker, "mount2_huangbiao") && source === "normal" && rng.roll(0.18)) {
    damage = Math.max(1, Math.round(damage * 1.3));
    attacker._critGear = "黄骠马";
  }
  if (hasGear(attacker, "mount3_wuyun") && ["normal", "attack"].includes(source) && rng.roll(0.25)) {
    damage = Math.max(1, Math.round(damage * 1.4));
    attacker._critGear = "乌云踏雪";
  }
  if (hasGear(target, "armor2_mingguang") && source === "normal") {
    damage = Math.max(1, Math.round(damage * 0.85));
  }
  if (hasGear(target, "armor3_tengjia")) {
    if (physical) damage = Math.max(1, Math.round(damage * 0.65));
    if (fire) damage = Math.max(1, Math.round(damage * 1.4));
  }
  if (hasGear(target, "armor3_zhuque") && (fire || skillName === "符火")) {
    damage = Math.max(1, Math.round(damage * 0.6));
  }
  if (hasGear(attacker, "weapon3_fan") && (fire || calc.powerType === "intellect")) {
    damage = Math.max(1, Math.round(damage * 1.22));
    if (events) log(events, round, attacker, "朱雀羽扇", "羽扇助火，智力与火攻伤害提高", { targetId: target.id, targetName: target.name });
  }
  if (hasGear(attacker, "weapon3_sky") && target.hp * 10 > target.maxHp * 6) {
    damage = Math.max(1, Math.round(damage * 1.2));
    if (events) log(events, round, attacker, "方天画戟", "破阵强击，伤害提高", { targetId: target.id, targetName: target.name });
  }
  if (attacker?.chituRush && round === 1) {
    damage = Math.max(1, Math.round(damage * 1.15));
    if (events) log(events, round, attacker, "赤兔", "赤兔突袭，首回合伤害提高", { targetId: target.id, targetName: target.name });
  }
  if (attacker?.chencangAmbush) {
    damage = Math.max(1, Math.round(damage * 1.18));
    attacker.chencangAmbush = false;
  }
  if (hasGear(target, "armor3")) {
    damage = Math.max(1, Math.round(damage * 0.88));
    if (events) log(events, round, target, "青龙铠", "青龙护体，伤害降低", { targetId: attacker?.id, targetName: attacker?.name });
  }
  if (hasGear(target, "armor3_trigrams") && (calc.powerType === "intellect" || source === "gear" || fire)) {
    damage = Math.max(1, Math.round(damage * 0.75));
    if (events) log(events, round, target, "八卦阵", "阵法卸去智力与装备伤害", { targetId: attacker?.id, targetName: attacker?.name });
  }
  if (target.firstHitGuard) {
    damage = Math.max(1, Math.round(damage * 0.8));
    target.firstHitGuard = false;
  }
  if (target.gearShield > 0) {
    const absorb = Math.min(target.gearShield, damage);
    target.gearShield -= absorb;
    damage -= absorb;
  }
  if (hasGear(target, "armor3_baiyin")) {
    const cap = Math.max(1, Math.round(target.maxHp * 0.18));
    if (damage > cap) damage = cap;
  }
  return { damage: Math.max(0, damage), fire, physical };
}

export function afterDamage({ attacker, target, actualDamage, source, skillName, events, round, applyDamage, units, chaining, element }) {
  if (actualDamage > 0 && attacker?._critGear) {
    log(events, round, attacker, attacker._critGear, "触发暴击", { targetId: target.id, targetName: target.name });
    attacker._critGear = null;
  }
  if (actualDamage > 0 && attacker?.alive && hasGear(attacker, "weapon3_guanshi") && ["normal", "attack", "control"].includes(source)) {
    log(events, round, attacker, "贯石斧", "破防强击，无视闪避", { targetId: target.id, targetName: target.name });
  }
  const fire = element === "fire" || skillName === "火计" || skillName === "火烧连营" || skillName === "灼烧" || skillName === "符火";
  if (fire && actualDamage > 0 && target?.alive && hasGear(target, "armor3_zhuque")) {
    log(events, round, target, "朱雀冠", "火德护佑并反灼来袭者", { targetId: attacker?.id, targetName: attacker?.name });
    if (attacker?.alive && attacker.id !== target.id) {
      attacker.burn = Math.max(attacker.burn || 0, roundScaled(target.intellect, 0.22));
    }
  }
  if (hasGear(target, "armor3_baiyin") && actualDamage > 0 && target.alive) {
    healUnit(target, Math.max(1, Math.round(actualDamage * 0.25)), events, round, target, "白银狮子");
    log(events, round, target, "白银狮子", "限制单次伤害并回复兵力");
  }
  if (hasGear(target, "armor2_yulin") && actualDamage > 0 && target.alive) {
    healUnit(target, roundScaled(target.command, 0.18), events, round, target, "鱼鳞甲");
    log(events, round, target, "鱼鳞甲", "受击后回复兵力");
  }
  if (!chaining && attacker?.alive && actualDamage > 0 && hasGear(attacker, "pouch3_tiesuo")) {
    const other = living(units, target.side, target.id)[0];
    if (other) {
      const chain = Math.max(1, Math.round(actualDamage * 0.3));
      log(events, round, attacker, "铁索连环", `伤害传导 ${chain}`, { targetId: other.id, targetName: other.name });
      applyDamage({
        attacker, target: other, multiplier: 0, source: "gear",
        skillName: "铁索连环", round, fixedDamage: chain, chaining: true, ignoreGuard: true
      });
    }
  }
  if (attacker?.alive && target.alive && actualDamage > 0 && ["normal", "attack", "control"].includes(source)) {
    if (hasGear(attacker, "weapon2_qixing")) {
      addOneShotStatus({
        actor: attacker, target, field: "nextDealPenalty",
        amount: roundScaled(attacker.might, 0.25), skillName: "七星宝刀", events, round
      });
      log(events, round, attacker, "七星宝刀", "刺中要害，降低目标下次输出", { targetId: target.id, targetName: target.name });
    }
    if (hasGear(attacker, "weapon3_hanbing") && source !== "gear") {
      // freeze roll is handled by caller with rng; placeholder kept for hit follow-up
    }
  }
  if (actualDamage > 0 && attacker?.alive && hasGear(attacker, "weapon3_twin")) {
    healUnit(attacker, Math.max(1, Math.round(actualDamage * 0.2)), events, round, attacker, "雌雄双股剑");
    log(events, round, attacker, "雌雄双股剑", "剑气回流，吸取兵力");
  }
  if (!chaining && attacker?.alive && target.alive && actualDamage > 0 && hasGear(attacker, "weapon3")
      && target.hp * 10 < target.maxHp * 4) {
    log(events, round, attacker, "青龙偃月刀", "乘胜斩杀", { targetId: target.id, targetName: target.name });
    applyDamage({
      attacker, target, multiplier: 0.55, statKey: "might",
      source: "gear", skillName: "青龙偃月刀", round, chaining: true
    });
  }
  if (!chaining && attacker?.alive && actualDamage > 0 && hasGear(attacker, "weapon3_snake")
      && ["normal", "attack"].includes(source)) {
    const other = living(units, target.side, target.id)[0];
    if (other) {
      log(events, round, attacker, "丈八蛇矛", "蛇矛溅射", { targetId: other.id, targetName: other.name });
      applyDamage({
        attacker, target: other, multiplier: 0.38, statKey: "might",
        source: "gear", skillName: "丈八蛇矛", round, chaining: true
      });
    }
  }
  if (attacker?.alive && target.alive && actualDamage > 0 && hasGear(attacker, "weapon3_heaven")
      && ["normal", "attack", "control"].includes(source)) {
    const shred = Math.min(12, Math.max(0, target.command - 1));
    if (shred > 0) {
      target.command -= shred;
      log(events, round, attacker, "倚天剑", `削去目标统率 ${shred}`, { targetId: target.id, targetName: target.name });
    }
  }
  if (fire && actualDamage > 0 && attacker?.alive && target.alive && hasGear(attacker, "weapon3_fan")
      && (skillName === "火计" || skillName === "朱雀羽扇")) {
    target.burn = Math.max(target.burn || 0, roundScaled(attacker.intellect, 0.15));
    log(events, round, attacker, "朱雀羽扇", "羽扇点火，施加灼烧", { targetId: target.id, targetName: target.name });
  }
  if (target?.alive && actualDamage > 0 && attacker?.alive && attacker.id !== target.id
      && hasGear(target, "armor3_tiger") && ["normal", "attack", "control"].includes(source)) {
    log(events, round, target, "白虎胄", "白虎反噬", { targetId: attacker.id, targetName: attacker.name });
    applyDamage({
      attacker: target, target: attacker, multiplier: 0.35, statKey: "command",
      source: "counter", skillName: "白虎胄", round, chaining: true
    });
  }
  if (target?.alive && actualDamage > 0 && hasGear(target, "mount3_feidian")) {
    const ally = units.filter((unit) => unit.alive && unit.side === target.side && unit.id !== target.id)
      .sort((a, b) => a.hp - b.hp || a.slotIndex - b.slotIndex)[0];
    if (ally) {
      healUnit(ally, roundScaled(target.command, 0.15), events, round, target, "爪黄飞电");
      log(events, round, target, "爪黄飞电", "飞电护主，回复队友兵力", { targetId: ally.id, targetName: ally.name });
    }
  }
  if (!chaining && attacker?.alive && !target.alive && hasGear(attacker, "mount3_lion")) {
    const next = living(units, target.side, target.id)[0];
    if (next) {
      log(events, round, attacker, "照夜玉狮", "乘胜追击", { targetId: next.id, targetName: next.name });
      applyDamage({
        attacker, target: next, multiplier: 0.6, statKey: "might",
        source: "gear", skillName: "照夜玉狮", round, chaining: true
      });
    }
  }
  afterSurviveGear(target, events, round);
}

export function afterHitControl({ attacker, target, rng, events, round, source }) {
  if (!attacker?.alive || !target?.alive || !["normal", "attack"].includes(source)) return;
  if (hasGear(attacker, "weapon3_hanbing") && rng.roll(0.35)) {
    if (trySeal(target, events, round, 1)) {
      addOneShotStatus({
        actor: attacker, target, field: "nextDealPenalty",
        amount: roundScaled(attacker.might, 0.35), skillName: "寒冰剑", events, round
      });
      log(events, round, attacker, "寒冰剑", "寒气冻结目标", { targetId: target.id, targetName: target.name });
    }
  }
}

export function afterActionCombo({ actor, target, rng, events, round, applyDamage, source }) {
  if (!actor?.alive || !target?.alive) return;
  if (hasGear(actor, "weapon2_shuangji") && ["normal", "attack"].includes(source)) {
    log(events, round, actor, "双铁戟", "追加副击", { targetId: target.id, targetName: target.name });
    applyDamage({
      attacker: actor, target, multiplier: 0.4, statKey: "might",
      source: "gear", skillName: "双铁戟", round, combo: true
    });
  }
  if (hasGear(actor, "weapon2_qinggang") && ["normal", "attack"].includes(source) && target.alive && rng.roll(0.3)) {
    log(events, round, actor, "青釭剑", "寒光追击", { targetId: target.id, targetName: target.name });
    applyDamage({
      attacker: actor, target, multiplier: 0.45, statKey: "might",
      source: "gear", skillName: "青釭剑", round, combo: true
    });
  }
  if (hasGear(actor, "weapon3_liannu") && ["normal", "attack"].includes(source) && target.alive && rng.roll(0.4)) {
    log(events, round, actor, "诸葛连弩", "连弩追击", { targetId: target.id, targetName: target.name });
    applyDamage({
      attacker: actor, target, multiplier: 0.7, statKey: "might",
      source: "gear", skillName: "诸葛连弩", round, combo: true
    });
  }
}

export function sortTurnOrder(units, round) {
  return [...units].sort((a, b) => {
    if (round === 1) {
      const lead = Number(Boolean(b.baihuLead)) - Number(Boolean(a.baihuLead));
      if (lead) return lead;
    }
    if (b.command !== a.command) return b.command - a.command;
    return a.seatOrder - b.seatOrder;
  });
}

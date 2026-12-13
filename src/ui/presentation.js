// 表现层协调器（MVP-1.6：只读事件流关联、统一时间轴动态位移+Canvas 12 技能+多拍同步 Web Audio 音效与命中去重）

import {
  getScaledDurationMs,
  getSkillHitPhases,
  getSkillTimeline,
  resolveMergedStepDelay
} from "./skill-timeline.js";
import { computeDashGeometry } from "./skill-geometry.js";

/**
 * 纯只读事件关联分析器：绝不修改核心事件对象，准确建立 skill_trigger → 真实伤害/自损/治疗/受益队友关联，
 * 并严格隔离嵌套反击边界（刚烈/奸雄/遗计绝不被原攻击吞并）。
 */
export function analyzeBattleEvents(events) {
  const plansByTrigger = new Map();
  const damageOwner = new Map();
  const stepWaitRatios = new Map();

  if (!Array.isArray(events)) {
    return { plansByTrigger, damageOwner, stepWaitRatios };
  }

  for (let i = 0; i < events.length; i += 1) {
    const ev = events[i];
    if (!ev || ev.type !== "skill_trigger") continue;

    const skillId = ev.skillId;
    const actorId = ev.actorId;
    const skillName = ev.skillName;
    const tl = getSkillTimeline(skillId);
    const phases = tl?.phases || { impact: 0.58 };

    const plan = {
      triggerIndex: i,
      skillId,
      skillName,
      actorId,
      targetId: ev.targetId || null,
      attackActionIndex: null,
      selfCostIndex: null,
      healIndex: null,
      damageIndexes: [],
      damageTargetIds: [],
      benefitTargetIds: [],
      benefitEventIndexes: [],
      actualHits: 0
    };

    // 在安全前瞻窗口内按 actorId + skillName 精确收集直属结果事件，遇到不同主技能/回合边界立即停步
    const maxLookahead = Math.min(events.length, i + 26);
    for (let j = i + 1; j < maxLookahead; j += 1) {
      const next = events[j];
      if (!next) continue;
      if (next.type === "round_start" || next.type === "round_end" || next.type === "battle_end") {
        break;
      }
      // 遇到新的主动技能触发：如果是同回合由受击触发的卖血反击，不中断张飞/火计后续直属伤害，但绝不吞并反击事件！
      if (next.type === "skill_trigger") {
        if (next.skillType === "counter") {
          continue;
        }
        break;
      }
      if (next.type === "attack_action") {
        if (next.actorId === actorId && next.actionName === skillName && plan.attackActionIndex === null) {
          plan.attackActionIndex = j;
          continue;
        }
        // 新普攻开始，说明当前控场/攻击技能窗口已结束
        break;
      }
      if (next.type === "self_cost" && next.unitId === actorId && next.skillName === skillName) {
        if (plan.selfCostIndex === null) plan.selfCostIndex = j;
        continue;
      }
      if (next.type === "heal" && next.actorId === actorId && next.skillName === skillName) {
        if (plan.healIndex === null) plan.healIndex = j;
        continue;
      }
      if (next.type === "damage" && next.actorId === actorId && next.skillName === skillName) {
        // 确认不是普通攻击且尚未归属他人
        if (next.source !== "normal" && !damageOwner.has(j)) {
          plan.damageIndexes.push(j);
          if (next.targetId && !plan.damageTargetIds.includes(next.targetId)) {
            plan.damageTargetIds.push(next.targetId);
          }
          damageOwner.set(j, {
            triggerIndex: i,
            skillId,
            actorId,
            hitOrder: plan.damageIndexes.length,
            hitIndex: next.hitIndex || plan.damageIndexes.length
          });
          // 单体攻击技（武圣/强袭/反间/刚烈）收集到 1 次直属伤害即完成伤害关联
          if (skillId === "wu_sheng" || skillId === "qiang_xi" || skillId === "gang_lie") {
            break;
          }
          if (skillId === "pao_xiao" && plan.damageIndexes.length >= (ev.totalHits || 3)) {
            break;
          }
        }
        continue;
      }
      if (next.type === "status_apply" && next.actorId === actorId && next.skillName === skillName) {
        plan.benefitEventIndexes.push(j);
        if (next.targetId && next.targetId !== actorId && !plan.benefitTargetIds.includes(next.targetId)) {
          plan.benefitTargetIds.push(next.targetId);
        }
        continue;
      }
    }

    plan.actualHits = plan.damageIndexes.length;
    plansByTrigger.set(i, plan);

    // 计算合并后的事件等待比例（将总技能演出时长精准分配给 trigger → action → damage → return，绝不重复叠加）
    if (skillId === "wu_sheng" && plan.damageIndexes.length === 1) {
      const dIdx = plan.damageIndexes[0];
      if (plan.attackActionIndex !== null) {
        stepWaitRatios.set(i, { skillId, ratio: phases.dashEnd ?? 0.24 });
        stepWaitRatios.set(plan.attackActionIndex, { skillId, ratio: Math.max(0.12, (phases.impact ?? 0.58) - (phases.dashEnd ?? 0.24)) });
      } else {
        stepWaitRatios.set(i, { skillId, ratio: phases.impact ?? 0.58 });
      }
      stepWaitRatios.set(dIdx, { skillId, ratio: Math.max(0.24, 1 - (phases.impact ?? 0.58)) });
    } else if (skillId === "qiang_xi" && plan.damageIndexes.length === 1) {
      const dIdx = plan.damageIndexes[0];
      stepWaitRatios.set(i, { skillId, ratio: 0.15 });
      if (plan.selfCostIndex !== null) stepWaitRatios.set(plan.selfCostIndex, { skillId, ratio: 0.15 });
      if (plan.attackActionIndex !== null) stepWaitRatios.set(plan.attackActionIndex, { skillId, ratio: 0.30 });
      stepWaitRatios.set(dIdx, { skillId, ratio: 0.40 });
    } else if (skillId === "pao_xiao" && plan.damageIndexes.length >= 1) {
      const hitPhases = getSkillHitPhases("pao_xiao", plan.damageIndexes.length);
      if (plan.attackActionIndex !== null) {
        stepWaitRatios.set(i, { skillId, ratio: 0.22 });
        stepWaitRatios.set(plan.attackActionIndex, { skillId, ratio: Math.max(0.10, hitPhases[0] - 0.22) });
      } else {
        stepWaitRatios.set(i, { skillId, ratio: hitPhases[0] });
      }
      for (let h = 0; h < plan.damageIndexes.length; h += 1) {
        const dIdx = plan.damageIndexes[h];
        const nextP = h + 1 < hitPhases.length ? hitPhases[h + 1] : 1;
        stepWaitRatios.set(dIdx, { skillId, ratio: Math.max(0.12, nextP - hitPhases[h]) });
      }
    } else if (skillId === "huo_ji" && plan.damageIndexes.length >= 1) {
      if (plan.attackActionIndex !== null) {
        stepWaitRatios.set(i, { skillId, ratio: 0.28 });
        stepWaitRatios.set(plan.attackActionIndex, { skillId, ratio: 0.32 });
      } else {
        stepWaitRatios.set(i, { skillId, ratio: 0.60 });
      }
      for (let h = 0; h < plan.damageIndexes.length; h += 1) {
        const dIdx = plan.damageIndexes[h];
        const isLast = h === plan.damageIndexes.length - 1;
        stepWaitRatios.set(dIdx, { skillId, ratio: isLast ? 0.28 : 0.08 });
      }
    } else if (skillId === "long_dan") {
      stepWaitRatios.set(i, { skillId, ratio: 0.52 });
      for (let k = 0; k < plan.benefitEventIndexes.length; k += 1) {
        stepWaitRatios.set(plan.benefitEventIndexes[k], { skillId, ratio: 0.24 });
      }
    } else if (skillId === "fan_jian" && plan.damageIndexes.length === 1) {
      stepWaitRatios.set(i, { skillId, ratio: 0.56 });
      stepWaitRatios.set(plan.damageIndexes[0], { skillId, ratio: 0.24 });
      for (const bIdx of plan.benefitEventIndexes) {
        stepWaitRatios.set(bIdx, { skillId, ratio: 0.20 });
      }
    } else if (skillId === "gang_lie" && plan.damageIndexes.length === 1) {
      stepWaitRatios.set(i, { skillId, ratio: 0.48 });
      stepWaitRatios.set(plan.damageIndexes[0], { skillId, ratio: 0.52 });
    } else if (skillId === "ku_rou") {
      stepWaitRatios.set(i, { skillId, ratio: 0.34 });
      if (plan.selfCostIndex !== null) stepWaitRatios.set(plan.selfCostIndex, { skillId, ratio: 0.28 });
      for (const bIdx of plan.benefitEventIndexes) stepWaitRatios.set(bIdx, { skillId, ratio: 0.38 });
    } else if (skillId === "ren_de") {
      stepWaitRatios.set(i, { skillId, ratio: 0.40 });
      if (plan.healIndex !== null) stepWaitRatios.set(plan.healIndex, { skillId, ratio: 0.25 });
      for (const bIdx of plan.benefitEventIndexes) stepWaitRatios.set(bIdx, { skillId, ratio: 0.35 });
    } else if (skillId === "yi_ji") {
      stepWaitRatios.set(i, { skillId, ratio: 0.48 });
      const perAlly = plan.benefitEventIndexes.length > 0 ? 0.52 / plan.benefitEventIndexes.length : 0.25;
      for (const bIdx of plan.benefitEventIndexes) stepWaitRatios.set(bIdx, { skillId, ratio: perAlly });
    } else if (skillId === "jian_xiong") {
      stepWaitRatios.set(i, { skillId, ratio: 0.46 });
      const perSt = plan.benefitEventIndexes.length > 0 ? 0.54 / plan.benefitEventIndexes.length : 0.25;
      for (const bIdx of plan.benefitEventIndexes) stepWaitRatios.set(bIdx, { skillId, ratio: perSt });
    }
  }

  return { plansByTrigger, damageOwner, stepWaitRatios };
}

export function createPresentationCoordinator({ battlefieldView, vfx, sfx }) {
  let enabledVfx = true;
  let enabledSfx = true;
  let reducedMotion = false;
  let sessionId = 0;
  let endedPlayed = false;

  // 只读关联表与去重集合
  let correlation = analyzeBattleEvents([]);
  const consumedImpactKeys = new Set();
  const activeSkillByActor = new Map();

  function getBox(unitId) {
    return battlefieldView?.getUnitBox?.(unitId) || battlefieldView?.getUnitCenter?.(unitId) || null;
  }

  function getPoint(unitId) {
    return battlefieldView?.getUnitCenter?.(unitId) || null;
  }

  function getStageBox() {
    return battlefieldView?.getStageBox?.() || { left: 0, top: 0, width: 800, height: 400 };
  }

  function getSideLivingPoints(side, excludeUnitId = null) {
    return battlefieldView?.getLivingSideCenters?.(side, excludeUnitId) || [];
  }

  function getUnitSide(unitId) {
    return battlefieldView?.getUnitSide?.(unitId) || null;
  }

  function prepareBattle(events) {
    sessionId += 1;
    endedPlayed = false;
    consumedImpactKeys.clear();
    activeSkillByActor.clear();
    correlation = analyzeBattleEvents(events);
  }

  function getStepDelay(ev, speed = 1, ctx = {}) {
    const eventIndex = typeof ctx.eventIndex === "number" ? ctx.eventIndex : null;
    if (eventIndex !== null && correlation.stepWaitRatios.has(eventIndex)) {
      const info = correlation.stepWaitRatios.get(eventIndex);
      const totalMs = getScaledDurationMs(info.skillId, speed);
      return resolveMergedStepDelay(ev, speed, { waitMs: totalMs * info.ratio });
    }
    return resolveMergedStepDelay(ev, speed, null);
  }

  function buildDashGeometry(actorId, targetId, mode) {
    const actorBox = getBox(actorId);
    const targetBox = getBox(targetId);
    const stageBox = getStageBox();
    return computeDashGeometry({
      start: actorBox,
      target: targetBox,
      actorBox,
      targetBox,
      stageBox,
      mode,
      reducedMotion
    });
  }

  function resolveImpactIntensity(ev, ownerInfo) {
    if (!ev || ev.type !== "damage") return "light";
    if (ev.source === "normal") return "light";
    if (ownerInfo?.skillId === "wu_sheng" || ownerInfo?.skillId === "qiang_xi") return "ultimate";
    if (ownerInfo?.skillId === "gang_lie" || ownerInfo?.skillId === "huo_ji") return "heavy";
    if (ownerInfo?.skillId === "pao_xiao") {
      return (ev.hitIndex || ownerInfo.hitOrder) >= 3 ? "heavy" : "medium";
    }
    if (ownerInfo?.skillId === "fan_jian") return "medium";
    return ev.source === "attack" ? "heavy" : "medium";
  }

  function markImpactConsumed(eventIndex, impactIndex = 0) {
    const key = `${sessionId}:${eventIndex}:${impactIndex}`;
    if (consumedImpactKeys.has(key)) return false;
    consumedImpactKeys.add(key);
    return true;
  }

  function handleEvent(ev, speed = 1, ctx = {}) {
    if (!ev || typeof ev !== "object") return;
    const eventIndex = typeof ctx.eventIndex === "number" ? ctx.eventIndex : -1;

    switch (ev.type) {
      case "battle_start":
        endedPlayed = false;
        consumedImpactKeys.clear();
        activeSkillByActor.clear();
        battlefieldView?.clearAllMotions?.();
        vfx?.clear?.();
        sfx?.stopAll?.();
        vfx?.setSpeed?.(speed);
        sfx?.setSpeed?.(speed);
        break;

      case "passive_apply": {
        const from = getBox(ev.unitId);
        if (enabledVfx) {
          vfx?.playSkill?.(ev.skillId || "zhi_heng", {
            from,
            targets: from ? [from] : [],
            actorId: ev.unitId
          });
        }
        if (enabledSfx) {
          sfx?.playSkill?.(ev.skillId || "zhi_heng", {
            round: ev.round,
            durationMs: getScaledDurationMs(ev.skillId || "zhi_heng", speed)
          });
        }
        break;
      }

      case "skill_trigger": {
        const skillId = ev.skillId;
        const tl = getSkillTimeline(skillId);
        const plan = eventIndex >= 0 ? correlation.plansByTrigger.get(eventIndex) : null;
        const durationMs = getScaledDurationMs(skillId, speed);

        activeSkillByActor.set(ev.actorId, {
          skillId,
          triggerIndex: eventIndex,
          sessionId
        });

        const from = getBox(ev.actorId);
        const actorSide = getUnitSide(ev.actorId);
        const enemySide = actorSide === "player" ? "enemy" : "player";
        let targets = [];

        if (skillId === "huo_ji" || ev.isAoe) {
          if (plan && plan.damageTargetIds.length > 0) {
            targets = plan.damageTargetIds.map((id) => getPoint(id)).filter(Boolean);
          }
          if (targets.length === 0) {
            targets = getSideLivingPoints(enemySide);
          }
        } else if (skillId === "yi_ji" || skillId === "ren_de") {
          if (plan && plan.benefitTargetIds.length > 0) {
            targets = plan.benefitTargetIds.map((id) => getPoint(id)).filter(Boolean);
          }
        } else if (skillId === "long_dan" || skillId === "ku_rou") {
          targets = from ? [from] : [];
        } else if (ev.targetId) {
          const tp = getPoint(ev.targetId);
          if (tp) targets = [tp];
        }

        const movementMode = tl?.movement || "in-place";
        const geometry =
          movementMode !== "in-place" && ev.targetId
            ? buildDashGeometry(ev.actorId, ev.targetId, movementMode)
            : { valid: false, mode: "in-place", actorBox: from || { width: 110, height: 104 } };

        const actualHits =
          skillId === "pao_xiao"
            ? Math.max(1, Math.min(3, plan?.actualHits || ev.totalHits || 3))
            : 1;

        // 标记该技能时间轴已承担主重击音效的关联伤害，防止后续 damage 事件重复播放主重击
        if (plan && plan.damageIndexes.length > 0) {
          for (const dIdx of plan.damageIndexes) {
            markImpactConsumed(dIdx, 0);
          }
        }

        if (enabledVfx) {
          vfx?.playSkill?.(skillId, {
            from,
            targets,
            actorId: ev.actorId,
            geometry,
            durationMs,
            onMotionFrame:
              geometry.valid && battlefieldView?.setActorMotion
                ? (uid, m) => battlefieldView.setActorMotion(uid, m)
                : null,
            onMotionEnd:
              geometry.valid && battlefieldView?.clearActorMotion
                ? (uid) => battlefieldView.clearActorMotion(uid)
                : null,
            extra: {
              bonusActive: Boolean(ev.bonusActive),
              isDeathTrigger: Boolean(ev.isDeathTrigger),
              triggerIndex: ev.triggerIndex || 1,
              actualHits
            }
          });
        }
        if (enabledSfx) {
          sfx?.playSkill?.(skillId, {
            bonusActive: Boolean(ev.bonusActive),
            isDeathTrigger: Boolean(ev.isDeathTrigger),
            triggerIndex: ev.triggerIndex || 1,
            actualHits,
            durationMs
          });
        }
        break;
      }

      case "attack_action": {
        if (ev.source === "normal") {
          const from = getBox(ev.actorId);
          const to = getPoint(ev.targetId);
          const geometry = buildDashGeometry(ev.actorId, ev.targetId, "light-lunge");
          const durationMs = getScaledDurationMs("normal_attack", speed);
          if (enabledVfx) {
            vfx?.playCommon?.("normal_attack", {
              from,
              targets: to ? [to] : [],
              actorId: ev.actorId,
              geometry,
              durationMs,
              onMotionFrame:
                geometry.valid && battlefieldView?.setActorMotion
                  ? (uid, m) => battlefieldView.setActorMotion(uid, m)
                  : null,
              onMotionEnd:
                geometry.valid && battlefieldView?.clearActorMotion
                  ? (uid) => battlefieldView.clearActorMotion(uid)
                  : null
            });
          }
          if (enabledSfx) {
            sfx?.playCommon?.("normal_attack", { durationMs });
          }
        }
        break;
      }

      case "self_cost": {
        const pt = getPoint(ev.unitId);
        if (enabledVfx && pt) {
          vfx?.playCommon?.("self_cost", { targets: [pt] });
        }
        // 强袭与苦肉已在技能时间轴包含自损低音，仅无所属技能时播放通用自损音
        if (enabledSfx && !activeSkillByActor.has(ev.unitId)) {
          sfx?.playCommon?.("self_cost");
        }
        break;
      }

      case "damage": {
        const sourcePoint = getPoint(ev.actorId);
        const to = getPoint(ev.targetId);
        const owner = eventIndex >= 0 ? correlation.damageOwner.get(eventIndex) : null;
        const intensity = resolveImpactIntensity(ev, owner);

        // 方向性受击击退 + 局部高光闪 + 轻度舞台微震
        battlefieldView?.triggerHitFeedback?.(ev.targetId, {
          sourcePoint,
          intensity
        });

        if (enabledVfx && to) {
          // 普攻与无关联伤害走通用受击火花；已关联大招（如武圣）已有专属大爆裂，此处补轻微局部闪光即可
          if (!owner || owner.skillId === "huo_ji" || owner.skillId === "pao_xiao") {
            vfx?.playCommon?.("hit", { targets: [to] });
          }
        }

        // [P0 重复音效治理] 同一次命中严禁重复播放主重击！
        if (enabledSfx) {
          const alreadyScheduledMainImpact =
            eventIndex >= 0 && consumedImpactKeys.has(`${sessionId}:${eventIndex}:0`);
          if (ev.source === "normal") {
            if (markImpactConsumed(eventIndex >= 0 ? eventIndex : Math.random(), 0)) {
              sfx?.playCommon?.("hit");
            }
          } else if (alreadyScheduledMainImpact) {
            // 火计多目标：主爆已由 skill_trigger 触发一次，后续各目标仅补极轻脆响
            if (owner?.skillId === "huo_ji" && owner.hitOrder > 1) {
              sfx?.playCommon?.("hit_crisp");
            }
          } else {
            // 未关联（例如单发测试或边界场景）：安全降级播放一次受击音，绝不吞掉真实受击反馈
            if (markImpactConsumed(eventIndex >= 0 ? eventIndex : Math.random(), 0)) {
              sfx?.playCommon?.("hit");
            }
          }
        }
        break;
      }

      case "heal": {
        const to = getPoint(ev.targetId);
        if (enabledVfx && to) vfx?.playCommon?.("heal", { targets: [to] });
        if (enabledSfx && ev.skillName !== "仁德") sfx?.playCommon?.("heal");
        break;
      }

      case "status_apply": {
        const from = getPoint(ev.actorId);
        const to = getPoint(ev.targetId);
        const isDebuff = ev.field === "nextDealPenalty";
        if (enabledVfx) {
          // 仁德/遗计在无预先关联（如单发测试/Showcase）时仍精确绘制连线
          const hasPrePlanned =
            eventIndex >= 0 &&
            [...correlation.plansByTrigger.values()].some((p) => p.benefitEventIndexes.includes(eventIndex));
          if (!hasPrePlanned && ev.skillName === "仁德" && from && to && ev.actorId !== ev.targetId) {
            vfx?.playSkill?.("ren_de", { from, targets: [to] });
          } else if (!hasPrePlanned && ev.skillName === "遗计" && from && to && ev.actorId !== ev.targetId) {
            vfx?.playSkill?.("yi_ji", { from, targets: [to] });
          } else if (to) {
            vfx?.playCommon?.(isDebuff ? "debuff" : "buff", { targets: [to] });
          }
        }
        if (enabledSfx && !activeSkillByActor.has(ev.actorId)) {
          sfx?.playCommon?.(isDebuff ? "debuff" : "buff");
        }
        break;
      }

      case "reserve_enter": {
        const to = getPoint(ev.unit?.id);
        if (enabledVfx) vfx?.playCommon?.("reserve_enter", { targets: to ? [to] : [] });
        if (enabledSfx) sfx?.playCommon?.("reserve_enter");
        break;
      }

      case "unit_defeated": {
        const to = getPoint(ev.unitId);
        if (enabledVfx) vfx?.playCommon?.("defeat", { targets: to ? [to] : [] });
        if (enabledSfx) sfx?.playCommon?.("defeat");
        break;
      }

      case "battle_end": {
        if (endedPlayed) break;
        endedPlayed = true;
        battlefieldView?.clearAllMotions?.();
        const cue = ev.winner === "player" ? "victory" : ev.winner === "enemy" ? "battle_loss" : "battle_draw";
        if (enabledVfx) vfx?.playCommon?.(cue, {});
        if (enabledSfx) sfx?.playCommon?.(cue);
        break;
      }

      default:
        break;
    }
  }

  function setSpeed(speed) {
    vfx?.setSpeed?.(speed);
    sfx?.setSpeed?.(speed);
  }

  function setReducedMotion(flag) {
    reducedMotion = Boolean(flag);
    vfx?.setReducedMotion?.(reducedMotion);
    battlefieldView?.setReducedMotion?.(reducedMotion);
  }

  function pause() {
    battlefieldView?.clearAllMotions?.();
    vfx?.pause?.();
    sfx?.pause?.();
  }

  function resume() {
    vfx?.resume?.();
    sfx?.resume?.();
  }

  function clear() {
    sessionId += 1;
    endedPlayed = false;
    consumedImpactKeys.clear();
    activeSkillByActor.clear();
    battlefieldView?.clearAllMotions?.();
    vfx?.clear?.();
    sfx?.stopAll?.();
  }

  function setEnabled({ vfx: vfxFlag, sfx: sfxFlag } = {}) {
    if (vfxFlag !== undefined) {
      enabledVfx = Boolean(vfxFlag);
      if (!enabledVfx) {
        battlefieldView?.clearAllMotions?.();
        vfx?.clear?.();
      }
    }
    if (sfxFlag !== undefined) {
      enabledSfx = Boolean(sfxFlag);
      if (!enabledSfx) sfx?.stopAll?.();
    }
  }

  return {
    prepareBattle,
    getStepDelay,
    handleEvent,
    setSpeed,
    setReducedMotion,
    pause,
    resume,
    clear,
    setEnabled,
    getState: () => ({
      enabledVfx,
      enabledSfx,
      reducedMotion,
      sessionId,
      consumedImpactCount: consumedImpactKeys.size
    })
  };
}

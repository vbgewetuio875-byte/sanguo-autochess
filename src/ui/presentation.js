// 表现层协调器（MVP-1.6-R1：只读事件关联、嵌套反击同步、四态命中音生命周期、恢复/变速未来拍点重排与事件级归属治理）

import {
  getScaledDurationMs,
  getSkillHitPhases,
  getSkillTimeline,
  resolveMergedStepDelay
} from "./skill-timeline.js";
import { computeDashGeometry } from "./skill-geometry.js";

/**
 * 纯只读事件关联分析器：绝不修改核心事件对象，建立事件索引级归属，
 * 准确检测多段/群攻中间插入的嵌套反击、阵亡与替补事件，严禁误吞反击。
 */
export function analyzeBattleEvents(events) {
  const plansByTrigger = new Map();
  const damageOwner = new Map();
  const selfCostOwner = new Map();
  const statusOwner = new Map();
  const healOwner = new Map();
  const stepWaitRatios = new Map();

  if (!Array.isArray(events)) {
    return { plansByTrigger, damageOwner, selfCostOwner, statusOwner, healOwner, stepWaitRatios };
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
      nestedEventIndexes: [],
      hasInterleavedNested: false,
      actualHits: 0
    };

    const maxLookahead = Math.min(events.length, i + 30);
    for (let j = i + 1; j < maxLookahead; j += 1) {
      const next = events[j];
      if (!next) continue;
      if (next.type === "round_start" || next.type === "round_end" || next.type === "battle_end") {
        break;
      }
      if (next.type === "skill_trigger") {
        if (next.skillType === "counter") {
          // 记录嵌套反击位置但不吞并反击事件，后续伤害将通过真实事件同步而非提前盲播
          if (plan.damageIndexes.length > 0) {
            plan.nestedEventIndexes.push(j);
          }
          continue;
        }
        break;
      }
      if (next.type === "unit_defeated" || next.type === "reserve_enter") {
        if (plan.damageIndexes.length > 0) {
          plan.nestedEventIndexes.push(j);
        }
        continue;
      }
      if (next.type === "attack_action") {
        if (next.actorId === actorId && next.actionName === skillName && plan.attackActionIndex === null) {
          plan.attackActionIndex = j;
          continue;
        }
        break;
      }
      if (next.type === "self_cost" && next.unitId === actorId && next.skillName === skillName) {
        if (plan.selfCostIndex === null) {
          plan.selfCostIndex = j;
          selfCostOwner.set(j, { triggerIndex: i, skillId });
        }
        continue;
      }
      if (next.type === "heal" && next.actorId === actorId && next.skillName === skillName) {
        if (plan.healIndex === null) {
          plan.healIndex = j;
          healOwner.set(j, { triggerIndex: i, skillId });
        }
        continue;
      }
      if (next.type === "damage" && next.actorId === actorId && next.skillName === skillName) {
        if (next.source !== "normal" && !damageOwner.has(j)) {
          // 检查本次伤害与上一次伤害之间是否插入了嵌套反击/阵亡/替补
          const afterNested =
            plan.damageIndexes.length > 0 &&
            plan.nestedEventIndexes.some(
              (nIdx) => nIdx > plan.damageIndexes[plan.damageIndexes.length - 1] && nIdx < j
            );
          if (afterNested) {
            plan.hasInterleavedNested = true;
          }
          plan.damageIndexes.push(j);
          if (next.targetId && !plan.damageTargetIds.includes(next.targetId)) {
            plan.damageTargetIds.push(next.targetId);
          }
          damageOwner.set(j, {
            triggerIndex: i,
            skillId,
            actorId,
            hitOrder: plan.damageIndexes.length,
            hitIndex: next.hitIndex || plan.damageIndexes.length,
            afterNested
          });
          if (skillId === "wu_sheng" || ["po_zhen","hu_fen","cheng_sheng","hu_zhao","man_chong"].includes(skillId) || skillId === "qiang_xi" || ["gang_lie","tian_xiang","lei_ji","zhen_du"].includes(skillId)) {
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
        statusOwner.set(j, { triggerIndex: i, skillId });
        if (next.targetId && next.targetId !== actorId && !plan.benefitTargetIds.includes(next.targetId)) {
          plan.benefitTargetIds.push(next.targetId);
        }
        continue;
      }
    }

    plan.actualHits = plan.damageIndexes.length;
    plansByTrigger.set(i, plan);

    // 合并事件步进等待预算
    if ((skillId === "wu_sheng" || ["po_zhen","hu_fen","cheng_sheng","hu_zhao","man_chong"].includes(skillId)) && plan.damageIndexes.length === 1) {
      const dIdx = plan.damageIndexes[0];
      if (plan.attackActionIndex !== null) {
        stepWaitRatios.set(i, { skillId, ratio: phases.dashEnd ?? 0.24 });
        stepWaitRatios.set(plan.attackActionIndex, {
          skillId,
          ratio: Math.max(0.12, (phases.impact ?? 0.58) - (phases.dashEnd ?? 0.24))
        });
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
    } else if (["qi_cai","lian_ying","qi_xi","fang_zhu","duan_chang"].includes(skillId) && plan.damageIndexes.length) {
      // 首击对齐爆发拍。后续段只按真实伤害推进，避免阵亡后继续预播。
      const windup = plan.attackActionIndex !== null ? 0.18 : 0;
      stepWaitRatios.set(i, {skillId,ratio:phases.impact-windup});
      if (windup) stepWaitRatios.set(plan.attackActionIndex, {skillId,ratio:windup});
      for (const [index,dIdx] of plan.damageIndexes.entries()) {
        const next = events[plan.damageIndexes[index+1]];
        const ratio = !next ? 0.22 : next.hitIndex===events[dIdx].hitIndex ? 0.04 : 0.11;
        stepWaitRatios.set(dIdx,{skillId,ratio});
      }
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
        stepWaitRatios.set(dIdx, { skillId, ratio: Math.max(0.14, nextP - hitPhases[h]) });
      }
    } else if (["luan_ji","huo_ji"].includes(skillId) && plan.damageIndexes.length >= 1) {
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
    } else if (["guo_se","fan_jian"].includes(skillId) && plan.damageIndexes.length === 1) {
      stepWaitRatios.set(i, { skillId, ratio: 0.56 });
      stepWaitRatios.set(plan.damageIndexes[0], { skillId, ratio: 0.24 });
      for (const bIdx of plan.benefitEventIndexes) {
        stepWaitRatios.set(bIdx, { skillId, ratio: 0.20 });
      }
    } else if (["gang_lie","tian_xiang","lei_ji","zhen_du"].includes(skillId) && plan.damageIndexes.length === 1) {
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
    } else if (["mai_guan","nong_quan","di_fu"].includes(skillId) || skillId === "huang_tian_ling" || skillId === "yi_ji" || skillId === "jing_lue") {
      stepWaitRatios.set(i, { skillId, ratio: 0.48 });
      const perAlly = plan.benefitEventIndexes.length > 0 ? 0.52 / plan.benefitEventIndexes.length : 0.25;
      for (const bIdx of plan.benefitEventIndexes) stepWaitRatios.set(bIdx, { skillId, ratio: perAlly });
    } else if (skillId === "jian_xiong") {
      stepWaitRatios.set(i, { skillId, ratio: 0.46 });
      const perSt = plan.benefitEventIndexes.length > 0 ? 0.54 / plan.benefitEventIndexes.length : 0.25;
      for (const bIdx of plan.benefitEventIndexes) stepWaitRatios.set(bIdx, { skillId, ratio: perSt });
    }
  }

  return { plansByTrigger, damageOwner, selfCostOwner, statusOwner, healOwner, stepWaitRatios };
}

export function createPresentationCoordinator({ battlefieldView, vfx, sfx }) {
  let enabledVfx = true;
  let enabledSfx = true;
  let reducedMotion = false;
  let currentSpeed = 1;
  let sessionId = 0;
  let fallbackSeq = 0;
  let endedPlayed = false;

  // 只读事件关联表
  let correlation = analyzeBattleEvents([]);

  // [P1-02] 显式四态命中音生命周期：pending | scheduled | played | cancelled
  const impactStates = new Map();
  // [P1-02] 当前正在进行的技能演出音画上下文（供暂停恢复/静音解除/中途变速精确重排未来拍点）
  let activeTimeline = null;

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

  function impactKey(eventIndex, impactIndex = 0) {
    const idx = eventIndex >= 0 ? eventIndex : `fb-${++fallbackSeq}`;
    return `${sessionId}:${idx}:${impactIndex}`;
  }

  function getCurrentActiveProgress() {
    if (!activeTimeline) return 1;
    const vfxProg = vfx?.getEffectProgress?.(activeTimeline.skillId);
    if (typeof vfxProg === "number" && Number.isFinite(vfxProg)) {
      activeTimeline.progress = Math.max(activeTimeline.progress, Math.min(1, vfxProg));
    } else if (activeTimeline.startedAtMs !== null && activeTimeline.durationMs > 0) {
      const elapsed = Date.now() - activeTimeline.startedAtMs;
      activeTimeline.progress = Math.max(activeTimeline.progress, Math.min(1, elapsed / activeTimeline.durationMs));
    }
    return activeTimeline.progress;
  }

  function cancelPendingScheduledImpacts(progressAtCancel) {
    for (const st of impactStates.values()) {
      if (st.state !== "scheduled") continue;
      const audioNow = sfx?.getCurrentTime?.() ?? 0;
      // [R2-A] 音频时钟与画面进度存在临界偏差时，优先以真实音频起播时刻为准（未起播即取消，防止丢失重击）
      const audioConfirmedPlayed = st.fireAtAudioTime > 0 && audioNow >= st.fireAtAudioTime;
      const visualOnlyPast = st.fireAtAudioTime <= 0 && progressAtCancel >= st.impactPhase;
      st.state = audioConfirmedPlayed || visualOnlyPast ? "played" : "cancelled";
    }
  }

  function createCueTracker(triggerIdx) {
    const tracker = {
      sawCallback: false,
      primaryScheduled: false,
      primaryFailed: false,
      handler({ priority, status }) {
        tracker.sawCallback = true;
        if (priority < 5) return;
        if (status === "scheduled" || status === "played") {
          tracker.primaryScheduled = true;
        } else if (status === "evicted" || status === "failed" || status === "cancelled") {
          tracker.primaryFailed = true;
          for (const st of impactStates.values()) {
            if (
              st.triggerIndex === triggerIdx &&
              st.drivenBy === "timeline" &&
              (st.state === "scheduled" || st.state === "pending")
            ) {
              st.state = "cancelled";
            }
          }
        }
      },
      isPrimaryScheduled(overallOk) {
        if (tracker.primaryFailed) return false;
        if (tracker.sawCallback) return tracker.primaryScheduled;
        return Boolean(overallOk);
      }
    };
    return tracker;
  }

  function rescheduleActiveAudio(nextSpeed = currentSpeed, explicitProgress = null) {
    if (!activeTimeline || !enabledSfx || !sfx) return false;
    const sfxState = sfx.getState?.() || {};
    if (sfxState.muted || sfxState.paused || sfxState.destroyed) return false;

    const p =
      typeof explicitProgress === "number"
        ? Math.max(0, Math.min(1, explicitProgress))
        : getCurrentActiveProgress();
    if (p >= 0.98) return false;

    // [R2-A] 检查当前技能关联的时间轴重击是否已由真实 damage 消费为 played；若已消费则严禁再次预约核心重击音层
    let allTimelineImpactsPlayed = true;
    let hasAnyTimelineImpact = false;
    for (const st of impactStates.values()) {
      if (st.triggerIndex === activeTimeline.triggerIndex && st.drivenBy === "timeline") {
        hasAnyTimelineImpact = true;
        if (st.state !== "played") {
          allTimelineImpactsPlayed = false;
        }
      }
    }

    const newDurationMs = getScaledDurationMs(activeTimeline.skillId, nextSpeed);
    activeTimeline.durationMs = newDurationMs;
    activeTimeline.speed = nextSpeed;
    activeTimeline.progress = p;
    activeTimeline.startedAtMs = Date.now() - p * newDurationMs;

    const tracker = createCueTracker(activeTimeline.triggerIndex);
    const ok = sfx.playSkill?.(activeTimeline.skillId, {
      bonusActive: activeTimeline.bonusActive,
      isDeathTrigger: activeTimeline.isDeathTrigger,
      triggerIndex: activeTimeline.triggerIdxMeta,
      actualHits: activeTimeline.actualHits,
      durationMs: newDurationMs,
      startPhase: p,
      skipImpactCues: hasAnyTimelineImpact && allTimelineImpactsPlayed,
      onCueStatus: tracker.handler
    });

    // [R2.1] 严格按主重击音层独立预约结果更新状态，严禁普通音层成功覆盖主重击失败
    const primaryOk = tracker.isPrimaryScheduled(ok);
    const nowAudio = sfx.getCurrentTime?.() ?? 0;
    for (const st of impactStates.values()) {
      if (
        st.triggerIndex === activeTimeline.triggerIndex &&
        st.drivenBy === "timeline" &&
        (st.state === "cancelled" || st.state === "pending")
      ) {
        if (primaryOk && st.impactPhase + 0.001 >= p) {
          st.state = "scheduled";
          st.fireAtAudioTime = nowAudio + 0.006 + Math.max(0, st.impactPhase - p) * (newDurationMs / 1000);
        } else if (tracker.primaryFailed) {
          st.state = "cancelled";
        }
      }
    }
    return Boolean(ok);
  }

  function prepareBattle(events) {
    sessionId += 1;
    fallbackSeq = 0;
    endedPlayed = false;
    impactStates.clear();
    activeTimeline = null;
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
    if (["po_zhen","hu_fen","cheng_sheng","hu_zhao","man_chong"].includes(ownerInfo?.skillId) || ownerInfo?.skillId === "wu_sheng" || ownerInfo?.skillId === "qiang_xi") return "ultimate";
    if (["gang_lie","tian_xiang","lei_ji","zhen_du"].includes(ownerInfo?.skillId) || ownerInfo?.skillId === "huo_ji") return "heavy";
    if (ownerInfo?.skillId === "pao_xiao") {
      return (ev.hitIndex || ownerInfo.hitOrder) >= 3 ? "heavy" : "medium";
    }
    if (ownerInfo?.skillId === "fan_jian") return "medium";
    return ev.source === "attack" ? "heavy" : "medium";
  }

  function handleEvent(ev, speed = 1, ctx = {}) {
    if (!ev || typeof ev !== "object") return;
    currentSpeed = speed;
    const eventIndex = typeof ctx.eventIndex === "number" ? ctx.eventIndex : -1;

    switch (ev.type) {
      case "battle_start":
        endedPlayed = false;
        impactStates.clear();
        activeTimeline = null;
        battlefieldView?.clearAllMotions?.();
        vfx?.clear?.();
        sfx?.stopAll?.();
        vfx?.setSpeed?.(speed);
        sfx?.setSpeed?.(speed);
        break;

      case "passive_apply": {
        const from = getBox(ev.unitId);
        const skillId = ev.skillId || "zhi_heng";
        const durationMs = getScaledDurationMs(skillId, speed);
        if (enabledVfx) {
          vfx?.playSkill?.(skillId, {
            from,
            targets: from ? [from] : [],
            actorId: ev.unitId,
            durationMs
          });
        }
        if (enabledSfx) {
          sfx?.playSkill?.(skillId, { round: ev.round, durationMs });
        }
        break;
      }

      case "skill_trigger": {
        const skillId = ev.skillId;
        const tl = getSkillTimeline(skillId);
        const plan = eventIndex >= 0 ? correlation.plansByTrigger.get(eventIndex) : null;
        const durationMs = getScaledDurationMs(skillId, speed);

        const from = getBox(ev.actorId);
        const actorSide = getUnitSide(ev.actorId);
        const enemySide = actorSide === "player" ? "enemy" : "player";
        let targets = [];

        if (ev.targetIds?.length) {
          targets = ev.targetIds.map(id=>getPoint(id)).filter(Boolean);
        } else if (skillId === "huo_ji" || ev.isAoe) {
          if (plan && plan.damageTargetIds.length > 0) {
            targets = plan.damageTargetIds.map((id) => getPoint(id)).filter(Boolean);
          }
          if (targets.length === 0) {
            targets = getSideLivingPoints(enemySide);
          }
        } else if (skillId === "huang_tian_ling") {
          targets = [from, ...(plan?.benefitTargetIds || []).map(id => getPoint(id))].filter(Boolean);
        } else if (skillId === "di_fu" || skillId === "yi_ji" || skillId === "ren_de") {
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
              actualHits,
              // [R2-B] 存在真实战斗关联计划时，咆哮第 2/3 段由真实 damage 驱动，杜绝嵌套反击期间提前画穿刺
              eventDrivenFollowHits: Boolean(skillId === "pao_xiao" && plan && plan.damageIndexes.length >= 1)
            }
          });
        }

        const impactPhase = tl?.phases?.impact ?? 0.58;
        const tracker = createCueTracker(eventIndex);

        // 先登记四态表，再调度音频，确保若调度瞬间发生淘汰/失败能即时回写 cancelled
        if (plan && plan.damageIndexes.length > 0) {
          for (let h = 0; h < plan.damageIndexes.length; h += 1) {
            const dIdx = plan.damageIndexes[h];
            const key = impactKey(dIdx, 0);
            const isDeferredMultiHit = skillId === "pao_xiao" && h >= 1;
            impactStates.set(key, {
              state: "pending",
              drivenBy: isDeferredMultiHit ? "damage_event" : "timeline",
              skillId,
              triggerIndex: eventIndex,
              hitOrder: h + 1,
              impactPhase,
              fireAtAudioTime: 0
            });
          }
        }

        let scheduledAudio = false;
        if (enabledSfx) {
          scheduledAudio = Boolean(
            sfx?.playSkill?.(skillId, {
              bonusActive: Boolean(ev.bonusActive),
              isDeathTrigger: Boolean(ev.isDeathTrigger),
              triggerIndex: ev.triggerIndex || 1,
              actualHits,
              durationMs,
              onCueStatus: tracker.handler
            })
          );
        }

        // [R2.1] 仅当主重击音层自身预约成功（且未失败/被淘汰）时才转为 scheduled，普通音层成功不得覆盖主重击失败
        const primaryOk = tracker.isPrimaryScheduled(scheduledAudio);
        const nowAudio = sfx?.getCurrentTime?.() ?? 0;
        if (plan && plan.damageIndexes.length > 0) {
          for (let h = 0; h < plan.damageIndexes.length; h += 1) {
            const dIdx = plan.damageIndexes[h];
            const key = `${sessionId}:${dIdx}:0`;
            const st = impactStates.get(key);
            if (st && st.drivenBy === "timeline") {
              if (primaryOk && st.state === "pending") {
                st.state = "scheduled";
                st.fireAtAudioTime = nowAudio + 0.006 + (impactPhase * durationMs) / 1000;
              } else if (tracker.primaryFailed) {
                st.state = "cancelled";
              }
            }
          }
        }

        activeTimeline = {
          skillId,
          triggerIndex: eventIndex,
          actorId: ev.actorId,
          durationMs,
          speed,
          progress: 0,
          startedAtMs: Date.now(),
          bonusActive: Boolean(ev.bonusActive),
          isDeathTrigger: Boolean(ev.isDeathTrigger),
          triggerIdxMeta: ev.triggerIndex || 1,
          actualHits
        };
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
        // [P2-03] 按事件索引精确归属判断，绝不使用过期角色映射
        const ownedSelfCost = eventIndex >= 0 && correlation.selfCostOwner.has(eventIndex);
        if (enabledSfx && !ownedSelfCost) {
          sfx?.playCommon?.("self_cost");
        }
        break;
      }

      case "damage": {
        const sourcePoint = getPoint(ev.actorId);
        const to = getPoint(ev.targetId);
        const owner = eventIndex >= 0 ? correlation.damageOwner.get(eventIndex) : null;
        const intensity = resolveImpactIntensity(ev, owner);

        battlefieldView?.triggerHitFeedback?.(ev.targetId, {
          sourcePoint,
          intensity
        });

        if (enabledVfx && to) {
          // [R2-B] 咆哮第 2/3 段在真实 damage 到达时发射专属蛇矛穿刺；火计跨阵亡/遗计后补发火柱流星爆裂
          if (owner?.skillId === "pao_xiao" && (owner.hitOrder >= 2 || ev.hitIndex >= 2)) {
            vfx?.playCommon?.("pao_xiao_thrust", {
              from: sourcePoint,
              targets: [to],
              extra: { hitIndex: ev.hitIndex || owner.hitOrder }
            });
          } else if ((owner?.skillId === "huo_ji" && owner.afterNested) || (owner?.skillId === "lian_ying" && ev.hitIndex > 1)) {
            vfx?.playCommon?.("huo_ji_flare", { targets: [to] });
          } else if (!owner || owner.skillId === "qi_cai" || owner.skillId === "huo_ji" || owner.skillId === "pao_xiao" || owner.afterNested) {
            vfx?.playCommon?.("hit", { targets: [to] });
          }
        }

        // [P1-01 / P1-02] 严格依据四态命中生命周期决定是否发声：
        // - played：已响过，严禁重复主重击；
        // - scheduled：主重击已在统一时间轴预约且未被取消，确认转为 played（火计后续目标补轻脆响，若跨嵌套阵亡/遗计则补一次同步受击）；
        // - cancelled / pending：例如暂停/静音取消了预定重击或咆哮第 2/3 段，此时按真实事件精准补发一次同步命中音并转为 played！
        if (enabledSfx) {
          const key = eventIndex >= 0 ? `${sessionId}:${eventIndex}:0` : impactKey(-1, 0);
          const st = impactStates.get(key);

          if (ev.source === "normal") {
            if (!st || st.state !== "played") {
              sfx?.playCommon?.("hit");
              impactStates.set(key, { state: "played", skillId: "normal_attack", triggerIndex: -1 });
            }
          } else if (owner?.skillId === "pao_xiao" && (owner.hitOrder >= 2 || ev.hitIndex >= 2)) {
            if (!st || st.state !== "played") {
              const hitNum = ev.hitIndex || owner.hitOrder;
              sfx?.playCommon?.(hitNum >= 3 ? "pao_xiao_hit3" : "pao_xiao_hit2");
              impactStates.set(key, { state: "played", skillId: "pao_xiao", triggerIndex: owner.triggerIndex });
            }
          } else if (st && st.state === "played") {
            // 已经播放过，绝不重复
          } else if (st && st.state === "scheduled") {
            st.state = "played";
            if (["huo_ji","qi_cai","lian_ying","qi_xi","fang_zhu"].includes(owner?.skillId) && owner.hitOrder > 1) {
              // 若火计多目标中间插入了阵亡/遗计，给后续真实目标补一次同步轻脆冲击
              sfx?.playCommon?.(owner.afterNested ? "hit" : "hit_crisp");
            }
          } else if (st && (st.state === "cancelled" || st.state === "pending")) {
            const isHeavy = intensity === "ultimate" || intensity === "heavy";
            sfx?.playCommon?.(isHeavy ? "hit_heavy" : "hit");
            st.state = "played";
          } else {
            // 无关联边界单发事件安全降级播一次，不吞真实受击
            sfx?.playCommon?.("hit");
            impactStates.set(key, { state: "played", skillId: owner?.skillId || "unknown", triggerIndex: -1 });
          }
        }
        break;
      }

      case "gear_trigger": {
        const to = getPoint(ev.targetId || ev.actorId);
        if (enabledVfx && to) vfx?.playCommon?.(ev.dodged ? "buff" : "buff", { targets: [to] });
        if (enabledSfx) sfx?.playCommon?.(ev.dodged ? "buff" : "buff");
        break;
      }

      case "heal": {
        const to = getPoint(ev.targetId);
        if (enabledVfx && to) vfx?.playCommon?.("heal", { targets: [to] });
        // [R2-D] 严格统一按事件归属决定是否抑制通用治疗音，移除名称硬编码特判
        const ownedHeal = eventIndex >= 0 && correlation.healOwner.has(eventIndex);
        if (enabledSfx && !ownedHeal) {
          sfx?.playCommon?.("heal");
        }
        break;
      }

      case "status_apply": {
        const from = getPoint(ev.actorId);
        const to = getPoint(ev.targetId);
        const isDebuff = ev.field === "nextDealPenalty";
        const ownedStatus = eventIndex >= 0 && correlation.statusOwner.has(eventIndex);
        if (enabledVfx) {
          if (!ownedStatus && ev.skillName === "仁德" && from && to && ev.actorId !== ev.targetId) {
            vfx?.playSkill?.("ren_de", { from, targets: [to] });
          } else if (!ownedStatus && ev.skillName === "遗计" && from && to && ev.actorId !== ev.targetId) {
            vfx?.playSkill?.("yi_ji", { from, targets: [to] });
          } else if (to) {
            vfx?.playCommon?.(isDebuff ? "debuff" : "buff", { targets: [to] });
          }
        }
        if (enabledSfx && !ownedStatus) {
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
        activeTimeline = null;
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

  // [P1-02] 中途切换倍速：取消未播放的旧调度并按当前标准化进度重建未来拍点，绝不重播已过命中
  function setSpeed(nextSpeed) {
    const prevSpeed = currentSpeed;
    currentSpeed = Number.isFinite(nextSpeed) && nextSpeed > 0 ? nextSpeed : 1;
    vfx?.setSpeed?.(currentSpeed);
    sfx?.setSpeed?.(currentSpeed);
    if (activeTimeline && prevSpeed !== currentSpeed) {
      const p = getCurrentActiveProgress();
      cancelPendingScheduledImpacts(p);
      sfx?.stopAll?.();
      rescheduleActiveAudio(currentSpeed, p);
    }
  }

  // [P1-02] 静音开关变更通知：静音时标记未到达重击为 cancelled；命中前解除静音则按当前进度重建未来拍点
  function onMuteChanged(isMuted, explicitProgress = null) {
    const p = typeof explicitProgress === "number" ? explicitProgress : getCurrentActiveProgress();
    if (isMuted) {
      cancelPendingScheduledImpacts(p);
    } else if (activeTimeline && p < 0.98) {
      rescheduleActiveAudio(currentSpeed, p);
    }
  }

  function setReducedMotion(flag) {
    reducedMotion = Boolean(flag);
    vfx?.setReducedMotion?.(reducedMotion);
    battlefieldView?.setReducedMotion?.(reducedMotion);
  }

  function pause(explicitProgress = null) {
    const p = typeof explicitProgress === "number" ? explicitProgress : getCurrentActiveProgress();
    if (activeTimeline) {
      activeTimeline.progress = p;
      activeTimeline.startedAtMs = null;
    }
    cancelPendingScheduledImpacts(p);
    battlefieldView?.clearAllMotions?.();
    vfx?.pause?.();
    sfx?.pause?.();
  }

  function resume(explicitProgress = null) {
    vfx?.resume?.();
    sfx?.resume?.();
    if (activeTimeline) {
      const p = typeof explicitProgress === "number" ? explicitProgress : activeTimeline.progress;
      rescheduleActiveAudio(currentSpeed, p);
    }
  }

  function clear() {
    sessionId += 1;
    fallbackSeq = 0;
    endedPlayed = false;
    impactStates.clear();
    activeTimeline = null;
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
      if (!enabledSfx) {
        cancelPendingScheduledImpacts(getCurrentActiveProgress());
        sfx?.stopAll?.();
      }
    }
  }

  return {
    prepareBattle,
    getStepDelay,
    handleEvent,
    setSpeed,
    onMuteChanged,
    setReducedMotion,
    pause,
    resume,
    clear,
    setEnabled,
    getState: () => ({
      enabledVfx,
      enabledSfx,
      reducedMotion,
      speed: currentSpeed,
      sessionId,
      consumedImpactCount: [...impactStates.values()].filter((s) => s.state === "played").length,
      impactStates: Object.fromEntries(
        [...impactStates.entries()].map(([k, v]) => [k, v.state])
      )
    })
  };
}

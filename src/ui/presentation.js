// 表现层协调器：单向消费确定性战斗事件流，同步编排立绘演出、Canvas 12 技能特效与 Web Audio 音效

export function createPresentationCoordinator({ battlefieldView, vfx, sfx }) {
  let enabledVfx = true;
  let enabledSfx = true;
  let lastSkillIdByActor = new Map();
  let endedPlayed = false;

  function getPoint(unitId) {
    return battlefieldView?.getUnitCenter?.(unitId) || null;
  }

  function getSideLivingPoints(side, excludeUnitId = null) {
    return battlefieldView?.getLivingSideCenters?.(side, excludeUnitId) || [];
  }

  function getUnitSide(unitId) {
    return battlefieldView?.getUnitSide?.(unitId) || null;
  }

  function handleEvent(ev, speed = 1) {
    if (!ev || typeof ev !== "object") return;

    switch (ev.type) {
      case "battle_start":
        endedPlayed = false;
        lastSkillIdByActor.clear();
        vfx?.clear?.();
        sfx?.stopAll?.();
        vfx?.setSpeed?.(speed);
        sfx?.setSpeed?.(speed);
        break;

      case "passive_apply": {
        const from = getPoint(ev.unitId);
        if (enabledVfx) vfx?.playSkill?.(ev.skillId || "zhi_heng", { from, targets: from ? [from] : [] });
        if (enabledSfx) sfx?.playSkill?.(ev.skillId || "zhi_heng", { round: ev.round });
        break;
      }

      case "skill_trigger": {
        lastSkillIdByActor.set(ev.actorId, ev.skillId);
        const from = getPoint(ev.actorId);
        const actorSide = getUnitSide(ev.actorId);
        const enemySide = actorSide === "player" ? "enemy" : "player";
        let targets = [];

        if (ev.skillId === "huo_ji" || ev.isAoe) {
          targets = getSideLivingPoints(enemySide);
        } else if (ev.skillId === "yi_ji" || ev.skillId === "ren_de") {
          // 实际受惠队友将在紧随其后的 status_apply 事件中精确连线，此处先播放施法者自身起势
          targets = [];
        } else if (ev.skillId === "long_dan" || ev.skillId === "ku_rou") {
          targets = from ? [from] : [];
        } else if (ev.targetId) {
          const tp = getPoint(ev.targetId);
          if (tp) targets = [tp];
        }

        if (enabledVfx) {
          vfx?.playSkill?.(ev.skillId, {
            from,
            targets,
            extra: {
              bonusActive: Boolean(ev.bonusActive),
              isDeathTrigger: Boolean(ev.isDeathTrigger),
              triggerIndex: ev.triggerIndex || 1
            }
          });
        }
        if (enabledSfx) {
          sfx?.playSkill?.(ev.skillId, {
            bonusActive: Boolean(ev.bonusActive),
            isDeathTrigger: Boolean(ev.isDeathTrigger),
            triggerIndex: ev.triggerIndex || 1
          });
        }
        break;
      }

      case "attack_action": {
        if (ev.source === "normal") {
          const from = getPoint(ev.actorId);
          const to = getPoint(ev.targetId);
          if (enabledVfx) vfx?.playCommon?.("normal_attack", { from, targets: to ? [to] : [] });
          if (enabledSfx) sfx?.playCommon?.("normal_attack");
        }
        break;
      }

      case "damage": {
        const to = getPoint(ev.targetId);
        if (enabledVfx) vfx?.playCommon?.("hit", { targets: to ? [to] : [] });
        if (enabledSfx && (ev.source === "normal" || (ev.hitIndex && ev.hitIndex > 1))) {
          sfx?.playCommon?.("hit");
        }
        break;
      }

      case "heal": {
        const to = getPoint(ev.targetId);
        if (enabledVfx) vfx?.playCommon?.("heal", { targets: to ? [to] : [] });
        if (enabledSfx) sfx?.playCommon?.("heal");
        break;
      }

      case "status_apply": {
        const from = getPoint(ev.actorId);
        const to = getPoint(ev.targetId);
        const isDebuff = ev.field === "nextDealPenalty";
        if (enabledVfx) {
          // 仁德/遗计：按真实受惠目标精确绘制施法者→目标的连线与护盾/祝福特效
          if (ev.skillName === "仁德" && from && to && ev.actorId !== ev.targetId) {
            vfx?.playSkill?.("ren_de", { from, targets: [to] });
          } else if (ev.skillName === "遗计" && from && to && ev.actorId !== ev.targetId) {
            vfx?.playSkill?.("yi_ji", { from, targets: [to] });
          } else {
            vfx?.playCommon?.(isDebuff ? "debuff" : "buff", { targets: to ? [to] : [] });
          }
        }
        if (enabledSfx && !lastSkillIdByActor.has(ev.actorId)) {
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

  function pause() {
    vfx?.pause?.();
    sfx?.pause?.();
  }

  function resume() {
    vfx?.resume?.();
    sfx?.resume?.();
  }

  function clear() {
    endedPlayed = false;
    lastSkillIdByActor.clear();
    vfx?.clear?.();
    sfx?.stopAll?.();
  }

  function setEnabled({ vfx: vfxFlag, sfx: sfxFlag } = {}) {
    if (vfxFlag !== undefined) {
      enabledVfx = Boolean(vfxFlag);
      if (!enabledVfx) vfx?.clear?.();
    }
    if (sfxFlag !== undefined) {
      enabledSfx = Boolean(sfxFlag);
      if (!enabledSfx) sfx?.stopAll?.();
    }
  }

  return {
    handleEvent,
    setSpeed,
    pause,
    resume,
    clear,
    setEnabled,
    getState: () => ({ enabledVfx, enabledSfx })
  };
}

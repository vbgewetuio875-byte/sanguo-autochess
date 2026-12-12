// 应用主协调入口：衔接核心规则、本地存档、编队面板与 2D 战斗舞台

import {
  DEFAULT_PLAYER_FORMATION,
  HERO_MAP,
  PRESET_ENEMY_FORMATION
} from "./core/heroes.js";
import {
  assignHeroToSlot,
  cloneFormation,
  createEmptyFormation,
  removeHeroFromSlot,
  validateFormation
} from "./core/rules.js";
import { runBattle } from "./core/battle.js";
import { loadFormation, saveFormation } from "./storage/save.js";
import { createFormationView } from "./ui/formation.js";
import { createBattlefieldView } from "./ui/battlefield.js";
import { createPlaybackController } from "./ui/playback.js";

function bootstrapApp() {
  const formationRoot = document.getElementById("formation-view");
  const battleRoot = document.getElementById("battle-view");
  const battleControlsEl = document.getElementById("battle-controls");
  const battleStageEl = document.getElementById("battle-stage");
  const battleLogEl = document.getElementById("battle-log");

  const loaded = loadFormation({ heroMap: HERO_MAP });
  let currentFormation = loaded.formation;
  let currentSeed = loaded.seed;

  let initialNotice = "";
  let initialNoticeType = "info";
  if (loaded.restored) {
    initialNotice = "已从本地存档自动恢复上次编队。";
    initialNoticeType = "success";
  } else if (
    loaded.fallbackReason &&
    loaded.fallbackReason !== "empty"
  ) {
    initialNotice = "检测到本地存档异常或版本不匹配，已安全回退为默认编队。";
    initialNoticeType = "warn";
  }

  function showMode(mode) {
    const isBattle = mode === "battle";
    formationRoot.hidden = isBattle;
    battleRoot.hidden = !isBattle;
  }

  const battlefieldView = createBattlefieldView(battleStageEl);

  const playback = createPlaybackController({
    controlsEl: battleControlsEl,
    logEl: battleLogEl,
    battlefieldView,
    onBackToFormation: () => {
      showMode("formation");
      formationView.setState({
        formation: currentFormation,
        seed: currentSeed,
        notice: "已返回编队，可继续调整主副将搭配。",
        noticeType: "info"
      });
    }
  });

  function persistAndRefresh(notice = "", noticeType = "info") {
    const saved = saveFormation(currentFormation, {
      seed: currentSeed,
      heroMap: HERO_MAP
    });
    const finalNotice = saved.ok
      ? notice
      : `${notice ? `${notice} ` : ""}（本地存档未写入：${saved.error}）`;
    formationView.setState({
      formation: currentFormation,
      seed: currentSeed,
      notice: finalNotice,
      noticeType: saved.ok ? noticeType : "warn"
    });
  }

  const formationView = createFormationView(formationRoot, {
    onAssign(squadIndex, role, slotIndex, heroId) {
      const result = assignHeroToSlot(
        currentFormation,
        squadIndex,
        role,
        slotIndex,
        heroId,
        HERO_MAP
      );
      if (!result.ok) {
        formationView.setState({
          notice: `无法配置：${result.reason}`,
          noticeType: "warn"
        });
        return;
      }
      currentFormation = result.formation;
      const hero = HERO_MAP[heroId];
      persistAndRefresh(
        `已将【${hero.name}】放入第 ${squadIndex + 1} 席${role === "main" ? "主将" : `副将 ${slotIndex + 1}`}（已自动保存）。`,
        "success"
      );
    },

    onRemove(squadIndex, role, slotIndex) {
      const result = removeHeroFromSlot(
        currentFormation,
        squadIndex,
        role,
        slotIndex
      );
      if (!result.ok) return;
      currentFormation = result.formation;
      persistAndRefresh(
        `已卸下第 ${squadIndex + 1} 席${role === "main" ? "主将" : `副将 ${slotIndex + 1}`}，相关互斥已解除。`,
        "info"
      );
    },

    onResetDefault() {
      currentFormation = cloneFormation(DEFAULT_PLAYER_FORMATION);
      persistAndRefresh("已恢复默认推荐 2v2 编队。", "success");
    },

    onClear() {
      currentFormation = createEmptyFormation();
      persistAndRefresh("已清空编队，请为两组席位重新配置主副将。", "info");
    },

    onSeedChange(nextSeed) {
      currentSeed = nextSeed;
      persistAndRefresh(`已更新战斗随机种子为 #${currentSeed}。`, "info");
    },

    onStartBattle() {
      const check = validateFormation(currentFormation, HERO_MAP, {
        requireMain: true
      });
      if (!check.ok) {
        formationView.setState({
          notice: `无法开战：${check.errors[0]}`,
          noticeType: "warn"
        });
        return;
      }
      saveFormation(currentFormation, { seed: currentSeed, heroMap: HERO_MAP });
      const battleResult = runBattle({
        playerFormation: currentFormation,
        enemyFormation: PRESET_ENEMY_FORMATION,
        seed: currentSeed,
        heroMap: HERO_MAP
      });
      showMode("battle");
      playback.loadBattle(battleResult, true);
    }
  });

  formationView.setState({
    formation: currentFormation,
    seed: currentSeed,
    notice: initialNotice,
    noticeType: initialNoticeType
  });
  showMode("formation");
}

bootstrapApp();

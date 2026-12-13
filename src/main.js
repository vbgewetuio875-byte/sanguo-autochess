// 应用主协调入口（MVP-1.4：3v3 首发+后备编队、v2 存档与旧 v1 迁移、2D 战斗舞台）

import {
  DEFAULT_PLAYER_FORMATION,
  HERO_MAP,
  PRESET_ENEMY_FORMATION
} from "./core/heroes.js";
import { DEFAULT_SEED, sanitizeSeed } from "./core/rng.js";
import {
  assignHeroToSlot,
  cloneFormation,
  createEmptyFormation,
  removeHeroFromSlot,
  swapReserveOrder,
  validateFormation
} from "./core/rules.js";
import { runBattle } from "./core/battle.js";
import { SAVE_STATUS, loadFormation, saveFormation } from "./storage/save.js";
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
  let currentSeed = sanitizeSeed(loaded.seed, DEFAULT_SEED);
  let currentSaveStatus = loaded.saveStatus;
  let currentSaveDetail = "";

  let initialNotice = "";
  let initialNoticeType = "info";
  if (loaded.migratedFromV1) {
    if (loaded.saveStatus === SAVE_STATUS.SAVED) {
      initialNotice = "旧版编队已迁移并保存为 v2，您可继续补充第 3 席与后备武将。";
      initialNoticeType = "success";
    } else {
      initialNotice = "旧版编队已载入，但 v2 保存失败，当前编队仅在本次会话生效。";
      initialNoticeType = "warn";
      currentSaveDetail = "v2 写入失败，仅本次会话生效";
    }
  } else if (loaded.restored) {
    initialNotice = "已从本地存档自动恢复上次 3v3 编队。";
    initialNoticeType = "success";
  } else if (loaded.fallbackReason === "storage_unavailable") {
    initialNotice = "浏览器本地存储不可用，当前编队仅在本次会话生效。";
    initialNoticeType = "warn";
  } else if (loaded.fallbackReason && loaded.fallbackReason !== "empty") {
    initialNotice = "检测到旧版存档冲突或损坏，已安全切换为全新 3v3+2 后备默认编队。";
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
        saveStatus: currentSaveStatus,
        saveDetail: currentSaveDetail,
        notice: "已返回编队，可继续调整 3 首发与 2 后备搭配。",
        noticeType: "info"
      });
    }
  });

  function persistAndRefresh(actionText, actionNoticeType = "info") {
    const saved = saveFormation(currentFormation, {
      seed: currentSeed,
      heroMap: HERO_MAP
    });
    currentSaveStatus = saved.status;
    currentSaveDetail = saved.error || "";

    let notice = actionText;
    let noticeType = actionNoticeType;
    if (saved.ok) {
      notice = `${actionText}（已自动保存）`;
    } else if (saved.status === SAVE_STATUS.UNAVAILABLE) {
      notice = `${actionText}（当前存储不可用，仅在本次会话生效）`;
      noticeType = "warn";
    } else {
      notice = `${actionText}（保存失败，刷新后可能丢失）`;
      noticeType = "warn";
    }

    formationView.setState({
      formation: currentFormation,
      seed: currentSeed,
      saveStatus: currentSaveStatus,
      saveDetail: currentSaveDetail,
      notice,
      noticeType
    });
  }

  const formationView = createFormationView(formationRoot, {
    onAssign(section, squadIndex, role, slotIndex, heroId) {
      const result = assignHeroToSlot(
        currentFormation,
        section,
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
      const areaLabel = section === "starters" ? "首发" : "后备";
      const posLabel = role === "main" ? "主将" : `副将 ${result.actualSlotIndex + 1}`;
      persistAndRefresh(
        `已将【${hero.name}】放入${areaLabel}第 ${result.actualSquadIndex + 1} 席${posLabel}`,
        "success"
      );
    },

    onRemove(section, squadIndex, role, slotIndex) {
      const result = removeHeroFromSlot(
        currentFormation,
        section,
        squadIndex,
        role,
        slotIndex
      );
      if (!result.ok) return;
      currentFormation = result.formation;
      const areaLabel = section === "starters" ? "首发" : "后备";
      const posLabel = role === "main" ? "主将" : `副将 ${slotIndex + 1}`;
      const extraParts = [];
      if (result.clearedDeputies) extraParts.push("该席副将已同步清空");
      if (result.shifted) {
        extraParts.push(role === "main" ? "后续后备已自动前移" : "后续副将已自动前移");
      }
      const extra = extraParts.length ? `（${extraParts.join("，")}）` : "";
      persistAndRefresh(
        `已卸下${areaLabel}第 ${squadIndex + 1} 席${posLabel}${extra}，相关互斥已解除`,
        "info"
      );
    },

    onSwapReserves() {
      const res = swapReserveOrder(currentFormation, 0, 1);
      if (!res.ok) return;
      currentFormation = res.formation;
      persistAndRefresh("已交换后备 ① 与 ② 的替补出场顺序", "success");
    },

    onResetDefault() {
      currentFormation = cloneFormation(DEFAULT_PLAYER_FORMATION);
      persistAndRefresh("已恢复默认 3 首发 + 2 后备推荐编队", "success");
    },

    onClear() {
      currentFormation = createEmptyFormation();
      persistAndRefresh("已清空编队，请至少配置 1 名首发主将", "info");
    },

    onSeedChange(rawSeed) {
      const sanitized = sanitizeSeed(rawSeed, currentSeed);
      currentSeed = sanitized;
      persistAndRefresh(`已更新战斗随机种子为 #${currentSeed}`, "info");
    },

    onStartBattle() {
      const check = validateFormation(currentFormation, HERO_MAP, {
        requireAtLeastOneStarter: true
      });
      if (!check.ok) {
        formationView.setState({
          notice: `无法开战：${check.errors[0]}`,
          noticeType: "warn"
        });
        return;
      }
      const saved = saveFormation(currentFormation, {
        seed: currentSeed,
        heroMap: HERO_MAP
      });
      currentSaveStatus = saved.status;
      currentSaveDetail = saved.error || "";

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
    saveStatus: currentSaveStatus,
    saveDetail: currentSaveDetail,
    notice: initialNotice,
    noticeType: initialNoticeType
  });
  showMode("formation");
}

bootstrapApp();

import { claimDay } from "./core/checkin.js";
import { recordDailyTask } from "./core/daily.js";
import { showFinale } from "./ui/finale.js";
import { hasChapter1Story, showChapter1Story } from "./ui/chapter1-story.js?v=gz1";
import { dialogue, guideButton, stageMenu, stageTitle, chapterName } from "./ui/guide.js";
import { assignAssist, normalizeAssist, removeAssist } from "./core/assist.js";
import { playerProgress, formationUnlocked } from "./core/player.js";
import { startViewport } from "./ui/viewport.js";
import { createHome } from "./ui/home.js";
import { selectProfile } from "./ui/profiles.js";
import { recruit, guideDraw } from "./core/recruit.js";
import { openRecruit } from "./ui/recruit.js";
import { staminaAt } from "./core/stamina.js";
import { nextStage, staminaCost, PROLOGUE, BOSS, CH1_BOSS, CH1_ROUTE, CH1_HARD_ROUTE, hasLoot, beginStage, remaining, settleBattle } from "./core/stages.js";
import { equip, enhance, gearItem, bagFull, synthesize, salvage, BRONZE, TYPES } from "./core/equipment.js";
import { firstEncounter, chapterEncounter } from "./core/prologue.js";
import { showPrologue, showResult } from "./ui/prologue.js?v=friends1";
import { trainingMap, upgrade, trainLuzhi, prepareElite } from "./core/training.js";
import { loadTraining, saveTraining } from "./storage/training.js";
import { openTraining } from "./ui/training.js";
import { api, serverNow, serverToday } from "./api/client.js";
// 应用主协调入口（MVP-1.5：12 武将 Q 版立绘、华丽国别边框、Canvas 12 技能专属特效、Web Audio 合成音效与 3v3 后备替补）

import {
  DEFAULT_PLAYER_FORMATION,
  HERO_MAP,
  PRESET_ENEMY_FORMATION
} from "./core/heroes.js";
import { createRng, DEFAULT_SEED, sanitizeSeed } from "./core/rng.js";
import {
  assignHeroToSlot,
  cloneFormation,
  createEmptyFormation,
  removeHeroFromSlot,
  swapReserveOrder,
  validateFormation
} from "./core/rules.js";
import { runBattle } from "./core/battle.js?v=gear3";
import { SAVE_STATUS, loadFormation, saveFormation } from "./storage/save.js";
import { createFormationView } from "./ui/formation.js?v=gear3";
import { createBattlefieldView } from "./ui/battlefield.js?v=gear3";
import { createPlaybackController } from "./ui/playback.js?v=gear2";
import { portraitTierMap } from "./core/affection.js";
import { preloadPortraits, setAffectionPortraitTiers } from "./ui/portraits.js";
import { createVfxEngine } from "./ui/vfx.js?v=fx12";
import { createSfxEngine } from "./ui/sfx.js";
import { createPresentationCoordinator } from "./ui/presentation.js";

function bootstrapApp(name, storage, avatar, _fresh, profileId, onlineCtx = null) {
  const isOnline = Boolean(onlineCtx?.online);
  const profilesButton = document.getElementById("profiles-entry");
  let home;
  profilesButton.onclick = () => home.show();
  document.querySelector(".app-header h1").textContent = "三国红颜录 · " + name;
  const formationRoot = document.getElementById("formation-view");
  const battleRoot = document.getElementById("battle-view");
  const battleControlsEl = document.getElementById("battle-controls");
  const battleStageEl = document.getElementById("battle-stage");
  const battleLogEl = document.getElementById("battle-log");

  // 后台预加载 12 张透明 Q 版立绘，绝不阻塞游戏启动
  preloadPortraits();

  let training = isOnline ? onlineCtx.save.training : loadTraining(storage);
  const recruitButton = document.getElementById("recruit-entry");
  const wallet = document.getElementById("wallet");
  const calendar = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" });
  const now = () => isOnline ? serverNow() : Date.now();
  const today = () => isOnline ? serverToday() : calendar.format(new Date());
  let portraitKey = "";
  function syncPortraits() {
    const map = portraitTierMap(training.affection);
    const key = JSON.stringify(map);
    if (key === portraitKey) return;
    portraitKey = key;
    setAffectionPortraitTiers(map);
    if (Object.keys(map).length) preloadPortraits(Object.keys(map));
  }
  function updateWallet() {
    syncPortraits();
    home?.refresh();
    wallet.textContent = "元宝 " + training.yuanbao + "　银两 " + training.silver;
  }
  updateWallet();
  const playerMap = trainingMap(training);
  function syncTraining(next) {
    training = next;
    for (const key of Object.keys(playerMap)) delete playerMap[key];
    Object.assign(playerMap, trainingMap(training));
    updateWallet();
  }
  function availableFormation(source) {
    const result = cloneFormation(source);
    const limits = playerProgress(training);
    result.reserves = result.reserves.slice(0, limits.reserves);
    for (const squad of [...result.starters, ...result.reserves]) {
      if (!playerMap[squad.mainId]) squad.mainId = null;
      squad.deputyIds = squad.mainId ? squad.deputyIds.filter(id => playerMap[id]).slice(0, limits.deputies) : [];
    }
    result.reserves = result.reserves.filter(squad => squad.mainId);
    return result;
  }
  const settled = new WeakMap();
  const battleIds = new WeakMap();
  const sparBattles = new WeakMap();
  let battlePending = false;
  const loaded = isOnline
    ? {
        restored: true,
        migratedFromV1: false,
        fallbackReason: null,
        saveStatus: SAVE_STATUS.SAVED,
        formation: onlineCtx.save.formation,
        assist: onlineCtx.save.assist,
        seed: onlineCtx.save.seed
      }
    : loadFormation({ storage, heroMap: HERO_MAP });
  let currentFormation = loaded.restored ? availableFormation(loaded.formation) : createEmptyFormation();
  let currentAssist = normalizeAssist(loaded.assist, {
    formation: currentFormation,
    heroMap: playerMap,
    data: training
  });
  let currentSeed = sanitizeSeed(loaded.seed, DEFAULT_SEED);
  let currentSaveStatus = loaded.saveStatus;
  let currentSaveDetail = "";

  let initialNotice = "";
  let initialNoticeType = "info";
  if (isOnline) {
    initialNotice = "已连接云端存档（服务端权威结算）。";
    initialNoticeType = "success";
  } else if (loaded.migratedFromV1) {
    if (loaded.saveStatus === SAVE_STATUS.SAVED) {
      initialNotice = "旧版编队已迁移并保存为 v2，您可继续补充第 3 席与后备武将。";
      initialNoticeType = "success";
    } else {
      initialNotice = "旧版编队已载入，但 v2 保存失败，当前编队仅在本次会话生效。";
      initialNoticeType = "warn";
      currentSaveDetail = "v2 写入失败，仅本次会话生效";
    }
  } else if (loaded.restored) {
    initialNotice = "已按当前玩家等级恢复编队。";
    initialNoticeType = "success";
  } else if (loaded.fallbackReason === "storage_unavailable") {
    initialNotice = "浏览器本地存储不可用，当前编队仅在本次会话生效。";
    initialNoticeType = "warn";
  } else if (loaded.fallbackReason && loaded.fallbackReason !== "empty") {
    initialNotice = "编队存档损坏，已切换为空编队。";
    initialNoticeType = "warn";
  }

  const sfx = createSfxEngine();
  const vfx = createVfxEngine({ stageEl: battleStageEl });

  const entry = document.getElementById("story-entry");
  const heading = document.querySelector(".brand-group h1");
  let originalTitle = heading.textContent;
  let storyResult = null;
  let storyKey = PROLOGUE;
  let playback = null;
  const battlefieldView = createBattlefieldView(battleStageEl, {
    onInspectOpen: () => playback?.pauseForInspect?.(),
    onInspectClose: () => playback?.resumeFromInspect?.()
  });
  const presentation = createPresentationCoordinator({ battlefieldView, vfx, sfx });

  function showMode(mode, stage = null) {
    battleRoot.classList.toggle("guangzong", CH1_ROUTE.includes(stage) || CH1_HARD_ROUTE.includes(stage));
    const isBattle = mode === "battle";
    if (!isBattle) heading.textContent = originalTitle;
    entry.hidden = isBattle;
    profilesButton.hidden = isBattle;
    wallet.hidden = isBattle;
    recruitButton.hidden = isBattle;
    formationRoot.hidden = isBattle;
    battleRoot.hidden = !isBattle;
    document.querySelector(".app-shell").classList.toggle("in-camp", !isBattle);
    if (isBattle) {
      home.hide();
      vfx.init();
      vfx.resize();
    } else {
      presentation.clear();
    }
  }

  playback = createPlaybackController({
    controlsEl: battleControlsEl,
    logEl: battleLogEl,
    battlefieldView,
    presentation,
    sfx,
    onFinished: result => finish(result, result.winner),
    onForfeit: result => finish(result, "enemy", true) // 按失败结算，不使用预演胜者
  });

  let formationSyncSeq = 0;
  let formationSyncPromise = Promise.resolve();
  function persistCurrentFormation() {
    if (isOnline) {
      const seq = ++formationSyncSeq;
      const snapFormation = cloneFormation(currentFormation);
      const snapAssist = [...currentAssist];
      const snapSeed = currentSeed;
      currentSaveStatus = SAVE_STATUS.SAVED;
      currentSaveDetail = "";
      formationSyncPromise = api.saveFormation(profileId, snapFormation, snapAssist, snapSeed).then(
        res => {
          if (seq !== formationSyncSeq) return;
          if (res.training) syncTraining(res.training);
          currentSaveStatus = SAVE_STATUS.SAVED;
          currentSaveDetail = "";
        },
        err => {
          if (seq !== formationSyncSeq) return;
          currentSaveStatus = SAVE_STATUS.FAILED;
          currentSaveDetail = err?.message || "云端保存失败";
          formationView.setState({
            saveStatus: currentSaveStatus,
            saveDetail: currentSaveDetail,
            notice: currentSaveDetail,
            noticeType: "error"
          });
        }
      );
      return { ok: true, status: SAVE_STATUS.SAVED, seed: snapSeed, error: null };
    }
    const res = saveFormation(currentFormation, {
      storage,
      seed: currentSeed,
      heroMap: HERO_MAP,
      assist: currentAssist
    });
    currentSaveStatus = res.status;
    currentSaveDetail = res.ok ? "" : res.error || "保存未生效";
    return res;
  }

  async function startFreeBattle() {
    sfx.unlock();
    if (battlePending) return;
    if (!formationUnlocked(currentFormation, training)) {
      formationView.setState({ notice: "阵容中含未解锁席位" });
      return;
    }
    const check = validateFormation(currentFormation, playerMap, {
      requireAtLeastOneStarter: true
    });
    if (!check.ok) {
      formationView.setState({ notice: check.errors[0], noticeType: "error" });
      return;
    }
    persistCurrentFormation();
    formationView.setState({
      saveStatus: currentSaveStatus,
      saveDetail: currentSaveDetail
    });

    if (isOnline) {
      battlePending = true;
      try {
        await formationSyncPromise;
        const res = await api.startFreeBattle(profileId, currentSeed);
        if (res.training) syncTraining(res.training);
        battleIds.set(res.result, res.battleId);
        showMode("battle");
        playback.loadBattle(res.result, true);
      } catch (err) {
        formationView.setState({ notice: err?.message || "无法发起战斗", noticeType: "error" });
      } finally {
        battlePending = false;
      }
      return;
    }

    const result = runBattle({
      playerFormation: currentFormation,
      enemyFormation: PRESET_ENEMY_FORMATION,
      seed: currentSeed,
      heroMap: playerMap,
      enemyHeroMap: HERO_MAP,
      assist: currentAssist
    });
    showMode("battle");
    playback.loadBattle(result, true);
  }

  async function startFriendSpar(friendUserId, friendName, closeDialog) {
    sfx.unlock();
    if (!isOnline) throw new Error("好友切磋仅在联网服可用");
    if (battlePending) throw new Error("正在开启战斗，请稍候");
    if (!formationUnlocked(currentFormation, training)) {
      throw new Error("阵容中含未解锁席位，请先在「武将编队」调整");
    }
    const check = validateFormation(currentFormation, playerMap, {
      requireAtLeastOneStarter: true
    });
    if (!check.ok) {
      throw new Error("请先在「武将编队」中上阵至少一名首发主将后再发起切磋");
    }
    battlePending = true;
    try {
      await formationSyncPromise;
      const res = await api.sparFriend(friendUserId);
      sparBattles.set(res.result, { friendUserId, friendName: res.friend?.heroName || friendName });
      closeDialog?.();
      heading.textContent = "好友切磋 · 对战 " + (res.friend?.heroName || friendName);
      showMode("battle");
      playback.loadBattle(res.result, true);
    } finally {
      battlePending = false;
    }
  }

  async function finish(result, winner, forfeited = false) {
    const spar = sparBattles.get(result);
    if (spar) {
      const backToFriend = () => {
        playback.stop();
        showMode("formation");
        home.show();
        home.openFriends(spar.friendUserId);
      };
      if (forfeited) {
        backToFriend();
        return;
      }
      const outcome = result.winner === "player"
        ? "切磋获胜"
        : result.winner === "enemy"
          ? "切磋惜败"
          : "双方战平";
      showResult({
        story: false,
        titleLabel: `好友切磋 · 对战 ${spar.friendName}`,
        winner: result.winner,
        log: battleLogEl,
        notice: `${outcome}（${result.rounds} 回合）· 切磋不消耗体力，不发放奖励`,
        back: backToFriend,
        backLabel: "返回好友",
        showNext: false,
        blocked: () => "",
        retry: () => {
          playback.stop();
          showMode("formation");
          home.show();
          startFriendSpar(spar.friendUserId, spar.friendName, null).catch((err) => {
            home.openFriends(spar.friendUserId, err?.message || "切磋发起失败");
          });
        }
      });
      return;
    }
    const story = result === storyResult;
    const replay = settled.has(result);
    let effectiveWinner = winner;
    if (!replay) {
      if (isOnline) {
        try {
          const res = await api.finishBattle(profileId, battleIds.get(result), forfeited);
          syncTraining(res.training);
          if (res.winner) effectiveWinner = res.winner;
          const notice = res.summary || (forfeited ? "已退出战斗 · 本场失败，无奖励" : "战斗已结算");
          settled.set(result, notice);
          formationView.setState({ notice, noticeType: "success" });
          if (story && effectiveWinner === "player") entry.textContent = "序章 · 初临三国";
        } catch (err) {
          const notice = err?.message || "结算同步失败，请刷新重试";
          settled.set(result, notice);
          formationView.setState({ notice, noticeType: "warn" });
        }
      } else {
        const loot = story && hasLoot(storyKey) && winner === "player"
          ? createRng(crypto.getRandomValues(new Uint32Array(1))[0] >>> 1) : null;
        const grant = settleBattle(training, winner, story ? storyKey : null, loot);
        training = grant.next;
        const saved = saveTraining(training, storage);
        updateWallet();
        const notice = grant.summary + (saved ? "" : "（仅本次会话）");
        settled.set(result, notice);
        formationView.setState({ notice, noticeType: saved ? "success" : "warn" });
        if (story && winner === "player") entry.textContent = "序章 · 初临三国";
      }
    }
    const back = () => { playback.stop(); showMode("formation"); };
    if (forfeited && training.guide === "first") { back(); return firstStage(); }
    if (forfeited) {
      showMode("formation");
      formationView.setState({ notice: replay ? "已退出重播" : "已退出战斗 · 本场失败，无奖励", noticeType: "warn" });
      return;
    }
    if (story && training.guide === "victory") return afterVictory(settled.get(result));
    if (story && training.guide === "oath") return oath(settled.get(result));
    if (story && training.guide === "train") {
      back();
      return guideTraining(settled.get(result));
    }
    const next = story && effectiveWinner === "player" ? nextStage(training,storyKey) : null;
    function blocked(key) {
      if (!story) return "";
      if (bagFull(training)) return "装备已满，请返回主页清理背包";
      if (!remaining(training,key,today())) return "该关今日挑战次数已用完";
      if (staminaAt(training.stamina,now()).value < staminaCost(key)) return "体力不足，挑战需要 " + staminaCost(key) + " 点体力";
      if (key !== PROLOGUE && !validateFormation(currentFormation,playerMap,{requireAtLeastOneStarter:true}).ok)
        return "请返回主页编队，上阵至少一名主将";
      return "";
    }
    const report = () => showResult({
      chapterTitle: story ? chapterName(storyKey) : "初临三国",
      stageTitle: story && storyKey !== PROLOGUE ? stageTitle(storyKey) : "",
      story, winner: effectiveWinner, log: battleLogEl,
      notice: settled.get(result),
      back: () => { back(); home.show(); },
      blocked: advance => blocked(advance ? next : storyKey),
      retry: () => {
        back();
        if (!story) return startFreeBattle();
        if (storyKey === PROLOGUE) return fightFirst();
        startEncounter(storyKey);
      },
      next: next ? () => { back(); launchStage(next); } : null
    });
    if (story && storyKey === BOSS && effectiveWinner === "player" && !replay) {
      showFinale(name, true, report);
    } else if (story && storyKey === CH1_BOSS && effectiveWinner === "player" && !replay) {
      showChapter1Story("yellow-9-end", name, report);
    } else report();
  }

  // [P1-01] 页面切到后台时交由播放器统一暂停事件定时器、VFX 与 SFX；返回前台仅恢复非手动/非浮层阻塞的播放
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => {
      playback?.setHiddenPaused?.(Boolean(document.hidden));
    });
  }
  // [MVP-1.6 / P1-04 / P1-03] 监听运行期系统“减少动态效果”与窗口尺寸变化，同步按钮状态与移动端声部上限
  if (typeof window !== "undefined") {
    if (typeof window.matchMedia === "function") {
      try {
        const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
        presentation.setReducedMotion(Boolean(mql.matches));
        playback?.syncAudioUi?.();
        mql.addEventListener?.("change", (e) => {
          presentation.setReducedMotion(Boolean(e.matches));
          playback?.syncAudioUi?.();
        });
      } catch {
        // ignore
      }
    }
    window.addEventListener("resize", () => {
      sfx.enforceVoiceLimit?.();
    });
  }

  function trainHero(selectedId, slot = null) {
    if (!playerMap[selectedId]) selectedId = training.owned[0];
    if (!selectedId) return;
    openTraining(selectedId, () => training, (id, type, itemId) => {
      if (isOnline) {
        return api.trainingAction(profileId, id, type, itemId).then(
          res => {
            syncTraining(res.training);
            formationView.setState({ selectedHeroId: id, activeFilter: "all", notice: res.notice, noticeType: res.changed ? "success" : "warn" });
            return res.notice;
          },
          err => err?.message || "操作失败，请重试"
        );
      }
      let next = type === "equip" ? equip(training, id, itemId)
        : type === "enhance" ? enhance(training, itemId) : upgrade(training, id, type);
      if (next === training) return "无法升级";
      if (type === "level") next = recordDailyTask(next, "hero_level", today(), 1);
      else if (type === "skill") next = recordDailyTask(next, "skill_level", today(), 1);
      else if (type === "enhance") next = recordDailyTask(next, "gear_level", today(), 1);
      training = next;
      updateWallet();
      Object.assign(playerMap, trainingMap(training));
      const saved = saveTraining(training, storage);
      const action = type === "tier" ? playerMap[id].name + " · 觉醒至 " + training.ranks[id].tier + " 阶"
        : type === "equip"
        ? (training.gear[itemId].owner ? playerMap[id].name + "装备了" : "已卸下") + gearItem(itemId).name
        : type === "enhance" ? gearItem(itemId).name + "升至 " + training.gear[itemId].level + " 级"
        : playerMap[id].name + (type === "level" ? " · 武将" : " · 技能") + "升至 " + training.ranks[id][type] + " 级";
      const notice = action + (saved ? "，已保存" : "，存储不可用，仅本次会话生效");
      formationView.setState({ selectedHeroId: id, activeFilter: "all", notice, noticeType: saved ? "success" : "warn" });
      return notice;
    }, slot, null, currentFormation, currentAssist);
  }

  const formationView = createFormationView(formationRoot, {
    onTrain: trainHero,
    onHome: () => training.guide === "story" ? guideStory() : home.show(),
    onStory: () => entry.click(),
    onRecruit: () => recruitButton.click(),
    onAssign(section, squadIndex, role, slotIndex, heroId) {
      sfx.unlock();
      const res = assignHeroToSlot(
        currentFormation,
        section,
        squadIndex,
        role,
        slotIndex,
        heroId,
        HERO_MAP,
        currentAssist
      );
      if (!res.ok) {
        formationView.setState({ notice: res.reason, noticeType: "error" });
        return;
      }
      if (!playerMap[heroId] || !formationUnlocked(res.formation, training)) {
        formationView.setState({ notice: "武将或阵容位尚未解锁" });
        return;
      }
      currentFormation = res.formation;
      const saveRes = persistCurrentFormation();
      const hero = HERO_MAP[heroId];
      const secLabel = section === "starters" ? "首发" : "后备";
      const posLabel = role === "main" ? "主将" : `副将 ${res.actualSlotIndex + 1}`;
      const baseMsg = `已将 ${hero.name} 放入${secLabel}第 ${res.actualSquadIndex + 1} 席（${posLabel}）。`;
      formationView.setState({
        formation: currentFormation,
        saveStatus: currentSaveStatus,
        saveDetail: currentSaveDetail,
        notice: saveRes.ok ? baseMsg : `${baseMsg}（${saveRes.error}）`,
        noticeType: saveRes.ok ? "success" : "warn"
      });
      if (training.guide === "formation" && heroId === "luzhi") {
        if (!isOnline) progress("story");
        else training = { ...training, guide: "story" };
        guideButton(formationRoot, "[data-cmd=home]", "卢植已上阵，点击「主页」");
      }
    },

    onRemove(section, squadIndex, role, slotIndex) {
      const res = removeHeroFromSlot(currentFormation, section, squadIndex, role, slotIndex);
      if (!res.ok) {
        formationView.setState({ notice: res.reason, noticeType: "error" });
        return;
      }
      currentFormation = res.formation;
      const saveRes = persistCurrentFormation();
      const extraMsg =
        section === "reserves" && role === "main" && res.shifted
          ? "已移除后备，后续后备自动前移。"
          : section === "starters" && role === "main" && res.clearedDeputies
            ? "已卸下主将并同步清空该席副将。"
            : role === "deputy" && res.shifted
              ? "已卸下副将，后续副将已自动前移。"
              : "已卸下武将。";
      formationView.setState({
        formation: currentFormation,
        saveStatus: currentSaveStatus,
        saveDetail: currentSaveDetail,
        notice: saveRes.ok ? extraMsg : `${extraMsg}（${saveRes.error}）`,
        noticeType: saveRes.ok ? "info" : "warn"
      });
    },

    onSwapReserves(a, b) {
      const res = swapReserveOrder(currentFormation, a, b);
      if (!res.ok) {
        formationView.setState({ notice: res.reason, noticeType: "error" });
        return;
      }
      currentFormation = res.formation;
      const saveRes = persistCurrentFormation();
      formationView.setState({
        formation: currentFormation,
        saveStatus: currentSaveStatus,
        saveDetail: currentSaveDetail,
        notice: saveRes.ok
          ? "已交换后备出战顺序。"
          : `已交换后备顺序（${saveRes.error}）`,
        noticeType: saveRes.ok ? "success" : "warn"
      });
    },

    onSeedChange(nextSeed) {
      const safe = sanitizeSeed(nextSeed, currentSeed);
      currentSeed = safe;
      persistCurrentFormation();
      formationView.setState({
        seed: currentSeed,
        saveStatus: currentSaveStatus,
        saveDetail: currentSaveDetail
      });
    },

    onResetDefault() {
      currentFormation = availableFormation(DEFAULT_PLAYER_FORMATION);
      currentSeed = DEFAULT_SEED;
      const saveRes = persistCurrentFormation();
      formationView.setState({
        formation: currentFormation,
        seed: currentSeed,
        saveStatus: currentSaveStatus,
        saveDetail: currentSaveDetail,
        notice: saveRes.ok
          ? "已恢复当前等级默认阵容并重置种子。"
          : `已恢复当前等级默认阵容（${saveRes.error}）`,
        noticeType: saveRes.ok ? "info" : "warn"
      });
    },

    // [P1-02] 严格保持与 formation.js 约定的 onClear 回调名称
    onClear() {
      currentFormation = createEmptyFormation();
      const saveRes = persistCurrentFormation();
      formationView.setState({
        formation: currentFormation,
        assist: currentAssist,
        saveStatus: currentSaveStatus,
        saveDetail: currentSaveDetail,
        notice: saveRes.ok ? "已清空我方所有首发与后备席位。" : `已清空席位（${saveRes.error}）`,
        noticeType: saveRes.ok ? "info" : "warn"
      });
    },

    onStartBattle: startFreeBattle,
    onAssistAssign(slot, heroId) {
      sfx.unlock();
      const res = assignAssist(currentAssist, slot, heroId, {
        formation: currentFormation,
        heroMap: playerMap,
        data: training
      });
      if (!res.ok) {
        formationView.setState({ notice: res.reason, noticeType: "error" });
        return;
      }
      currentAssist = res.assist;
      const saveRes = persistCurrentFormation();
      const hero = HERO_MAP[heroId];
      formationView.setState({
        formation: currentFormation,
        assist: currentAssist,
        saveStatus: currentSaveStatus,
        saveDetail: currentSaveDetail,
        notice: (saveRes.ok ? "" : `（${saveRes.error}）`) + `已将 ${hero.name} 放入助战第 ${slot + 1} 位。`,
        noticeType: saveRes.ok ? "success" : "warn"
      });
    },
    onAssistRemove(slot) {
      const res = removeAssist(currentAssist, slot);
      if (!res.ok) {
        formationView.setState({ notice: res.reason, noticeType: "error" });
        return;
      }
      currentAssist = res.assist;
      const saveRes = persistCurrentFormation();
      formationView.setState({
        formation: currentFormation,
        assist: currentAssist,
        saveStatus: currentSaveStatus,
        saveDetail: currentSaveDetail,
        notice: saveRes.ok ? "已卸下助战武将。" : `已卸下助战武将（${saveRes.error}）`,
        noticeType: saveRes.ok ? "info" : "warn"
      });
    }
  }, { playerMap, getData: () => training });

  formationView.setState({
    formation: currentFormation,
    assist: currentAssist,
    seed: currentSeed,
    saveStatus: currentSaveStatus,
    saveDetail: currentSaveDetail,
    notice: initialNotice,
    noticeType: initialNoticeType
  });

  showMode("formation");
  recruitButton.onclick = () => openRecruit(() => training, (method, amount) => {
    if (isOnline) {
      return api.recruit(profileId, method, amount).then(
        res => {
          syncTraining(res.training);
          const id = res.draws.find(draw => !draw.duplicate)?.id;
          if (id) formationView.setState({ selectedHeroId: id, activeFilter: "all",
            notice: playerMap[id].name + "已加入武将池", noticeType: "success" });
          return { draws: res.draws, saved: true };
        },
        () => null
      );
    }
    const result = method === "guide" ? guideDraw(training) : recruit(training, method, amount,
      Date.now(), createRng(crypto.getRandomValues(new Uint32Array(1))[0] >>> 1));
    if (!result) return null;
    training = recordDailyTask(result.state, "recruit", today(), 1);
    Object.assign(playerMap, trainingMap(training));
    updateWallet();
    const saved = saveTraining(training, storage);
    const id = result.draws.find(draw => !draw.duplicate)?.id;
    if (id) formationView.setState({ selectedHeroId: id, activeFilter: "all",
      notice: playerMap[id].name + "已加入武将池", noticeType: "success" });
    return { draws: result.draws, saved };
  }, training.guide === "draw" ? (close, saved) => {
    arrival(close, saved);
  } : null, now);

  async function fightFirst() {
    sfx.unlock();
    if (battlePending) return;
    if (isOnline) {
      battlePending = true;
      try {
        const res = await api.startStageBattle(profileId, PROLOGUE);
        storyKey = PROLOGUE;
        storyResult = res.result;
        battleIds.set(res.result, res.battleId);
        syncTraining(res.training);
        heading.textContent = "序章 · 陌路初逢　1 对 2";
        showMode("battle", storyKey);
        playback.loadBattle(storyResult, true);
      } catch {
        home.show();
      } finally {
        battlePending = false;
      }
      return;
    }
    const next = beginStage(training, PROLOGUE, today(), Date.now());
    if (next === training) return home.show();
    storyKey = PROLOGUE;
    storyResult = firstEncounter(playerMap.zhugeliang ? playerMap : HERO_MAP);
    training = next;
    saveTraining(training, storage);
    heading.textContent = "序章 · 陌路初逢　1 对 2";
    showMode("battle", storyKey);
    playback.loadBattle(storyResult, true);
  }
  const onlineLogout = async () => {
    try { await api.logout(); } catch { /* ignore */ }
    location.reload();
  };
  const firstStage = () => showPrologue(
    fightFirst,
    training.prologueCleared,
    () => remaining(training, PROLOGUE, today()),
    name,
    () => training.guide === "first" ? (isOnline ? onlineLogout() : location.reload()) : home.show(),
    training.guide === "first",
    isOnline && training.guide === "first" ? "退出登录" : null
  );
  if (training.prologueCleared) entry.textContent = "序章 · 初临三国";

  const onlineHomeExtras = isOnline ? {
    isOnline: true,
    onlineUser: onlineCtx.user,
    onSpar: startFriendSpar,
    onLogout: onlineLogout,
    onExport: async () => {
      try {
        const data = await api.exportSave(profileId);
        const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
        const link = document.createElement("a");
        const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
        link.href = url;
        link.download = "三国红颜录-" + name.replace(/[^\p{L}\p{N}_-]/gu, "_") + "-" + stamp + ".json";
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        return "已请求下载云端存档备份 JSON。";
      } catch (err) {
        return err?.message || "导出失败，请稍后重试。";
      }
    },
    setHomeHero: heroId => api.setHomeHero(profileId, heroId).then(
      res => { syncTraining(res.training); return true; },
      () => false
    ),
    claimChest: threshold => api.claimDailyChest(profileId, threshold).then(
      res => { syncTraining(res.training); return res.message; },
      err => err?.message || "领取失败，请重试"
    ),
    claimAllChests: () => api.claimAllDailyChests(profileId).then(
      res => { syncTraining(res.training); return res.message; },
      err => err?.message || "领取失败，请重试"
    ),
    affectionActions: {
      buyGift: giftId => api.buyGift(profileId, giftId).then(
        res => { syncTraining(res.training); return res.result; },
        err => ({ ok: false, message: err?.message || "购买失败，请重试" })
      ),
      giveGift: (heroId, giftId) => api.giveGift(profileId, heroId, giftId).then(
        res => { syncTraining(res.training); return res.result; },
        err => ({ ok: false, message: err?.message || "赠送失败，请重试" })
      ),
      selectPortrait: (heroId, tier) => api.selectPortrait(profileId, heroId, tier).then(
        res => { syncTraining(res.training); return res.result; },
        err => ({ ok: false, message: err?.message || "切换立绘失败" })
      ),
      startDate: heroId => api.startDate(profileId, heroId).then(
        res => { if (res.training) syncTraining(res.training); return res; },
        err => ({ ok: false, message: err?.message || "发起约会失败" })
      ),
      completeDate: (dateId, heroId, picks) => api.completeDate(profileId, dateId, heroId, picks).then(
        res => { syncTraining(res.training); return res.result; },
        err => ({ ok: false, message: err?.message || "约会结算失败" })
      )
    }
  } : {};

  home = createHome({
    name, avatar, profileId, data: () => training, sfx,
    today, now,
    ...onlineHomeExtras,
    claim() {
      if (isOnline) {
        return api.claimCheckin(profileId).then(
          res => { syncTraining(res.training); return res.message; },
          err => err?.message || "签到失败，请重试"
        );
      }
      const { next, message } = claimDay(training, today());
      if (next === training) return message;
      const latest = loadTraining(storage);
      if (latest.checkin.count !== training.checkin.count) return "签到记录已变更，请重新进入存档";
      if (!saveTraining(next, storage)) return "存档失败，奖励未领取，请重试";
      training = next;
      Object.assign(playerMap, trainingMap(training));
      updateWallet();
      return message;
    },
    craft(kind) {
      if (isOnline) {
        return api.craftGear(profileId, kind).then(
          res => { syncTraining(res.training); return res.message; },
          err => err?.message || "合成失败，请重试"
        );
      }
      const result = synthesize(training,kind,createRng(crypto.getRandomValues(new Uint32Array(1))[0] >>> 1));
      if (!result) return bagFull(training) ? "装备已满，请先清理背包" : "碎片不足";
      if (!saveTraining(result.next,storage)) return "存档失败，碎片已保留";
      training = result.next;
      return "合成成功 · " + result.item.quality + "装 · " + result.item.name;
    },
    salvage(id) {
      if (isOnline) {
        return api.salvageGear(profileId, id).then(
          res => { syncTraining(res.training); return res.ok; },
          () => false
        );
      }
      const next = salvage(training, id);
      if (next === training || !saveTraining(next, storage)) return false;
      training = next;
      updateWallet();
      return true;
    },
    save(input, portrait) {
      if (isOnline) {
        return api.editProfile(profileId, input, portrait).then(res => {
          name = res.name;
          heading.textContent = originalTitle = "三国红颜录 · " + name;
          return name;
        });
      }
      name = storage.editProfile(input, portrait);
      heading.textContent = originalTitle = "三国红颜录 · " + name;
      return name;
    },
    soundChanged: () => playback.syncAudioUi(),
    commit(next) {
      if (isOnline) return true;
      if (!saveTraining(next, storage)) return false;
      training = next;
      Object.assign(playerMap, trainingMap(training));
      updateWallet();
      return true;
    },
    rng() {
      return createRng((crypto.getRandomValues(new Uint32Array(1))[0] >>> 1) || 1);
    },
    formation: () => {
      formationView.first();
      if (["wear", "forge", "study"].includes(training.guide)) {
        const seat = currentFormation.starters.findIndex(s => s.mainId === "luzhi");
        if (seat > 0) formationRoot.querySelector(`[data-seat="${seat}"]`).click();
        return equipmentStep();
      }
      if (training.guide === "formation") guideButton(formationRoot, ".commander", "点击中央空位，选择卢植");
    },
    story: () => entry.click(),
    train: () => training.guide === "train" ? openTraining("luzhi", () => training, null, null, finishTraining) : trainHero("zhugeliang"),
    recruit: () => recruitButton.click()
  });
  const capital = document.getElementById("capital");
  function progress(guide) {
    training = { ...training, guide };
    if (isOnline) {
      if (guide) {
        api.advanceGuide(profileId, guide).then(res => {
          if (res.training) syncTraining(res.training);
        }).catch(() => {});
      }
      return;
    }
    saveTraining(training, storage);
  }
  function afterVictory(reward) {
    dialogue([["诸葛亮", "现在没时间解释了。后头还有不少追兵，我也有别的事要办。", "zhugeliang"]], () => {
      playback.stop();
      showMode("formation");
      progress("home");
      atHome();
    }, reward);
  }
  function atHome() {
    home.show();
    dialogue([["诸葛亮", "我要先离开了。走之前，先找个帮手来保护你吧。", "zhugeliang"]], () => {
      progress("draw");
      guideButton(capital, "[data-go=recruit]", "点击「武将招募」寻找帮手");
    });
  }
  function arrival(close, saved = true) {
    if (!close) home.show();
    dialogue([
      ["卢植", "我怎么到这儿来了？", "luzhi"],
      [name, "孔明？……人呢？刚才还在我身边的。"],
      ["卢植", "是你……冥冥之中，天意似乎要我保护你。若让你陨落，这个世界极有可能陷入浩劫！", "luzhi"],
      ["黄巾兵", "找到了！就在前面！快围上去！", "yellow"],
      ["卢植", "又来了一伙黄巾兵！快回首页，点开「武将编队」，让我上阵迎敌。", "luzhi"]
    ], () => {
      close?.();
      progress("formation");
      guideFormation();
    }, saved ? "获得四星武将 · 卢植" : "存档失败，仅本次会话有效");
  }
  function guideFormation() {
    home.show();
    guideButton(capital, "[data-go=formation]", "点击「武将编队」，让卢植上阵");
  }
  function guideStory() {
    home.show();
    guideButton(capital, "[data-go=story]", "卢植已上阵，点击「剧情模式」迎击追兵");
  }
  function guideTraining(reward = "") {
    home.show();
    dialogue([["卢植", "前方还有黄巾术士。把方才所得的经验卷取来，助我再进一步吧。", "luzhi"]], () => {
      guideButton(capital, "[data-go=train]", "点击「武将养成」升级卢植");
    }, reward);
  }
  async function finishTraining() {
    if (isOnline) {
      try {
        const res = await api.guideTrainLuzhi(profileId);
        syncTraining(res.training);
        formationView.setState({ formation: currentFormation });
        const info = res.level === res.before ? "卢植已准备就绪" : `卢植　等级 ${res.before} → ${res.level}`;
        dialogue([["卢植", "走吧，随我去会一会那黄巾术士！", "luzhi"]], guideThird, info);
      } catch (err) {
        dialogue([["提示", err?.message || "升级同步失败，请稍后重试。"]], guideTraining);
      }
      return;
    }
    const before = training.ranks.luzhi.level;
    let next = trainLuzhi(training);
    if (next.ranks.luzhi.level > before) next = recordDailyTask(next, "hero_level", today(), 1);
    training = next;
    Object.assign(playerMap, trainingMap(training));
    const saved = saveTraining(training, storage);
    updateWallet();
    formationView.setState({ formation: currentFormation });
    const level = training.ranks.luzhi.level;
    const info = level === before ? "卢植已准备就绪" : `卢植　等级 ${before} → ${level}`;
    dialogue([["卢植", "走吧，随我去会一会那黄巾术士！", "luzhi"]], guideThird,
      info + (saved ? "" : "（仅本次会话）"));
  }
  function guideThird() {
    home.show();
    guideButton(capital, "[data-go=story]", "点击「剧情模式」，进入第三关");
  }
  function oath(reward = "") {
    dialogue([
      ["黄巾统领", "且慢！我看你也是个明白人。交出卢植，随我归顺大贤良师，往后保你荣华富贵！", "yellowchief"],
      [name, "休想！卢植方才舍身救我，我岂会拿她的性命换富贵？"],
      ["黄巾统领", "好！那就别怪我不留情面了。", "yellowchief"],
      ["卢植", "（原以为天意要我护你，没想到危急关头，你竟也肯护我……）", "luzhi"],
      ["卢植", "你这份情义，我卢植记下了。今日纵然拼上性命，我也定护你周全！", "luzhi"],
      ["卢植", "这套铜装赠予你。敌众我寡，先到编队里替我整备一番，再去迎敌。", "luzhi"]
    ], () => {
      playback.stop();
      showMode("formation");
      progress("wear");
      guideEquipment();
    }, reward);
  }

  function guideEquipment() {
    home.show();
    guideButton(capital, "[data-go=formation]", "点击「武将编队」，为卢植整备");
  }

  function equipmentStep() {
    const step = training.guide;
    const preview = prepareElite(training);
    const cost = training.silver - preview.silver;
    const pieces = BRONZE.filter(item => preview.gear[item.id]?.owner === "luzhi");
    const names = pieces.map(item => item.name).join("、");
    const levels = pieces.map(item => item.name + " " + preview.gear[item.id].level + "级").join("、");
    const materials = BRONZE.map(({type}) => TYPES[type].material + "×" +
      (training.materials[type] - preview.materials[type])).join("　");
    const actions = {
      wear: ["点击右侧武器格，穿戴铜装", "穿戴铜装",
        names ? "为我穿上" + names + "。已有装备和其他武将穿戴的物品会保留。" : "已有装备在身，保持当前穿戴。", ""],
      forge: ["点击武器格，强化全套铜装", "强化铜装",
        cost ? "把铜装强化到：" + levels + "。" : "铜装已达目标或材料不足，先研习兵书吧。", materials],
      study: ["点击左侧「经略」，使用兵书", "研习经略",
        cost ? "用兵书将「经略」从 " + training.ranks.luzhi.skill + " 级提升到 " + preview.ranks.luzhi.skill + " 级。" : "经略已达目标或资源不足，准备迎战吧。",
        "兵书 ×" + (training.books - preview.books)]
    };
    const [hint, label, text, detail] = actions[step];
    const confirm = () => dialogue([["卢植", text, "luzhi"]], async () => {
      const advance = () => {
        if (training.guide !== "fourth") return equipmentStep();
        dialogue([["卢植", "准备妥当了。这一战，你只管站在我身后！", "luzhi"]], guideFourth,
          "经略 " + training.ranks.luzhi.skill + " 级");
      };
      if (isOnline) {
        try {
          const res = await api.guidePrepareElite(profileId);
          syncTraining(res.training);
          formationView.setState({ formation: currentFormation });
          advance();
        } catch (err) {
          dialogue([["提示", err?.message || "整备同步失败，请稍后重试。"]], equipmentStep);
        }
        return;
      }
      let next = preview;
      if (step === "forge" && Object.entries(preview.gear).some(([id, item]) => (item?.level || 0) > (training.gear[id]?.level || 0))) {
        next = recordDailyTask(next, "gear_level", today(), 1);
      }
      if (step === "study" && preview.ranks.luzhi.skill > training.ranks.luzhi.skill) {
        next = recordDailyTask(next, "skill_level", today(), 1);
      }
      training = next;
      Object.assign(playerMap, trainingMap(training));
      updateWallet();
      const saved = saveTraining(training, storage);
      formationView.setState({ formation:currentFormation });
      if (saved) advance();
      else dialogue([["提示", "存档失败，本次整备仅在当前会话有效。"]], advance);
    }, cost ? detail + "　银两 ×" + cost : "", cost || step === "wear" ? label : "继续");
    const seat = currentFormation.starters.findIndex(s => s.mainId === "luzhi");
    if (seat < 0) return confirm();
    const target = step === "study" ? "[data-cmd=skill]" : "[data-gear-type=weapon]";
    guideButton(formationRoot, target, hint, confirm);
  }

  function guideFourth() {
    home.show();
    guideButton(capital, "[data-go=story]", "点击「剧情模式」，挑战第四关黄巾统领");
  }
  function launchStage(key) {
    if (key === PROLOGUE) return firstStage();
    if (key === BOSS) return showFinale(name, false, () => startEncounter(key), () => home.show());
    if (hasChapter1Story(key)) return showChapter1Story(key, name, () => startEncounter(key), () => home.show());
    startEncounter(key);
  }
  async function startEncounter(key) {
    sfx.unlock();
    if (battlePending) return;
    if (isOnline) {
      battlePending = true;
      try {
        await formationSyncPromise;
        const res = await api.startStageBattle(profileId, key);
        storyResult = res.result;
        storyKey = key;
        battleIds.set(res.result, res.battleId);
        syncTraining(res.training);
        heading.textContent = chapterName(key) + " · " + stageTitle(key);
        showMode("battle", storyKey);
        playback.loadBattle(storyResult, true);
      } catch (err) {
        home.show();
        formationView.setState({ notice: err?.message || "无法开启关卡", noticeType: "error" });
      } finally {
        battlePending = false;
      }
      return;
    }
    const next = beginStage(training, key, today(), Date.now());
    if (next === training) return home.show();
    storyResult = chapterEncounter(key, playerMap, currentFormation, currentAssist);
    storyKey = key;
    training = next;
    progress(null);
    heading.textContent = chapterName(key) + " · " + stageTitle(key);
    showMode("battle", storyKey);
    playback.loadBattle(storyResult, true);
  }
  function openStory() {
    if (bagFull(training)) {
      home.show();
      return home.cleanup();
    }
    const ready = validateFormation(currentFormation, playerMap, { requireAtLeastOneStarter:true }).ok;
    stageMenu({ data:training, today, ready, enter:launchStage, close:() => home.show() });
  }
  entry.onclick = openStory;
  if (training.guide === "first") firstStage();
  else if (training.guide === "oath") oath();
  else if (["wear", "forge", "study"].includes(training.guide)) guideEquipment();
  else if (training.guide === "fourth") guideFourth();
  else if (training.guide === "train") guideTraining();
  else if (training.guide === "third") guideThird();
  else if (training.guide === "victory") afterVictory("第一关已通关 · 奖励已领取");
  else if (training.guide === "home") atHome();
  else if (training.guide === "draw") {
    home.show();
    guideButton(capital, "[data-go=recruit]", "点击「武将招募」寻找帮手");
  } else if (training.guide === "arrival") arrival();
  else if (training.guide === "formation" || training.guide === "story") {
    if (currentFormation.starters.some(s => s.mainId === "luzhi")) {
      progress("story");
      guideStory();
    } else {
      progress("formation");
      guideFormation();
    }
  } else home.show();
}

startViewport(resume => selectProfile(bootstrapApp, resume));

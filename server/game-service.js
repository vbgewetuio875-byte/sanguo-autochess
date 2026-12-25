import crypto from "node:crypto";
import { withTransaction } from "./db.js";
import { AuthError } from "./auth.js";

import { HEROES, HERO_MAP, PRESET_ENEMY_FORMATION } from "../src/core/heroes.js";
import { createRng, DEFAULT_SEED, sanitizeSeed } from "../src/core/rng.js";
import {
  cloneFormation,
  createEmptyFormation,
  validateFormation
} from "../src/core/rules.js";
import { runBattle } from "../src/core/battle.js";
import { firstEncounter, chapterEncounter } from "../src/core/prologue.js";
import {
  normalizeTraining,
  trainingMap,
  upgrade,
  trainLuzhi,
  prepareElite,
  setHomeHero
} from "../src/core/training.js";
import {
  equip,
  enhance,
  gearItem,
  bagFull,
  synthesize,
  salvage
} from "../src/core/equipment.js";
import { recruit, guideDraw } from "../src/core/recruit.js";
import {
  PROLOGUE,
  hasLoot,
  beginStage,
  settleBattle,
  unlocked,
  remaining,
  staminaCost
} from "../src/core/stages.js";
import { staminaAt, loadStamina } from "../src/core/stamina.js";
import { claimDay } from "../src/core/checkin.js";
import {
  claimDailyChest,
  claimAllDailyChests,
  recordDailyTask,
  rollDailyDay
} from "../src/core/daily.js";
import {
  buyGift,
  giveGift,
  selectPortraitTier,
  pickDateStory,
  completeDate,
  dateState,
  rollAffectionDay
} from "../src/core/affection.js";
import { createEmptyAssist, normalizeAssist } from "../src/core/assist.js";
import { playerProgress, formationUnlocked } from "../src/core/player.js";

const CALENDAR = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" });

export function serverToday(nowMs = Date.now()) {
  return CALENDAR.format(new Date(nowMs));
}

export function cryptoRng() {
  const seed = (crypto.randomBytes(4).readUInt32BE(0) >>> 1) || 1;
  return createRng(seed);
}

function validateSaveName(input) {
  if (typeof input !== "string") throw new AuthError("请输入 1 至 12 个字符的主角姓名", 400);
  const name = input.trim();
  if (!name || [...name].length > 12) {
    throw new AuthError("请输入 1 至 12 个字符的主角姓名", 400);
  }
  return name;
}

function checksum(payload) {
  let hash = 2166136261;
  for (const byte of new TextEncoder().encode(JSON.stringify(payload))) {
    hash = Math.imul(hash ^ byte, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function defaultFormationBlob() {
  return {
    version: 2,
    seed: DEFAULT_SEED,
    formation: createEmptyFormation(),
    assist: createEmptyAssist()
  };
}

export function parseJsonSafe(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function sanitizeFormationForTraining(rawFormationBlob, training) {
  const blob = rawFormationBlob && typeof rawFormationBlob === "object"
    ? rawFormationBlob
    : defaultFormationBlob();
  const playerMap = trainingMap(training);
  const limits = playerProgress(training);
  let formation = createEmptyFormation();
  try {
    const candidate = cloneFormation(blob.formation);
    const check = validateFormation(candidate, HERO_MAP, { requireAtLeastOneStarter: false });
    if (check.ok) {
      candidate.reserves = candidate.reserves.slice(0, limits.reserves);
      for (const squad of [...candidate.starters, ...candidate.reserves]) {
        if (!playerMap[squad.mainId]) squad.mainId = null;
        squad.deputyIds = squad.mainId
          ? squad.deputyIds.filter((id) => playerMap[id]).slice(0, limits.deputies)
          : [];
      }
      candidate.reserves = candidate.reserves.filter((squad) => squad.mainId);
      formation = candidate;
    }
  } catch {
    formation = createEmptyFormation();
  }
  const assist = normalizeAssist(blob.assist, {
    formation,
    heroMap: playerMap,
    data: training
  });
  const seed = sanitizeSeed(blob.seed, DEFAULT_SEED);
  return { version: 2, seed, formation, assist };
}

function loadSaveRow(db, userId, saveId) {
  const row = db
    .prepare("SELECT * FROM saves WHERE id = ? AND user_id = ?")
    .get(saveId, userId);
  if (!row) throw new AuthError("存档不存在或无权访问", 404);
  return row;
}

function rollDays(training, today) {
  let next = training;
  const d = rollDailyDay(next, today);
  if (d.changed) next = d.next;
  const a = rollAffectionDay(next, today);
  if (a.changed) next = a.next;
  return next;
}

function parseTrainingPreservePending(rawJson) {
  const raw = parseJsonSafe(rawJson, null);
  const normalized = normalizeTraining(raw);
  // normalizeTraining calls loadStamina() which clears pending stamina;
  // restore pending stamina if a battle is legitimately in progress.
  if (raw?.stamina && (raw.stamina.pending === 5 || raw.stamina.pending === 10)) {
    return {
      ...normalized,
      stamina: {
        value: Number.isInteger(raw.stamina.value) ? raw.stamina.value : normalized.stamina.value,
        at: Number.isSafeInteger(raw.stamina.at) ? raw.stamina.at : normalized.stamina.at,
        pending: raw.stamina.pending
      }
    };
  }
  return normalized;
}

export function createGameService(db, { nowFn = () => Date.now(), rngFn = cryptoRng } = {}) {
  function now() {
    return nowFn();
  }

  function today(ts = now()) {
    return serverToday(ts);
  }

  function listSaves(userId) {
    const rows = db
      .prepare("SELECT * FROM saves WHERE user_id = ? ORDER BY slot_index ASC")
      .all(userId);
    const slots = [null, null, null];
    for (const row of rows) {
      const training = normalizeTraining(parseJsonSafe(row.training_json, null));
      const progress = playerProgress(training);
      const cleared = Object.values(training.stages || {}).filter((s) => s?.cleared).length;
      slots[row.slot_index] = {
        id: row.id,
        slotIndex: row.slot_index,
        name: row.name,
        avatar: row.avatar || "",
        playerLevel: progress.level,
        playerLabel: progress.label,
        clearedCount: cleared,
        ownedCount: training.owned.length,
        gearCount: Object.keys(training.gear || {}).length,
        updatedAt: row.updated_at
      };
    }
    const ts = now();
    return { slots, serverNow: ts, serverToday: today(ts) };
  }

  function createSave(userId, slotIndex, nameInput) {
    if (slotIndex !== 0) {
      throw new AuthError("每个账号仅支持一个云端存档", 400);
    }
    const name = validateSaveName(nameInput);
    const ts = now();
    const day = today(ts);
    return withTransaction(db, () => {
      const existing = db
        .prepare("SELECT id FROM saves WHERE user_id = ? LIMIT 1")
        .get(userId);
      if (existing) throw new AuthError("该账号已有存档", 409);

      const id = crypto.randomUUID();
      const training = rollDays(
        normalizeTraining({
          owned: [],
          gear: {},
          guide: "first",
          homeHero: "luzhi",
          stamina: { value: 200, at: ts }
        }),
        day
      );
      const formationBlob = defaultFormationBlob();
      db.prepare(
        `INSERT INTO saves (
          id, user_id, slot_index, name, avatar,
          training_json, formation_json, pending_battle_json, pending_date_json,
          created_at, updated_at
        ) VALUES (?, ?, 0, ?, '', ?, ?, NULL, NULL, ?, ?)`
      ).run(
        id,
        userId,
        name,
        JSON.stringify(training),
        JSON.stringify(formationBlob),
        ts,
        ts
      );
      return {
        save: {
          id,
          slotIndex: 0,
          name,
          avatar: "",
          training,
          ...formationBlob
        },
        serverNow: ts,
        serverToday: day
      };
    });
  }

  function getPrimarySave(userId) {
    const row = db
      .prepare("SELECT id FROM saves WHERE user_id = ? ORDER BY slot_index ASC LIMIT 1")
      .get(userId);
    if (!row) {
      const ts = now();
      return { save: null, serverNow: ts, serverToday: today(ts) };
    }
    return openSave(userId, row.id);
  }

  function deleteSave(userId, saveId) {
    return withTransaction(db, () => {
      loadSaveRow(db, userId, saveId);
      db.prepare("DELETE FROM saves WHERE id = ? AND user_id = ?").run(saveId, userId);
      return { ok: true };
    });
  }

  function openSave(userId, saveId) {
    const ts = now();
    const day = today(ts);
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      // Opening/reloading a save forfeits any interrupted battle and refunds pending stamina.
      const rawTraining = parseJsonSafe(row.training_json, null);
      let training = normalizeTraining(rawTraining);
      if (rawTraining?.stamina) {
        training = { ...training, stamina: loadStamina(rawTraining.stamina) };
      }
      training = rollDays(training, day);
      const formationBlob = sanitizeFormationForTraining(
        parseJsonSafe(row.formation_json, null),
        training
      );
      const avatar = training.owned.includes(row.avatar) ? row.avatar : "";
      db.prepare(
        `UPDATE saves
         SET training_json = ?, formation_json = ?, avatar = ?,
             pending_battle_json = NULL, pending_date_json = NULL, updated_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        JSON.stringify(training),
        JSON.stringify(formationBlob),
        avatar,
        ts,
        saveId,
        userId
      );
      return {
        save: {
          id: row.id,
          slotIndex: row.slot_index,
          name: row.name,
          avatar,
          training,
          ...formationBlob
        },
        serverNow: ts,
        serverToday: day
      };
    });
  }

  function exportSave(userId, saveId) {
    const ts = now();
    const row = loadSaveRow(db, userId, saveId);
    const training = normalizeTraining(parseJsonSafe(row.training_json, null));
    const formationBlob = sanitizeFormationForTraining(
      parseJsonSafe(row.formation_json, null),
      training
    );
    const payload = {
      name: row.name,
      avatar: row.avatar || "",
      exportedAt: new Date(ts).toISOString(),
      training,
      formation: formationBlob
    };
    return {
      format: "sanguo-autochess",
      version: 1,
      payload,
      checksum: checksum(payload)
    };
  }

  function editProfile(userId, saveId, nameInput, avatarInput) {
    const name = validateSaveName(nameInput);
    const ts = now();
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      const training = parseTrainingPreservePending(row.training_json);
      const avatar = typeof avatarInput === "string" && avatarInput ? avatarInput : "";
      if (avatar && !training.owned.includes(avatar)) {
        throw new AuthError("尚未拥有该武将头像", 400);
      }
      db.prepare(
        "UPDATE saves SET name = ?, avatar = ?, updated_at = ? WHERE id = ? AND user_id = ?"
      ).run(name, avatar, ts, saveId, userId);
      return { name, avatar, serverNow: ts, serverToday: today(ts) };
    });
  }

  function updateHomeHero(userId, saveId, heroId) {
    const ts = now();
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      const training = parseTrainingPreservePending(row.training_json);
      const next = setHomeHero(training, heroId);
      if (next !== training) {
        db.prepare(
          "UPDATE saves SET training_json = ?, updated_at = ? WHERE id = ? AND user_id = ?"
        ).run(JSON.stringify(next), ts, saveId, userId);
      }
      return { training: next, serverNow: ts, serverToday: today(ts) };
    });
  }

  function updateFormation(userId, saveId, body) {
    const ts = now();
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      let training = parseTrainingPreservePending(row.training_json);
      const playerMap = trainingMap(training);
      const nextFormation = cloneFormation(body?.formation);
      const check = validateFormation(nextFormation, playerMap, {
        requireAtLeastOneStarter: false
      });
      if (!check.ok) {
        throw new AuthError(check.errors[0] || "编队非法", 400);
      }
      if (!formationUnlocked(nextFormation, training)) {
        throw new AuthError("阵容中含未解锁席位", 400);
      }
      const nextAssist = normalizeAssist(body?.assist, {
        formation: nextFormation,
        heroMap: playerMap,
        data: training
      });
      const currentBlob = parseJsonSafe(row.formation_json, defaultFormationBlob());
      const seed = sanitizeSeed(body?.seed, sanitizeSeed(currentBlob?.seed, DEFAULT_SEED));

      // Tutorial transition: placing Luzhi advances formation -> story.
      if (training.guide === "formation" && nextFormation.starters.some((s) => s.mainId === "luzhi")) {
        training = { ...training, guide: "story" };
      }

      const blob = { version: 2, seed, formation: nextFormation, assist: nextAssist };
      db.prepare(
        "UPDATE saves SET training_json = ?, formation_json = ?, updated_at = ? WHERE id = ? AND user_id = ?"
      ).run(JSON.stringify(training), JSON.stringify(blob), ts, saveId, userId);

      return {
        ...blob,
        training,
        serverNow: ts,
        serverToday: today(ts)
      };
    });
  }

  function advanceGuide(userId, saveId, step) {
    const ts = now();
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      const training = parseTrainingPreservePending(row.training_json);
      const formationBlob = sanitizeFormationForTraining(
        parseJsonSafe(row.formation_json, null),
        training
      );
      const allowed = {
        victory: ["home"],
        home: ["draw"],
        arrival: ["formation"],
        formation: ["story"],
        story: ["formation"],
        oath: ["wear"]
      };
      if (training.guide === step) {
        return { training, serverNow: ts, serverToday: today(ts) };
      }
      const nextAllowed = allowed[training.guide] || [];
      if (!nextAllowed.includes(step)) {
        throw new AuthError("当前引导状态不可切换至目标步骤", 400);
      }
      if (step === "story" && !formationBlob.formation.starters.some((s) => s.mainId === "luzhi")) {
        throw new AuthError("请先将卢植放入首发主将位", 400);
      }
      const next = { ...training, guide: step };
      db.prepare(
        "UPDATE saves SET training_json = ?, updated_at = ? WHERE id = ? AND user_id = ?"
      ).run(JSON.stringify(next), ts, saveId, userId);
      return { training: next, serverNow: ts, serverToday: today(ts) };
    });
  }

  function guideTrainLuzhi(userId, saveId) {
    const ts = now();
    const day = today(ts);
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      const training = rollDays(parseTrainingPreservePending(row.training_json), day);
      if (training.guide !== "train") {
        throw new AuthError("当前不在卢植升级引导阶段", 400);
      }
      const before = training.ranks.luzhi.level;
      let next = trainLuzhi(training);
      if (next.ranks.luzhi.level > before) {
        next = recordDailyTask(next, "hero_level", day, 1);
      }
      db.prepare(
        "UPDATE saves SET training_json = ?, updated_at = ? WHERE id = ? AND user_id = ?"
      ).run(JSON.stringify(next), ts, saveId, userId);
      return {
        before,
        level: next.ranks.luzhi.level,
        training: next,
        serverNow: ts,
        serverToday: day
      };
    });
  }

  function guidePrepareElite(userId, saveId) {
    const ts = now();
    const day = today(ts);
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      const training = rollDays(parseTrainingPreservePending(row.training_json), day);
      if (!["wear", "forge", "study"].includes(training.guide)) {
        throw new AuthError("当前不在装备整备引导阶段", 400);
      }
      const step = training.guide;
      let next = prepareElite(training);
      if (
        step === "forge" &&
        Object.entries(next.gear).some(
          ([id, item]) => (item?.level || 0) > (training.gear[id]?.level || 0)
        )
      ) {
        next = recordDailyTask(next, "gear_level", day, 1);
      }
      if (step === "study" && next.ranks.luzhi.skill > training.ranks.luzhi.skill) {
        next = recordDailyTask(next, "skill_level", day, 1);
      }
      db.prepare(
        "UPDATE saves SET training_json = ?, updated_at = ? WHERE id = ? AND user_id = ?"
      ).run(JSON.stringify(next), ts, saveId, userId);
      return { training: next, serverNow: ts, serverToday: day };
    });
  }

  function startStageBattle(userId, saveId, stageKey) {
    if (typeof stageKey !== "string" || !stageKey) {
      throw new AuthError("无效关卡", 400);
    }
    const ts = now();
    const day = today(ts);
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      // Refund any un-settled previous battle stamina before starting a new one.
      const rawTraining = parseJsonSafe(row.training_json, null);
      let training = normalizeTraining(rawTraining);
      if (rawTraining?.stamina) {
        training = { ...training, stamina: loadStamina(rawTraining.stamina) };
      }
      training = rollDays(training, day);

      if (bagFull(training)) throw new AuthError("装备已满，请返回主页清理背包", 400);
      if (!unlocked(training, stageKey)) throw new AuthError("该关卡尚未解锁", 400);
      if (remaining(training, stageKey, day) <= 0) {
        throw new AuthError("该关今日挑战次数已用完", 400);
      }
      if (staminaAt(training.stamina, ts).value < staminaCost(stageKey)) {
        throw new AuthError(`体力不足，挑战需要 ${staminaCost(stageKey)} 点体力`, 400);
      }

      const formationBlob = sanitizeFormationForTraining(
        parseJsonSafe(row.formation_json, null),
        training
      );
      const playerMap = trainingMap(training);

      if (stageKey !== PROLOGUE) {
        if (!formationUnlocked(formationBlob.formation, training)) {
          throw new AuthError("阵容中含未解锁席位", 400);
        }
        const check = validateFormation(formationBlob.formation, playerMap, {
          requireAtLeastOneStarter: true
        });
        if (!check.ok) {
          throw new AuthError(check.errors[0] || "请先上阵至少一名主将", 400);
        }
      }

      const nextTraining = beginStage(training, stageKey, day, ts);
      if (nextTraining === training) {
        throw new AuthError("无法开启该关卡", 400);
      }
      const persistedTraining =
        stageKey === PROLOGUE ? nextTraining : { ...nextTraining, guide: null };

      const result =
        stageKey === PROLOGUE
          ? firstEncounter(playerMap.zhugeliang ? playerMap : HERO_MAP)
          : chapterEncounter(stageKey, playerMap, formationBlob.formation, formationBlob.assist);

      const battleId = crypto.randomUUID();
      const pendingBattle = {
        battleId,
        stageKey,
        isFree: false,
        winner: result.winner,
        createdAt: ts
      };

      db.prepare(
        `UPDATE saves
         SET training_json = ?, pending_battle_json = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(JSON.stringify(persistedTraining), JSON.stringify(pendingBattle), ts, saveId, userId);

      return {
        battleId,
        stageKey,
        result,
        training: persistedTraining,
        serverNow: ts,
        serverToday: day
      };
    });
  }

  function startFreeBattle(userId, saveId, seedInput) {
    const ts = now();
    const day = today(ts);
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      const rawTraining = parseJsonSafe(row.training_json, null);
      let training = normalizeTraining(rawTraining);
      if (rawTraining?.stamina) {
        training = { ...training, stamina: loadStamina(rawTraining.stamina) };
      }
      training = rollDays(training, day);

      const formationBlob = sanitizeFormationForTraining(
        parseJsonSafe(row.formation_json, null),
        training
      );
      const playerMap = trainingMap(training);
      if (!formationUnlocked(formationBlob.formation, training)) {
        throw new AuthError("阵容中含未解锁席位", 400);
      }
      const check = validateFormation(formationBlob.formation, playerMap, {
        requireAtLeastOneStarter: true
      });
      if (!check.ok) {
        throw new AuthError(check.errors[0] || "编队非法", 400);
      }

      const safeSeed = sanitizeSeed(seedInput, formationBlob.seed);
      const nextBlob = { ...formationBlob, seed: safeSeed };

      const result = runBattle({
        playerFormation: formationBlob.formation,
        enemyFormation: PRESET_ENEMY_FORMATION,
        seed: safeSeed,
        heroMap: playerMap,
        enemyHeroMap: HERO_MAP,
        assist: formationBlob.assist
      });

      const battleId = crypto.randomUUID();
      const pendingBattle = {
        battleId,
        stageKey: null,
        isFree: true,
        winner: result.winner,
        createdAt: ts
      };

      db.prepare(
        `UPDATE saves
         SET training_json = ?, formation_json = ?, pending_battle_json = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(
        JSON.stringify(training),
        JSON.stringify(nextBlob),
        JSON.stringify(pendingBattle),
        ts,
        saveId,
        userId
      );

      return {
        battleId,
        stageKey: null,
        result,
        training,
        serverNow: ts,
        serverToday: day
      };
    });
  }

  function finishBattle(userId, saveId, battleId, forfeited = false) {
    const ts = now();
    const day = today(ts);
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      const training = parseTrainingPreservePending(row.training_json);
      const pending = parseJsonSafe(row.pending_battle_json, null);

      if (!pending || !battleId || pending.battleId !== battleId) {
        return {
          alreadySettled: true,
          winner: null,
          summary: "",
          training,
          serverNow: ts,
          serverToday: day
        };
      }

      const effectiveWinner = forfeited ? "enemy" : pending.winner;
      const stageKey = pending.isFree ? null : pending.stageKey;
      const lootRng =
        stageKey && hasLoot(stageKey) && effectiveWinner === "player" ? rngFn() : null;
      const grant = settleBattle(training, effectiveWinner, stageKey, lootRng);

      db.prepare(
        `UPDATE saves
         SET training_json = ?, pending_battle_json = NULL, updated_at = ?
         WHERE id = ? AND user_id = ?`
      ).run(JSON.stringify(grant.next), ts, saveId, userId);

      return {
        alreadySettled: false,
        winner: effectiveWinner,
        summary: grant.summary,
        training: grant.next,
        serverNow: ts,
        serverToday: day
      };
    });
  }

  function doRecruit(userId, saveId, method, amount = 1) {
    const ts = now();
    const day = today(ts);
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      const training = rollDays(parseTrainingPreservePending(row.training_json), day);
      let result;
      if (method === "guide") {
        if (training.guide !== "draw") {
          throw new AuthError("当前不可使用序章赠送招募", 400);
        }
        result = guideDraw(training);
      } else {
        if (!["yuanbao", "silver", "free"].includes(method)) {
          throw new AuthError("无效招募方式", 400);
        }
        const drawCount = amount === 10 ? 10 : 1;
        result = recruit(training, method, drawCount, ts, rngFn());
      }
      if (!result) {
        throw new AuthError("资源不足或冷却未结束，无法招募", 400);
      }
      const next = recordDailyTask(result.state, "recruit", day, 1);
      db.prepare(
        "UPDATE saves SET training_json = ?, updated_at = ? WHERE id = ? AND user_id = ?"
      ).run(JSON.stringify(next), ts, saveId, userId);
      return {
        draws: result.draws,
        training: next,
        serverNow: ts,
        serverToday: day
      };
    });
  }

  function doTrainingAction(userId, saveId, heroId, type, itemId) {
    if (!["level", "skill", "tier", "equip", "enhance"].includes(type)) {
      throw new AuthError("无效养成操作", 400);
    }
    const ts = now();
    const day = today(ts);
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      const training = rollDays(parseTrainingPreservePending(row.training_json), day);
      let next =
        type === "equip"
          ? equip(training, heroId, itemId)
          : type === "enhance"
            ? enhance(training, itemId)
            : upgrade(training, heroId, type);

      if (next === training) {
        return {
          changed: false,
          notice: "无法升级",
          training,
          serverNow: ts,
          serverToday: day
        };
      }
      if (type === "level") next = recordDailyTask(next, "hero_level", day, 1);
      else if (type === "skill") next = recordDailyTask(next, "skill_level", day, 1);
      else if (type === "enhance") next = recordDailyTask(next, "gear_level", day, 1);

      db.prepare(
        "UPDATE saves SET training_json = ?, updated_at = ? WHERE id = ? AND user_id = ?"
      ).run(JSON.stringify(next), ts, saveId, userId);

      const heroName = HERO_MAP[heroId]?.name || "";
      const action =
        type === "tier"
          ? `${heroName} · 觉醒至 ${next.ranks[heroId].tier} 阶`
          : type === "equip"
            ? `${next.gear[itemId].owner ? `${heroName}装备了` : "已卸下"}${gearItem(itemId).name}`
            : type === "enhance"
              ? `${gearItem(itemId).name}升至 ${next.gear[itemId].level} 级`
              : `${heroName}${type === "level" ? " · 武将" : " · 技能"}升至 ${next.ranks[heroId][type]} 级`;

      return {
        changed: true,
        notice: `${action}，已保存`,
        training: next,
        serverNow: ts,
        serverToday: day
      };
    });
  }

  function doCraftGear(userId, saveId, kind) {
    const ts = now();
    const day = today(ts);
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      const training = parseTrainingPreservePending(row.training_json);
      const result = synthesize(training, kind, rngFn());
      if (!result) {
        return {
          ok: false,
          message: bagFull(training) ? "装备已满，请先清理背包" : "碎片不足",
          training,
          serverNow: ts,
          serverToday: day
        };
      }
      db.prepare(
        "UPDATE saves SET training_json = ?, updated_at = ? WHERE id = ? AND user_id = ?"
      ).run(JSON.stringify(result.next), ts, saveId, userId);
      return {
        ok: true,
        item: result.item,
        message: `合成成功 · ${result.item.quality}装 · ${result.item.name}`,
        training: result.next,
        serverNow: ts,
        serverToday: day
      };
    });
  }

  function doSalvageGear(userId, saveId, itemId) {
    const ts = now();
    const day = today(ts);
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      const training = parseTrainingPreservePending(row.training_json);
      const next = salvage(training, itemId);
      if (next === training) {
        return { ok: false, training, serverNow: ts, serverToday: day };
      }
      db.prepare(
        "UPDATE saves SET training_json = ?, updated_at = ? WHERE id = ? AND user_id = ?"
      ).run(JSON.stringify(next), ts, saveId, userId);
      return { ok: true, training: next, serverNow: ts, serverToday: day };
    });
  }

  function doClaimCheckin(userId, saveId) {
    const ts = now();
    const day = today(ts);
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      const training = rollDays(parseTrainingPreservePending(row.training_json), day);
      const { next, message } = claimDay(training, day);
      if (next !== training) {
        db.prepare(
          "UPDATE saves SET training_json = ?, updated_at = ? WHERE id = ? AND user_id = ?"
        ).run(JSON.stringify(next), ts, saveId, userId);
      }
      return { message, training: next, serverNow: ts, serverToday: day };
    });
  }

  function doClaimDailyChest(userId, saveId, threshold) {
    const ts = now();
    const day = today(ts);
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      const training = rollDays(parseTrainingPreservePending(row.training_json), day);
      const result = claimDailyChest(training, Number(threshold), day);
      if (result.ok) {
        db.prepare(
          "UPDATE saves SET training_json = ?, updated_at = ? WHERE id = ? AND user_id = ?"
        ).run(JSON.stringify(result.next), ts, saveId, userId);
      }
      return {
        ok: result.ok,
        message: result.message,
        training: result.ok ? result.next : training,
        serverNow: ts,
        serverToday: day
      };
    });
  }

  function doClaimAllDailyChests(userId, saveId) {
    const ts = now();
    const day = today(ts);
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      const training = rollDays(parseTrainingPreservePending(row.training_json), day);
      const result = claimAllDailyChests(training, day);
      if (result.ok) {
        db.prepare(
          "UPDATE saves SET training_json = ?, updated_at = ? WHERE id = ? AND user_id = ?"
        ).run(JSON.stringify(result.next), ts, saveId, userId);
      }
      return {
        ok: result.ok,
        message: result.message,
        training: result.ok ? result.next : training,
        serverNow: ts,
        serverToday: day
      };
    });
  }

  function doBuyGift(userId, saveId, giftId) {
    const ts = now();
    const day = today(ts);
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      const training = rollDays(parseTrainingPreservePending(row.training_json), day);
      const result = buyGift(training, giftId);
      if (result.ok) {
        db.prepare(
          "UPDATE saves SET training_json = ?, updated_at = ? WHERE id = ? AND user_id = ?"
        ).run(JSON.stringify(result.next), ts, saveId, userId);
      }
      return {
        result: { ...result, next: undefined },
        training: result.ok ? result.next : training,
        serverNow: ts,
        serverToday: day
      };
    });
  }

  function doGiveGift(userId, saveId, heroId, giftId) {
    const ts = now();
    const day = today(ts);
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      const training = rollDays(parseTrainingPreservePending(row.training_json), day);
      const result = giveGift(training, heroId, giftId);
      if (result.ok) {
        db.prepare(
          "UPDATE saves SET training_json = ?, updated_at = ? WHERE id = ? AND user_id = ?"
        ).run(JSON.stringify(result.next), ts, saveId, userId);
      }
      return {
        result: { ...result, next: undefined },
        training: result.ok ? result.next : training,
        serverNow: ts,
        serverToday: day
      };
    });
  }

  function doSelectPortrait(userId, saveId, heroId, tier) {
    const ts = now();
    const day = today(ts);
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      const training = parseTrainingPreservePending(row.training_json);
      const result = selectPortraitTier(training, heroId, Number(tier));
      if (result.ok) {
        db.prepare(
          "UPDATE saves SET training_json = ?, updated_at = ? WHERE id = ? AND user_id = ?"
        ).run(JSON.stringify(result.next), ts, saveId, userId);
      }
      return {
        result: { ...result, next: undefined },
        training: result.ok ? result.next : training,
        serverNow: ts,
        serverToday: day
      };
    });
  }

  function doStartDate(userId, saveId, heroId) {
    const ts = now();
    const day = today(ts);
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      const training = rollDays(parseTrainingPreservePending(row.training_json), day);
      if (!training.owned.includes(heroId)) {
        return { ok: false, message: "尚未结识，招募后方可约会", training, serverNow: ts, serverToday: day };
      }
      const visit = dateState(training.affection, day, heroId);
      if (!visit.available) {
        return {
          ok: false,
          message: visit.dated ? "今日已与她赴约" : "今日约会次数已用完",
          training,
          serverNow: ts,
          serverToday: day
        };
      }
      const story = pickDateStory(training.affection, heroId, rngFn());
      if (!story) {
        return { ok: false, message: "暂无可体验的约会剧情", training, serverNow: ts, serverToday: day };
      }
      const dateId = crypto.randomUUID();
      const pendingDate = { dateId, heroId, storyId: story.id, day, createdAt: ts };
      db.prepare(
        "UPDATE saves SET training_json = ?, pending_date_json = ?, updated_at = ? WHERE id = ? AND user_id = ?"
      ).run(JSON.stringify(training), JSON.stringify(pendingDate), ts, saveId, userId);
      return {
        ok: true,
        dateId,
        story,
        training,
        serverNow: ts,
        serverToday: day
      };
    });
  }

  function doCompleteDate(userId, saveId, dateId, heroId, picks) {
    const ts = now();
    const day = today(ts);
    return withTransaction(db, () => {
      const row = loadSaveRow(db, userId, saveId);
      const training = rollDays(parseTrainingPreservePending(row.training_json), day);
      const pending = parseJsonSafe(row.pending_date_json, null);
      if (!pending || !dateId || pending.dateId !== dateId || pending.heroId !== heroId) {
        return {
          result: { ok: false, message: "约会会话已失效，请重新发起约会" },
          training,
          serverNow: ts,
          serverToday: day
        };
      }
      const result = completeDate(training, heroId, picks, day, pending.storyId);
      if (result.ok) {
        db.prepare(
          "UPDATE saves SET training_json = ?, pending_date_json = NULL, updated_at = ? WHERE id = ? AND user_id = ?"
        ).run(JSON.stringify(result.next), ts, saveId, userId);
      } else {
        db.prepare(
          "UPDATE saves SET pending_date_json = NULL, updated_at = ? WHERE id = ? AND user_id = ?"
        ).run(ts, saveId, userId);
      }
      return {
        result: { ...result, next: undefined },
        training: result.ok ? result.next : training,
        serverNow: ts,
        serverToday: day
      };
    });
  }

  return {
    listSaves,
    getPrimarySave,
    createSave,
    deleteSave,
    openSave,
    exportSave,
    editProfile,
    updateHomeHero,
    updateFormation,
    advanceGuide,
    guideTrainLuzhi,
    guidePrepareElite,
    startStageBattle,
    startFreeBattle,
    finishBattle,
    doRecruit,
    doTrainingAction,
    doCraftGear,
    doSalvageGear,
    doClaimCheckin,
    doClaimDailyChest,
    doClaimAllDailyChests,
    doBuyGift,
    doGiveGift,
    doSelectPortrait,
    doStartDate,
    doCompleteDate
  };
}

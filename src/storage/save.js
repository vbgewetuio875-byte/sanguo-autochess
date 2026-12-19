// 版本化本地编队存档（v2：3 首发 + 0~2 后备；兼容旧 v1 2v2 存档自动迁移，损坏安全回退）

import { cloneAssist, createEmptyAssist, normalizeAssist } from "../core/assist.js";
import { DEFAULT_PLAYER_FORMATION, HERO_MAP } from "../core/heroes.js";
import { DEFAULT_SEED, isValidSeedInt, sanitizeSeed } from "../core/rng.js";
import { cloneFormation, createEmptySquad, validateFormation } from "../core/rules.js";

export const LEGACY_STORAGE_KEY = "sanguo_mvp_formation_save_v1";
export const STORAGE_KEY = "sanguo_mvp_formation_save_v2";
export const LEGACY_SAVE_VERSION = 1;
export const SAVE_VERSION = 2;

export const SAVE_STATUS = Object.freeze({
  SAVED: "saved",
  UNAVAILABLE: "unavailable",
  FAILED: "failed",
  UNSAVED: "unsaved"
});

function resolveStorage(customStorage) {
  if (customStorage !== undefined) return customStorage;
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

export function saveFormation(formation, options = {}) {
  const {
    storage: customStorage,
    key = STORAGE_KEY,
    seed = DEFAULT_SEED,
    heroMap = HERO_MAP,
    assist = createEmptyAssist()
  } = options;
  const storage = resolveStorage(customStorage);
  if (!storage) {
    return {
      ok: false,
      status: SAVE_STATUS.UNAVAILABLE,
      error: "当前浏览器存储不可用，仅在本次会话生效"
    };
  }

  let check;
  try {
    check = validateFormation(formation, heroMap, { requireAtLeastOneStarter: false });
  } catch {
    return {
      ok: false,
      status: SAVE_STATUS.FAILED,
      error: "编队校验异常，未保存"
    };
  }
  if (!check.ok) {
    return {
      ok: false,
      status: SAVE_STATUS.FAILED,
      error: `编队非法，未保存：${check.errors.join("；")}`
    };
  }

  const safeSeed = sanitizeSeed(seed, DEFAULT_SEED);
  const payload = {
    version: SAVE_VERSION,
    seed: safeSeed,
    formation: cloneFormation(formation),
    assist: cloneAssist(normalizeAssist(assist, { formation, heroMap }))
  };

  try {
    storage.setItem(key, JSON.stringify(payload));
    return { ok: true, status: SAVE_STATUS.SAVED, seed: safeSeed, error: null };
  } catch (err) {
    return {
      ok: false,
      status: SAVE_STATUS.FAILED,
      error: err?.message || "写入本地存档失败，刷新后可能丢失"
    };
  }
}

function tryMigrateV1Payload(parsed, heroMap) {
  if (
    !parsed ||
    typeof parsed !== "object" ||
    Array.isArray(parsed) ||
    parsed.version !== LEGACY_SAVE_VERSION ||
    !Array.isArray(parsed.formation) ||
    parsed.formation.length !== 2
  ) {
    return null;
  }

  const migrated = {
    starters: [
      parsed.formation[0],
      parsed.formation[1],
      createEmptySquad()
    ],
    reserves: []
  };
  const check = validateFormation(migrated, heroMap, { requireAtLeastOneStarter: false });
  if (!check.ok) return null;

  const restoredSeed = isValidSeedInt(parsed.seed)
    ? parsed.seed
    : sanitizeSeed(parsed.seed, DEFAULT_SEED);

  return {
    formation: cloneFormation(migrated),
    seed: restoredSeed
  };
}

export function loadFormation(options = {}) {
  const {
    storage: customStorage,
    key = STORAGE_KEY,
    legacyKey = LEGACY_STORAGE_KEY,
    heroMap = HERO_MAP
  } = options;

  const fallback = (reason, saveStatus = SAVE_STATUS.UNSAVED) => ({
    formation: cloneFormation(DEFAULT_PLAYER_FORMATION),
    seed: DEFAULT_SEED,
    assist: createEmptyAssist(),
    restored: false,
    migratedFromV1: false,
    fallbackReason: reason,
    saveStatus
  });

  const storage = resolveStorage(customStorage);
  if (!storage) {
    return fallback("storage_unavailable", SAVE_STATUS.UNAVAILABLE);
  }

  let rawV2 = null;
  try {
    rawV2 = storage.getItem(key);
  } catch {
    return fallback("storage_read_error", SAVE_STATUS.FAILED);
  }

  // 1) 优先读取并校验 v2 存档（严格区分键不存在 null 与空字符串损坏 ""，禁止空字符串误回退迁移旧 v1）
  if (rawV2 !== null) {
    let parsed = null;
    try {
      parsed = JSON.parse(rawV2);
    } catch {
      return fallback("corrupted_json", SAVE_STATUS.FAILED);
    }

    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed) ||
      parsed.version !== SAVE_VERSION
    ) {
      return fallback("version_mismatch", SAVE_STATUS.FAILED);
    }

    try {
      const check = validateFormation(parsed.formation, heroMap, {
        requireAtLeastOneStarter: false
      });
      if (!check.ok) {
        return fallback("invalid_formation", SAVE_STATUS.FAILED);
      }

      const restoredSeed = isValidSeedInt(parsed.seed)
        ? parsed.seed
        : sanitizeSeed(parsed.seed, DEFAULT_SEED);

      return {
        formation: cloneFormation(parsed.formation),
        seed: restoredSeed,
        assist: normalizeAssist(parsed.assist, { formation: parsed.formation, heroMap }),
        restored: true,
        migratedFromV1: false,
        fallbackReason: null,
        saveStatus: SAVE_STATUS.SAVED
      };
    } catch {
      return fallback("validation_exception", SAVE_STATUS.FAILED);
    }
  }

  // 2) v2 不存在时尝试读取并迁移旧 v1 存档（保留旧键不删除）
  let rawV1 = null;
  try {
    rawV1 = storage.getItem(legacyKey);
  } catch {
    return fallback("storage_read_error", SAVE_STATUS.FAILED);
  }

  if (rawV1 === null) {
    return fallback("empty", SAVE_STATUS.UNSAVED);
  }

  let parsedV1 = null;
  try {
    parsedV1 = JSON.parse(rawV1);
  } catch {
    return fallback("corrupted_json", SAVE_STATUS.FAILED);
  }

  try {
    const migrated = tryMigrateV1Payload(parsedV1, heroMap);
    if (!migrated) {
      return fallback("invalid_legacy_formation", SAVE_STATUS.FAILED);
    }

    const writeRes = saveFormation(migrated.formation, {
      storage,
      key,
      seed: migrated.seed,
      heroMap,
      assist: createEmptyAssist()
    });

    return {
      formation: migrated.formation,
      seed: migrated.seed,
      assist: createEmptyAssist(),
      restored: true,
      migratedFromV1: true,
      fallbackReason: null,
      saveStatus: writeRes.ok ? SAVE_STATUS.SAVED : writeRes.status
    };
  } catch {
    return fallback("validation_exception", SAVE_STATUS.FAILED);
  }
}

export function clearSavedFormation(options = {}) {
  const {
    storage: customStorage,
    key = STORAGE_KEY,
    legacyKey = LEGACY_STORAGE_KEY
  } = options;
  const storage = resolveStorage(customStorage);
  if (!storage) return false;
  try {
    storage.removeItem(key);
    storage.removeItem(legacyKey);
    return true;
  } catch {
    return false;
  }
}

// 版本化本地编队存档（支持异常、损坏、继承属性与版本不兼容安全回退）

import { DEFAULT_PLAYER_FORMATION, HERO_MAP } from "../core/heroes.js";
import { DEFAULT_SEED, isValidSeedInt, sanitizeSeed } from "../core/rng.js";
import { cloneFormation, validateFormation } from "../core/rules.js";

export const STORAGE_KEY = "sanguo_mvp_formation_save_v1";
export const SAVE_VERSION = 1;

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
    heroMap = HERO_MAP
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
    check = validateFormation(formation, heroMap, { requireMain: false });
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
    formation: cloneFormation(formation)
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

export function loadFormation(options = {}) {
  const { storage: customStorage, key = STORAGE_KEY, heroMap = HERO_MAP } = options;
  const fallback = (reason, saveStatus = SAVE_STATUS.UNSAVED) => ({
    formation: cloneFormation(DEFAULT_PLAYER_FORMATION),
    seed: DEFAULT_SEED,
    restored: false,
    fallbackReason: reason,
    saveStatus
  });

  const storage = resolveStorage(customStorage);
  if (!storage) {
    return fallback("storage_unavailable", SAVE_STATUS.UNAVAILABLE);
  }

  let raw = null;
  try {
    raw = storage.getItem(key);
  } catch {
    return fallback("storage_read_error", SAVE_STATUS.FAILED);
  }

  if (!raw) {
    return fallback("empty", SAVE_STATUS.UNSAVED);
  }

  let parsed = null;
  try {
    parsed = JSON.parse(raw);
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
      requireMain: false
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
      restored: true,
      fallbackReason: null,
      saveStatus: SAVE_STATUS.SAVED
    };
  } catch {
    return fallback("validation_exception", SAVE_STATUS.FAILED);
  }
}

export function clearSavedFormation(options = {}) {
  const { storage: customStorage, key = STORAGE_KEY } = options;
  const storage = resolveStorage(customStorage);
  if (!storage) return false;
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

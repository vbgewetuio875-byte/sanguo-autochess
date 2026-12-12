// 版本化本地编队存档（支持异常、损坏与版本不兼容安全回退）

import { DEFAULT_PLAYER_FORMATION, HERO_MAP } from "../core/heroes.js";
import { cloneFormation, validateFormation } from "../core/rules.js";

export const STORAGE_KEY = "sanguo_mvp_formation_save_v1";
export const SAVE_VERSION = 1;

function resolveStorage(customStorage) {
  if (customStorage !== undefined) return customStorage;
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

export function saveFormation(formation, options = {}) {
  const { storage: customStorage, key = STORAGE_KEY, seed = 20261212, heroMap = HERO_MAP } = options;
  const storage = resolveStorage(customStorage);
  if (!storage) {
    return { ok: false, error: "当前环境不支持 localStorage" };
  }

  const check = validateFormation(formation, heroMap, { requireMain: false });
  if (!check.ok) {
    return { ok: false, error: `编队非法，未保存：${check.errors.join("；")}` };
  }

  const payload = {
    version: SAVE_VERSION,
    seed,
    formation: cloneFormation(formation)
  };

  try {
    storage.setItem(key, JSON.stringify(payload));
    return { ok: true, error: null };
  } catch (err) {
    return { ok: false, error: err?.message || "写入本地存档失败" };
  }
}

export function loadFormation(options = {}) {
  const { storage: customStorage, key = STORAGE_KEY, heroMap = HERO_MAP } = options;
  const fallback = () => cloneFormation(DEFAULT_PLAYER_FORMATION);
  const storage = resolveStorage(customStorage);

  if (!storage) {
    return {
      formation: fallback(),
      seed: 20261212,
      restored: false,
      fallbackReason: "storage_unavailable"
    };
  }

  let raw = null;
  try {
    raw = storage.getItem(key);
  } catch {
    return {
      formation: fallback(),
      seed: 20261212,
      restored: false,
      fallbackReason: "storage_read_error"
    };
  }

  if (!raw) {
    return {
      formation: fallback(),
      seed: 20261212,
      restored: false,
      fallbackReason: "empty"
    };
  }

  let parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      formation: fallback(),
      seed: 20261212,
      restored: false,
      fallbackReason: "corrupted_json"
    };
  }

  if (!parsed || typeof parsed !== "object" || parsed.version !== SAVE_VERSION) {
    return {
      formation: fallback(),
      seed: 20261212,
      restored: false,
      fallbackReason: "version_mismatch"
    };
  }

  const check = validateFormation(parsed.formation, heroMap, { requireMain: false });
  if (!check.ok) {
    return {
      formation: fallback(),
      seed: 20261212,
      restored: false,
      fallbackReason: "invalid_formation"
    };
  }

  return {
    formation: cloneFormation(parsed.formation),
    seed: typeof parsed.seed === "number" && Number.isFinite(parsed.seed) ? parsed.seed : 20261212,
    restored: true,
    fallbackReason: null
  };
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

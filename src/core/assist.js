import { ASSIST_LEVELS, playerProgress } from "./player.js";
import { formationIds } from "./bonds.js";
import { HERO_MAP, getHeroById } from "./heroes.js";

export const ASSIST_SLOTS = ASSIST_LEVELS.length;

export function createEmptyAssist() {
  return Array.from({ length: ASSIST_SLOTS }, () => null);
}

export function cloneAssist(assist) {
  const next = createEmptyAssist();
  if (!Array.isArray(assist)) return next;
  for (let i = 0; i < ASSIST_SLOTS; i += 1) {
    next[i] = typeof assist[i] === "string" && assist[i] ? assist[i] : null;
  }
  return next;
}

export function assistIds(assist) {
  return (Array.isArray(assist) ? assist : []).filter(id => typeof id === "string" && id);
}

export function assistUnlocked(slot, data) {
  return Number.isInteger(slot) && slot >= 0 && slot < ASSIST_SLOTS &&
    playerProgress(data).level >= ASSIST_LEVELS[slot];
}

export function normalizeAssist(assist, options = {}) {
  const { formation = null, heroMap = HERO_MAP, data = null } = options;
  const next = createEmptyAssist();
  const used = formation ? formationIds(formation) : new Set();
  const seen = new Set();
  const source = Array.isArray(assist) ? assist : [];
  for (let i = 0; i < ASSIST_SLOTS; i += 1) {
    const id = source[i];
    if (typeof id !== "string" || !id) continue;
    if (data && !assistUnlocked(i, data)) continue;
    if (!getHeroById(id, heroMap)) continue;
    if (used.has(id) || seen.has(id)) continue;
    next[i] = id;
    seen.add(id);
  }
  return next;
}

export function canAssignAssist(assist, slot, heroId, options = {}) {
  const { formation = null, heroMap = HERO_MAP, data = { playerXP: 0 } } = options;
  if (!Number.isInteger(slot) || slot < 0 || slot >= ASSIST_SLOTS) {
    return { ok: false, reason: "助战槽位无效" };
  }
  if (!assistUnlocked(slot, data)) {
    return { ok: false, reason: "玩家达到 " + ASSIST_LEVELS[slot] + " 级解锁该助战位" };
  }
  const hero = getHeroById(heroId, heroMap);
  if (!hero) return { ok: false, reason: "武将不存在或尚未获得" };
  const current = cloneAssist(assist);
  if (current[slot] === heroId) {
    return { ok: false, reason: "该武将已在此助战位" };
  }
  if (formation && formationIds(formation).has(heroId)) {
    return { ok: false, reason: "同队不可重复：" + hero.name + "已在正式编队" };
  }
  const dup = current.findIndex((id, i) => id === heroId && i !== slot);
  if (dup >= 0) {
    return { ok: false, reason: "同队不可重复：" + hero.name + "已在助战第 " + (dup + 1) + " 位" };
  }
  return { ok: true, reason: "" };
}

export function assignAssist(assist, slot, heroId, options = {}) {
  const check = canAssignAssist(assist, slot, heroId, options);
  if (!check.ok) return { ok: false, reason: check.reason, assist: cloneAssist(assist) };
  const next = cloneAssist(assist);
  next[slot] = heroId;
  return { ok: true, reason: "", assist: next };
}

export function removeAssist(assist, slot) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= ASSIST_SLOTS) {
    return { ok: false, reason: "助战槽位无效", assist: cloneAssist(assist) };
  }
  const next = cloneAssist(assist);
  if (!next[slot]) return { ok: false, reason: "该助战位为空", assist: next };
  next[slot] = null;
  return { ok: true, reason: "", assist: next };
}

export function occupiedByAssist(assist, heroId) {
  const index = cloneAssist(assist).indexOf(heroId);
  return index >= 0 ? "助战第 " + (index + 1) + " 位" : null;
}

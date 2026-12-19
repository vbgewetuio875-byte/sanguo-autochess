export const MAIN_LEVELS = [1, 1, 1, 8, 13, 18];
export const DEPUTY_LEVELS = [5, 10, 15];
export const ASSIST_LEVELS = [20, 25, 30, 35, 40, 45, 50, 55];
export const MAX_LEVEL = 60;
export const XP_STEP = 100;
const MAX_XP = (MAX_LEVEL - 1) * XP_STEP;

export function normalizeXP(xp) {
  return Number.isSafeInteger(xp) ? Math.max(0, Math.min(MAX_XP, xp)) : 0;
}

export function playerProgress(data) {
  const xp = normalizeXP(data?.playerXP);
  const level = 1 + Math.floor(xp / XP_STEP);
  return {
    level,
    label: "Lv." + level + (level === MAX_LEVEL ? " · 已满级" : " · " + xp % XP_STEP + "/" + XP_STEP),
    reserves: MAIN_LEVELS.slice(3).filter(n => level >= n).length,
    deputies: DEPUTY_LEVELS.filter(n => level >= n).length,
    assists: ASSIST_LEVELS.filter(n => level >= n).length
  };
}

export function grantPlayerXP(grant) {
  const before = playerProgress(grant.next);
  if (before.level === MAX_LEVEL) return grant;
  const xp = normalizeXP(grant.next.playerXP);
  const next = { ...grant.next, playerXP: normalizeXP(xp + 50) };
  const { level } = playerProgress(next);
  const unlock = MAIN_LEVELS.includes(level) ? " · 解锁第" + (MAIN_LEVELS.indexOf(level) + 1) + "主将位"
    : DEPUTY_LEVELS.includes(level) ? " · 解锁第" + (DEPUTY_LEVELS.indexOf(level) + 1) + "副将位"
    : ASSIST_LEVELS.includes(level) ? " · 解锁第" + (ASSIST_LEVELS.indexOf(level) + 1) + "助战位" : "";
  const up = level > before.level ? " · 升至" + level + "级" + unlock : "";
  return { next, summary: "玩家经验 +" + (next.playerXP - xp) + up + " · " + grant.summary };
}

export function formationUnlocked(formation, data) {
  const limit = playerProgress(data);
  return formation.reserves.length <= limit.reserves &&
    [...formation.starters, ...formation.reserves].every(s => s.deputyIds.length <= limit.deputies);
}

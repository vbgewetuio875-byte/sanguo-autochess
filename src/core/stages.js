import { grantPlayerXP, normalizeXP } from "./player.js";
import { grantRewards, grantBronze } from "./equipment.js";

export const PROLOGUE = "prologue-1";
export const PURSUIT = "prologue-2";
export const SORCERY = "prologue-3";
export const ELITE = "prologue-4";
export const ROUTE = [PROLOGUE, PURSUIT, SORCERY, ELITE];

export function unlocked(data, key) {
  const i = ROUTE.indexOf(key);
  if (i < 0) return !key.startsWith("prologue-");
  return ROUTE.slice(0, i).every(id => data.stages[id]?.cleared || (id === PROLOGUE && data.prologueCleared));
}

export const DAILY_LIMIT = 99;

export function normalizeStages(data) {
  const stages = {};
  for (const [key, value] of Object.entries(data?.stages || {})) {
    if (!/^[a-z]+-\d+$/.test(key)) continue;
    stages[key] = {
      day: typeof value?.day === "string" ? value.day : "",
      attempts: Number.isInteger(value?.attempts) ? Math.max(0, Math.min(DAILY_LIMIT, value.attempts)) : 0,
      cleared: value?.cleared === true
    };
  }
  const legacy = data?.prologueCleared === true;
  if (legacy) stages[PROLOGUE] = { day: "", attempts: 0, ...stages[PROLOGUE], cleared: true };
  const yuanbao = Number.isSafeInteger(data?.yuanbao) && data.yuanbao >= 0
    ? data.yuanbao : legacy && data?.yuanbao === undefined ? 20 : 0;
  return { stages, yuanbao, playerXP: normalizeXP(data?.playerXP) };
}

export function remaining(data, key, day) {
  const stage = data.stages[key];
  return DAILY_LIMIT - (stage?.day === day ? stage.attempts : 0);
}

export function beginStage(data, key, day) {
  if (!unlocked(data, key)) return data;
  const left = remaining(data, key, day);
  if (left <= 0) return data;
  const record = { day, attempts: DAILY_LIMIT - left + 1, cleared: data.stages[key]?.cleared === true };
  return { ...data, stages: { ...data.stages, [key]: record } };
}

export function settleBattle(data, winner, key = null) {
  if (winner !== "player") return { next: data, summary: "未获胜，本场无奖励" };
  const rewards = grantRewards(data, true);
  const grant = key ? grantPlayerXP(rewards) : rewards;
  if (!key || data.stages[key]?.cleared) return grant;
  const stages = { ...data.stages, [key]: { ...data.stages[key], cleared: true } };
  const gift = key === SORCERY;
  return {
    next: { ...grant.next, stages, gear: gift ? grantBronze(data.gear) : data.gear, yuanbao: data.yuanbao + 20,
      guide: key === PROLOGUE && data.guide === "first" ? "victory"
        : key === PURSUIT && data.owned.includes("luzhi") ? "train"
        : gift && data.owned.includes("luzhi") ? "oath" : data.guide,
      prologueCleared: key === PROLOGUE || data.prologueCleared },
    summary: "首次通关 · 元宝 +20 · " + grant.summary
  };
}

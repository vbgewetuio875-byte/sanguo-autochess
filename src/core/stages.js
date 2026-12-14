import { grantPlayerXP, normalizeXP } from "./player.js";
import { grantRewards, grantBronze, ITEMS, TYPES } from "./equipment.js";

export const PROLOGUE = "prologue-1";
export const PURSUIT = "prologue-2";
export const SORCERY = "prologue-3";
export const ELITE = "prologue-4";
export const VANGUARD = "prologue-5";
export const BARRICADE = "prologue-6";
export const ROUTE = [PROLOGUE, PURSUIT, SORCERY, ELITE, VANGUARD, BARRICADE];

export function unlocked(data, key) {
  const i = ROUTE.indexOf(key);
  if (i < 0) return !key.startsWith("prologue-");
  return ROUTE.slice(0, i).every(id => data.stages[id]?.cleared || (id === PROLOGUE && data.prologueCleared));
}

export const DAILY_LIMIT = 99;
export const dailyLimit = key => key === ELITE ? 10 : DAILY_LIMIT;
export const DROP_RATES = { bronze: 10, silver: 1, shard: 10 };

function eliteLoot(grant, rng) {
  const next = { ...grant.next, gear: { ...grant.next.gear }, shards: { ...grant.next.shards } };
  const drops = [];
  const roll = rng.next() * 100;
  const tier = roll < DROP_RATES.bronze ? 0 : roll < DROP_RATES.bronze + DROP_RATES.silver ? 1 : -1;
  if (tier >= 0) {
    const pool = ITEMS.filter(item => item.tier === tier);
    const item = pool[Math.floor(rng.next() * pool.length)];
    const label = item.quality + "装·" + item.name;
    if (next.gear[item.id]) {
      const count = tier === 0 ? 5 : 10;
      next.materials = { ...next.materials, [item.type]: next.materials[item.type] + count };
      drops.push(label + "（重复转为" + TYPES[item.type].material + " ×" + count + "）");
    } else {
      next.gear[item.id] = { level: 1, owner: null };
      drops.push(label);
    }
  }
  if (rng.next() * 100 < DROP_RATES.shard) {
    next.shards.yellowchief += 1;
    drops.push("黄巾统领碎片 ×1");
  }
  return { next, summary: grant.summary + (drops.length ? " · 精英掉落 " + drops.join("、") : "") };
}

export function normalizeStages(data) {
  const stages = {};
  for (const [key, value] of Object.entries(data?.stages || {})) {
    if (!/^[a-z]+-\d+$/.test(key)) continue;
    stages[key] = {
      day: typeof value?.day === "string" ? value.day : "",
      attempts: Number.isInteger(value?.attempts) ? Math.max(0, Math.min(dailyLimit(key), value.attempts)) : 0,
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
  return Math.max(0, dailyLimit(key) - (stage?.day === day ? stage.attempts : 0));
}

export function beginStage(data, key, day) {
  if (!unlocked(data, key)) return data;
  const left = remaining(data, key, day);
  if (left <= 0) return data;
  const record = { day, attempts: dailyLimit(key) - left + 1, cleared: data.stages[key]?.cleared === true };
  return { ...data, stages: { ...data.stages, [key]: record } };
}

export function settleBattle(data, winner, key = null, rng = null) {
  if (winner !== "player") return { next: data, summary: "未获胜，本场无奖励" };
  const rewards = grantRewards(data, true);
  const basic = key ? grantPlayerXP(rewards) : rewards;
  const grant = key === ELITE && rng ? eliteLoot(basic, rng) : basic;
  if (!key || data.stages[key]?.cleared) return grant;
  const stages = { ...data.stages, [key]: { ...data.stages[key], cleared: true } };
  const gift = key === SORCERY;
  return {
    next: { ...grant.next, stages, gear: gift ? grantBronze(data.gear) : grant.next.gear, yuanbao: data.yuanbao + 20,
      guide: key === PROLOGUE && data.guide === "first" ? "victory"
        : key === PURSUIT && data.owned.includes("luzhi") ? "train"
        : gift && data.owned.includes("luzhi") ? "oath" : data.guide,
      prologueCleared: key === PROLOGUE || data.prologueCleared },
    summary: "首次通关 · 元宝 +20 · " + grant.summary
  };
}

import { loadStamina, spendStamina, finishStamina } from "./stamina.js";
import { recordDailyTask } from "./daily.js";
import { HEROES, HERO_MAP } from "./heroes.js";
import { grantPlayerXP, normalizeXP } from "./player.js";
import { grantRewards, grantBronze, ITEMS, addGear, bagFull } from "./equipment.js";

export const PROLOGUE = "prologue-1";
export const PURSUIT = "prologue-2";
export const SORCERY = "prologue-3";
export const ELITE = "prologue-4";
export const VANGUARD = "prologue-5";
export const BARRICADE = "prologue-6";
export const BOSS = "prologue-7";
export const ROUTE = [PROLOGUE, PURSUIT, SORCERY, ELITE, VANGUARD, BARRICADE, BOSS];

export const HARD_ELITE = "hard-4";
export const HARD_BOSS = "hard-7";
export const HARD_ROUTE = [HARD_ELITE, HARD_BOSS];

export const CH1_ROUTE = Array.from({ length: 9 }, (_, i) => "yellow-" + (i + 1));
export const CH1_ELITE_1 = CH1_ROUTE[3];
export const CH1_ELITE_2 = CH1_ROUTE[6];
export const CH1_BOSS = CH1_ROUTE[8];
export const CH1_HARD_ELITE_1 = "yellowhard-4";
export const CH1_HARD_ELITE_2 = "yellowhard-7";
export const CH1_HARD_BOSS = "yellowhard-9";
export const CH1_HARD_ROUTE = [CH1_HARD_ELITE_1, CH1_HARD_ELITE_2, CH1_HARD_BOSS];

export const isHard = key => HARD_ROUTE.includes(key) || CH1_HARD_ROUTE.includes(key);
export const isElite = key => key === ELITE || key === CH1_ELITE_1 || key === CH1_ELITE_2;
export const isBoss = key => key === BOSS || key === CH1_BOSS;
export const hasLoot = key => isElite(key) || isBoss(key) || isHard(key);
export const staminaCost = key => isHard(key) ? 10 : 5;
export const HARD_RATES = { bronze:30, silver:8, goldFragment:2, chief:60, zhang:10 };
export const CH1_HARD_RATES = { bronze:30, silver:8, goldFragment:2, eliteShard:30, bossShard:10 };

export function unlocked(data, key) {
  if (HARD_ROUTE.includes(key)) return data.stages[BOSS]?.cleared === true;
  if (CH1_HARD_ROUTE.includes(key)) return data.stages[CH1_BOSS]?.cleared === true;
  if (key.startsWith("hard-") || key.startsWith("yellowhard-")) return false;
  const ch1 = CH1_ROUTE.indexOf(key);
  if (ch1 >= 0) {
    if (data.stages[BOSS]?.cleared !== true) return false;
    return CH1_ROUTE.slice(0, ch1).every(id => data.stages[id]?.cleared === true);
  }
  if (key.startsWith("yellow-")) return false;
  const i = ROUTE.indexOf(key);
  if (i < 0) return !key.startsWith("prologue-");
  return ROUTE.slice(0, i).every(id => data.stages[id]?.cleared || (id === PROLOGUE && data.prologueCleared));
}

export const DAILY_LIMIT = 99;
export const dailyLimit = key => isHard(key) ? 3 : isBoss(key) ? 5 : isElite(key) ? 10 : DAILY_LIMIT;
export const DROP_RATES = { bronze: 10, silver: 1, shard: 10 };

export const BOSS_RATES = { bronze: 30, silver: 8, shard: 30 };
const threeStars = HEROES.filter(h => h.stars === 3);
const ch1BossShards = [HERO_MAP.zhangliang, HERO_MAP.zhangbao];

function stageLoot(grant, rng, key) {
  const boss = isBoss(key) || key === HARD_BOSS || key === CH1_HARD_BOSS;
  const hard = isHard(key);
  const ch1Hard = CH1_HARD_ROUTE.includes(key);
  const rates = ch1Hard ? CH1_HARD_RATES : hard ? HARD_RATES : boss ? BOSS_RATES : DROP_RATES;
  const next = { ...grant.next, shards: { ...grant.next.shards } };
  const drops = [];
  const roll = rng.next() * 100;
  const tier = roll < rates.bronze ? 0 : roll < rates.bronze + rates.silver ? 1 : -1;
  if (tier >= 0) {
    const pool = ITEMS.filter(item => item.tier === tier);
    const item = pool[Math.floor(rng.next() * pool.length)];
    const label = item.quality + "装·" + item.name;
    next.gear = addGear(next.gear, item.id);
    if (next.gear !== grant.next.gear) {
      next.discovered = [...new Set([...(next.discovered || []), item.id])];
      drops.push(label);
    }
  }
  if (hard && rng.next() * 100 < rates.goldFragment) {
    next.fragments = { ...next.fragments, gold:next.fragments.gold + 1 };
    drops.push("金装碎片 ×1");
  }
  const shardRate = ch1Hard ? (boss ? rates.bossShard : rates.eliteShard)
    : hard ? (boss ? rates.zhang : rates.chief) : rates.shard;
  if (rng.next() * 100 < shardRate) {
    const hero = key === HARD_BOSS ? HERO_MAP.zhangmancheng
      : key === CH1_HARD_BOSS ? HERO_MAP.zhangjiao
      : key === CH1_ELITE_1 || key === CH1_HARD_ELITE_1 ? HERO_MAP.zhangliang
      : key === CH1_ELITE_2 || key === CH1_HARD_ELITE_2 ? HERO_MAP.zhangbao
      : key === CH1_BOSS ? ch1BossShards[Math.floor(rng.next() * ch1BossShards.length)]
      : boss ? threeStars[Math.floor(rng.next() * threeStars.length)]
      : HERO_MAP.yellowchief;
    next.shards[hero.id] += 1;
    drops.push(hero.name + "碎片 ×1");
  }
  return { next, summary: grant.summary + (drops.length ? (boss ? " · 首领掉落 " : " · 精英掉落 ") + drops.join("、") : "") };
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
  return { stages, yuanbao, stamina:loadStamina(data?.stamina), playerXP: normalizeXP(data?.playerXP) };
}

export function remaining(data, key, day) {
  const stage = data.stages[key];
  return Math.max(0, dailyLimit(key) - (stage?.day === day ? stage.attempts : 0));
}

export function beginStage(data, key, day, now = 0) {
  if (data.stamina?.pending || bagFull(data) || !unlocked(data, key)) return data;
  const left = remaining(data, key, day);
  if (left <= 0) return data;
  const stamina = spendStamina(data.stamina,staminaCost(key),now);
  if (!stamina) return data;
  const record = { day, attempts: dailyLimit(key) - left + 1, cleared: data.stages[key]?.cleared === true };
  return recordDailyTask({ ...data, stamina, stages: { ...data.stages, [key]: record } }, "stage", day, 1);
}

export function settleBattle(data, winner, key = null, rng = null) {
  const cost = key && data.stamina?.pending;
  if (cost) data = { ...data, stamina:finishStamina(data.stamina,winner === "player") };
  if (winner !== "player") return { next: data,
    summary: "未获胜，本场无奖励" + (cost ? " · 已返还 " + cost + " 点体力" : "") };
  const rewards = grantRewards(data, true);
  const basic = key ? grantPlayerXP(rewards) : rewards;
  const grant = hasLoot(key) && rng ? stageLoot(basic, rng, key) : basic;
  if (!key || data.stages[key]?.cleared) return grant;
  const stages = { ...data.stages, [key]: { ...data.stages[key], cleared: true } };
  const gift = key === SORCERY;
  const yuanbao = isHard(key) ? 50 : isBoss(key) ? 100 : 20;
  return {
    next: { ...grant.next, stages, gear: gift ? grantBronze(data.gear) : grant.next.gear, yuanbao: data.yuanbao + yuanbao,
      guide: key === PROLOGUE && data.guide === "first" ? "victory"
        : key === PURSUIT && data.owned.includes("luzhi") ? "train"
        : gift && data.owned.includes("luzhi") ? "oath" : data.guide,
      prologueCleared: key === PROLOGUE || data.prologueCleared },
    summary: "首次通关 · 元宝 +" + yuanbao + " · " + grant.summary
  };
}

export function nextStage(data, key) {
  const route = isHard(key) ? [...HARD_ROUTE, ...CH1_HARD_ROUTE] : [...ROUTE, ...CH1_ROUTE];
  const i = route.indexOf(key);
  const next = route[i+1];
  return i >= 0 && next && data.stages[key]?.cleared && unlocked(data,next) ? next : null;
}

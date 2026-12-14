import { HEROES } from "./heroes.js";

export const FREE_INTERVAL = 24 * 60 * 60 * 1000;
export const SHARDS = 10;
export const POOLS = {
  silver: { price: 1000, rates: { 3: 85, 4: 15 } },
  yuanbao: { price: 100, ten: 900, rates: { 3: 85, 4: 13, 5: 2 } }
};

const count = n => Number.isSafeInteger(n) && n > 0 ? n : 0;

export function normalizeRoster(data) {
  const owned = Array.isArray(data?.owned) ? data.owned : HEROES.map(h => h.id);
  return {
    owned: HEROES.filter(h => owned.includes(h.id)).map(h => h.id),
    freeAt: count(data?.freeAt),
    pity4: Math.min(9, count(data?.pity4)),
    pity5: Math.min(79, count(data?.pity5)),
    shards: Object.fromEntries(HEROES.map(h => [h.id, count(data?.shards?.[h.id])]))
  };
}

function rarity(state, currency, rng) {
  if (currency === "yuanbao") {
    if (state.pity5 === 79) return 5;
    // 若下一抽两档同时到期，提前兑现四星，保留下一抽的五星。
    if (state.pity4 === 9 || (state.pity4 === 8 && state.pity5 === 78)) return 4;
  }
  let roll = rng.next() * 100;
  for (const [stars, rate] of Object.entries(POOLS[currency].rates)) {
    roll -= rate;
    if (roll < 0) return Number(stars);
  }
}

export function recruit(data, method, amount, now, rng) {
  const free = method === "free";
  const currency = free ? "yuanbao" : method;
  if (!Object.hasOwn(POOLS, currency)) return null;
  const pool = POOLS[currency];
  const cost = amount === 1 ? pool.price : amount === 10 ? pool.ten : null;
  if (!cost) return null;
  if (free ? amount !== 1 || !Number.isSafeInteger(now) || now < data.freeAt : data[currency] < cost) return null;

  const state = { ...data, owned: [...data.owned], shards: { ...data.shards } };
  if (free) state.freeAt = now + FREE_INTERVAL;
  else state[currency] -= cost;

  const draws = [];
  for (let i = 0; i < amount; i++) {
    const stars = rarity(state, currency, rng);
    const candidates = HEROES.filter(h => h.stars === stars);
    const { id } = candidates[Math.floor(rng.next() * candidates.length)];
    const duplicate = state.owned.includes(id);
    if (duplicate) state.shards[id] += SHARDS;
    else state.owned.push(id);
    if (currency === "yuanbao") {
      state.pity4 = stars === 4 ? 0 : state.pity4 + 1;
      state.pity5 = stars === 5 ? 0 : state.pity5 + 1;
    }
    draws.push({ id, duplicate });
  }
  return { state, draws };
}

export function guideDraw(data) {
  if (data.guide !== "draw" || !data.prologueCleared || data.owned.includes("luzhi")) return null;
  return { state: { ...data, owned: [...data.owned, "luzhi"], guide: "arrival" },
    draws: [{ id: "luzhi", duplicate: false }] };
}

import { HEROES, HERO_MAP } from "./heroes.js";

export const FREE_INTERVAL = 24 * 60 * 60 * 1000;
export const PRICES = { silver: { 3: 1500, 4: 4500 }, yuanbao: { 3: 10, 4: 20, 5: 100 } };

// 测试档保留现有阵容。后续新加入武将不会自动写入已有名单。
export function normalizeRoster(data) {
  const owned = Array.isArray(data?.owned) ? data.owned : HEROES.map(h => h.id);
  return {
    owned: HEROES.filter(h => owned.includes(h.id) || h.id === "zhugeliang").map(h => h.id),
    freeAt: Number.isSafeInteger(data?.freeAt) && data.freeAt > 0 ? data.freeAt : 0
  };
}

export function recruit(data, id, method, now) {
  if (!Object.hasOwn(HERO_MAP, id) || data.owned.includes(id)) return data;
  const owned = [...data.owned, id];
  if (method === "free") {
    if (!Number.isSafeInteger(now) || now < data.freeAt) return data;
    return { ...data, owned, freeAt: now + FREE_INTERVAL };
  }
  if (!Object.hasOwn(PRICES, method)) return data;
  const price = PRICES[method][HERO_MAP[id].stars];
  if (!price || data[method] < price) return data;
  return { ...data, owned, [method]: data[method] - price };
}

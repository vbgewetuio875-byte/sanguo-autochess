import { HERO_MAP } from "./heroes.js";

export const MAX_GEAR = 30;
export const TYPES = {
  weapon: { name: "武器", stat: "might", material: "锋芒石", names: ["青锋", "霜华", "赤霄", "天问"] },
  armor: { name: "防具", stat: "command", material: "玄铁", names: ["行军袍", "银鳞甲", "金麟铠", "玄武战衣"] },
  mount: { name: "坐骑", stat: "troops", material: "精饲料", names: ["青骢", "踏雪", "照夜白", "追风赤兔"] },
  pouch: { name: "锦囊", stat: "intellect", material: "灵绢", names: ["行策囊", "听风囊", "观星囊", "八阵锦囊"] }
};
export const ITEMS = Object.entries(TYPES).flatMap(([key, type]) =>
  type.names.map((name, tier) => ({
    id: key + tier, type: key, name,
    quality: "铜银金彩"[tier], tier, stat: type.stat,
    base: [3, 6, 10, 15][tier], step: [1, 1.2, 1.5, 2][tier]
  }))
);
export const GEAR = Object.fromEntries(ITEMS.map(item => [item.id, item]));

export const BRONZE = ITEMS.filter(item => item.tier === 0);

export function grantBronze(gear) {
  const next = { ...gear };
  for (const { id } of BRONZE) next[id] ??= { level: 1, owner: null };
  return next;
}

export function normalizeEquipment(data) {
  const gear = {}, materials = {}, occupied = new Set();
  for (const type of Object.keys(TYPES)) {
    const n = data?.materials?.[type];
    materials[type] = Number.isSafeInteger(n) && n >= 0 ? n : 12;
  }
  for (const { id, type } of ITEMS) {
    const old = data?.gear?.[id];
    if (data?.gear && !old) continue;
    const level = Number.isInteger(old?.level) ? Math.min(MAX_GEAR, Math.max(1, old.level)) : 1;
    const owner = old?.owner;
    const valid = typeof owner === "string" && Object.hasOwn(HERO_MAP, owner) && !occupied.has(owner + type);
    if (valid) occupied.add(owner + type);
    gear[id] = { level, owner: valid ? owner : null };
  }
  return { gear, materials };
}

export function bonus(item, level) {
  const scale = item.stat === "troops" ? 10 : 1;
  return Math.round((item.base + item.step * (level - 1)) * scale);
}

export function equipped(data, heroId, type) {
  return ITEMS.find(item => item.type === type && data.gear[item.id]?.owner === heroId);
}

export function equip(data, heroId, id) {
  if (!data.owned.includes(heroId) || !Object.hasOwn(GEAR, id) || !data.gear[id]) return data;
  const gear = { ...data.gear };
  const previous = equipped(data, heroId, GEAR[id].type);
  if (previous) gear[previous.id] = { ...gear[previous.id], owner: null };
  gear[id] = { ...gear[id], owner: previous?.id === id ? null : heroId };
  return { ...data, gear };
}

export function gearQuote(data, id) {
  const { type, tier } = GEAR[id];
  const { level } = data.gear[id];
  const cost = Math.ceil(level / 5) + tier;
  const silver = (tier + 2) * 10 * level;
  const max = level >= MAX_GEAR;
  return { cost, silver, max, available: !max && data.silver >= silver && data.materials[type] >= cost };
}

export function enhance(data, id) {
  if (!Object.hasOwn(GEAR, id) || !data.gear[id]) return data;
  const { cost, silver, available } = gearQuote(data, id);
  if (!available) return data;
  const { type } = GEAR[id];
  const item = data.gear[id];
  return { ...data, silver: data.silver - silver,
    materials: { ...data.materials, [type]: data.materials[type] - cost },
    gear: { ...data.gear, [id]: { ...item, level: item.level + 1 } } };
}

export function grantRewards(data, win) {
  if (!win) return { next: data, summary: "未获胜，本场无奖励" };
  const scrolls = 12, books = 4;
  const silver = 1500, amount = 5;
  const materials = { ...data.materials };
  for (const type of Object.keys(TYPES)) materials[type] += amount;
  return {
    next: { ...data, scrolls: data.scrolls + scrolls, books: data.books + books,
      silver: data.silver + silver, materials },
    summary: `银两 +${silver} · 经验卷 +${scrolls} · 兵书 +${books} · 四类材料各 +${amount}`
  };
}

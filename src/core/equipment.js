import { HERO_MAP } from "./heroes.js";

export const MAX_GEAR = 30;
export const TYPES = {
  weapon: { name: "武器", stat: "might", material: "锋芒石", names: ["青锋", "霜华", "赤霄"],
    rainbow: { legacy: "青龙偃月刀", snake: "丈八蛇矛", twin: "雌雄双股剑", fan: "朱雀羽扇", sky: "方天画戟", heaven: "倚天剑" } },
  armor: { name: "防具", stat: "command", material: "玄铁", names: ["行军袍", "银鳞甲", "金麟铠"],
    rainbow: { legacy: "青龙铠", tiger: "白虎胄", king: "仁王盾", tortoise: "玄武盾", trigrams: "八卦阵" } },
  mount: { name: "坐骑", stat: "troops", material: "精饲料", names: ["青骢", "踏雪", "照夜白"],
    rainbow: { dilu: "的卢", jueying: "绝影", legacy: "赤兔", feidian: "爪黄飞电", lion: "照夜玉狮" } },
  pouch: { name: "锦囊", stat: "intellect", material: "灵绢", names: ["行策囊", "听风囊", "观星囊"],
    rainbow: { legacy: "闪电", duel: "决斗", peach: "桃园结义", steal: "顺手牵羊", chencang: "暗度陈仓" } }
};
// 彩装以固定后缀区分款式，legacy 沿用旧档的类型 + 3，连字符只用于同款实例。
export const ITEMS = Object.entries(TYPES).flatMap(([key, type]) => {
  const make = (name, tier, suffix = "") => ({
    id: key + tier + suffix, type: key, name,
    quality: "铜银金彩"[tier], tier, stat: type.stat,
    base: [3, 6, 10, 15][tier], step: [1, 1.2, 1.5, 2][tier]
  });
  return [
    ...type.names.map((name, tier) => make(name, tier)),
    ...Object.entries(type.rainbow).map(([code, name]) =>
      make(name, 3, code === "legacy" ? "" : "_" + code))
  ];
});
const legacyItems = ITEMS.filter(item => !item.id.includes("_"));
export const GEAR = Object.fromEntries(ITEMS.map(item => [item.id, item]));

export const BRONZE = ITEMS.filter(item => item.tier === 0);

export const CAPACITY = 50;
export const bagFull = data => Object.keys(data.gear).length >= CAPACITY;

// 首件沿用旧存档键；同款其他实例只追加序号，不因删除或排序而重编号。
export function gearItem(id) {
  if (typeof id !== "string") return null;
  const match = /^([a-z]+[0-3](?:_[a-z]+)?)(?:-([2-9]|[1-4]\d|50))?$/.exec(id);
  const base = match && GEAR[match[1]];
  return base ? { ...base, id, template: base.id, serial: Number(match[2] || 1) } : null;
}

export const inventory = data => Object.keys(data.gear).map(gearItem).filter(Boolean);

export function addGear(gear, template) {
  if (!Object.hasOwn(GEAR, template) || Object.keys(gear).length >= CAPACITY) return gear;
  let id = template;
  for (let n = 2; gear[id]; n++) id = template + "-" + n;
  return { ...gear, [id]: { level: 1, owner: null } };
}

export function grantBronze(gear) {
  let next = gear;
  for (const { id } of BRONZE) if (!next[id]) next = addGear(next, id);
  return next;
}

export const RECIPES = {
  gold: { name:"金装", cost:15, tier:2 },
  rainbow: { name:"彩装", cost:20, tier:3 }
};

export function synthesize(data, kind, rng) {
  if (!Object.hasOwn(RECIPES,kind) || bagFull(data)) return null;
  const {cost,tier} = RECIPES[kind];
  if (!(data.fragments[kind] >= cost)) return null;
  const pool = ITEMS.filter(item => item.tier === tier);
  const item = pool[Math.floor(rng.next() * pool.length)];
  const next = { ...data, gear:addGear(data.gear,item.id),
    fragments:{ ...data.fragments, [kind]:data.fragments[kind]-cost },
    discovered:[...new Set([...data.discovered,item.id])] };
  return { next, item };
}

export function normalizeEquipment(data) {
  const fragments = {};
  for (const key of Object.keys(RECIPES)) {
    const n = data?.fragments?.[key];
    fragments[key] = Number.isSafeInteger(n) && n >= 0 ? n : 0;
  }
  const gear = {}, materials = {}, occupied = new Set();
  for (const type of Object.keys(TYPES)) {
    const n = data?.materials?.[type];
    materials[type] = Number.isSafeInteger(n) && n >= 0 ? n : 12;
  }
  const discovered = new Set(Array.isArray(data?.discovered) ? data.discovered.filter(id => Object.hasOwn(GEAR,id)) : []);
  for (const { id, type, template } of data?.gear ? inventory(data).slice(0, CAPACITY) : legacyItems) {
    discovered.add(template || id);
    const old = data?.gear?.[id];
    if (data?.gear && !old) continue;
    const level = Number.isInteger(old?.level) ? Math.min(MAX_GEAR, Math.max(1, old.level)) : 1;
    const owner = old?.owner;
    const valid = typeof owner === "string" && Object.hasOwn(HERO_MAP, owner) && !occupied.has(owner + type);
    if (valid) occupied.add(owner + type);
    gear[id] = { level, owner: valid ? owner : null };
  }
  return { gear, materials, fragments, discovered: [...discovered] };
}

export function bonus(item, level) {
  const scale = item.stat === "troops" ? 10 : 1;
  return Math.round((item.base + item.step * (level - 1)) * scale);
}

export function equipped(data, heroId, type) {
  return inventory(data).find(item => item.type === type && data.gear[item.id]?.owner === heroId);
}

export function equip(data, heroId, id) {
  if (!data.owned.includes(heroId) || !gearItem(id) || !data.gear[id]) return data;
  const gear = { ...data.gear };
  const previous = equipped(data, heroId, gearItem(id).type);
  if (previous) gear[previous.id] = { ...gear[previous.id], owner: null };
  gear[id] = { ...gear[id], owner: previous?.id === id ? null : heroId };
  return { ...data, gear };
}

function enhancementCost(tier, level) {
  return { cost: Math.ceil(level / 5) + tier, silver: (tier + 2) * 10 * level };
}

export function salvageQuote(data, id) {
  const item = gearItem(id);
  const record = data.gear[id];
  if (!item || !record || record.owner) return null;
  let silver = 0, material = 0;
  for (let level = 1; level < record.level; level++) {
    const spent = enhancementCost(item.tier, level);
    silver += spent.silver;
    material += spent.cost;
  }
  return {
    silver: [50, 120, 260, 500][item.tier] + Math.floor(silver * 0.6),
    material: [2, 4, 8, 16][item.tier] + Math.floor(material * 0.6),
    type: item.type
  };
}

export function salvage(data, id) {
  const reward = salvageQuote(data, id);
  if (!reward) return data;
  const gear = { ...data.gear };
  delete gear[id];
  const discovered = [...new Set([...(data.discovered || []), gearItem(id).template])];
  return { ...data, gear, discovered, silver: data.silver + reward.silver,
    materials: { ...data.materials, [reward.type]: data.materials[reward.type] + reward.material } };
}

export function gearQuote(data, id) {
  const { type, tier } = gearItem(id);
  const { level } = data.gear[id];
  const { cost, silver } = enhancementCost(tier, level);
  const max = level >= MAX_GEAR;
  return { cost, silver, max, available: !max && data.silver >= silver && data.materials[type] >= cost };
}

export function enhance(data, id) {
  if (!gearItem(id) || !data.gear[id]) return data;
  const { cost, silver, available } = gearQuote(data, id);
  if (!available) return data;
  const { type } = gearItem(id);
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

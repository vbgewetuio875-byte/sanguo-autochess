import { HERO_MAP } from "./heroes.js";

export const MAX_GEAR = 30;
export const TYPES = {
  weapon: { name: "武器", stat: "might", material: "锋芒石", names: ["青锋", "霜华", "赤霄"],
    gold: { qinggang: "青釭剑", shuangji: "双铁戟", qixing: "七星宝刀", guding: "古锭刀" },
    rainbow: { legacy: "青龙偃月刀", snake: "丈八蛇矛", twin: "雌雄双股剑", fan: "朱雀羽扇", sky: "方天画戟", heaven: "倚天剑",
      liannu: "诸葛连弩", hanbing: "寒冰剑", guanshi: "贯石斧", yuxi: "传国玉玺" } },
  armor: { name: "防具", stat: "command", material: "玄铁", names: ["行军袍", "银鳞甲", "金麟铠"],
    gold: { taiping: "太平要术", mingguang: "明光铠", yulin: "鱼鳞甲" },
    rainbow: { legacy: "青龙铠", tiger: "白虎胄", king: "仁王盾", tortoise: "玄武盾", trigrams: "八卦阵",
      tengjia: "藤甲", taipingshu: "太平天书", baiyin: "白银狮子", zhuque: "朱雀冠" } },
  mount: { name: "坐骑", stat: "troops", material: "精饲料", names: ["青骢", "踏雪", "照夜白"],
    gold: { wuzhui: "乌骓", huangbiao: "黄骠马", baixue: "白雪" },
    rainbow: { dilu: "的卢", jueying: "绝影", legacy: "赤兔", feidian: "爪黄飞电", lion: "照夜玉狮",
      baihu: "白鹄", wuyun: "乌云踏雪", kuaihang: "快航", zixing: "紫骍", jingfan: "惊帆" } },
  pouch: { name: "锦囊", stat: "intellect", material: "灵绢", names: ["行策囊", "听风囊", "观星囊"],
    gold: { dunjia: "遁甲天书", liutao: "六韬", sanlue: "三略" },
    rainbow: { legacy: "闪电", duel: "决斗", peach: "桃园结义", steal: "顺手牵羊", chencang: "暗度陈仓",
      tiesuo: "铁索连环", wugu: "五谷丰登", guohe: "过河拆桥", lebu: "乐不思蜀", bingliang: "兵粮寸断", huoshao: "火烧连营",
      shuiyan: "水淹七军", qingnang: "青囊经" } }
};

export const EFFECTS = {
  weapon2: "金色武力加成，无额外战斗特效。",
  armor2: "金色统率加成，无额外战斗特效。",
  mount2: "金色兵力加成，无额外战斗特效。",
  pouch2: "金色智力加成，无额外战斗特效。",
  weapon2_qinggang: "攻击命中后有 30% 概率追击，造成武力×45% 伤害。",
  weapon2_shuangji: "攻击命中后追加一次武力×40% 的副击。",
  weapon2_qixing: "攻击命中后使目标下次输出降低自身武力×25%。",
  weapon2_guding: "普通攻击与攻击技伤害提高 12%。",
  armor2_taiping: "入场获得统率×50% 的受击减免。",
  armor2_mingguang: "受到普通攻击时伤害降低 15%。",
  armor2_yulin: "受到伤害并存活后回复统率×18% 兵力。",
  mount2_wuzhui: "开战统率提高 10 点。",
  mount2_huangbiao: "普通攻击有 18% 概率暴击，伤害提高 30%。",
  mount2_baixue: "受到普通攻击时有 15% 概率闪避。",
  pouch2_dunjia: "每回合开始回复智力×15% 兵力。",
  pouch2_liutao: "攻击前有 25% 概率使目标下次输出降低智力×20%。",
  pouch2_sanlue: "入场智力提高 8%。",
  weapon3_liannu: "攻击后有 40% 概率连弩追击，造成 70% 伤害。",
  weapon3_hanbing: "攻击命中后有 35% 概率冻结目标，使其跳过下次行动并降低下次输出。",
  armor3_tengjia: "受到普攻与武力伤害降低 35%，受到火攻伤害提高 40%。",
  armor3_taipingshu: "入场获得智力×80% 护盾，每回合开始回复智力×20% 兵力。",
  armor3_baiyin: "单次受到的伤害不超过兵力上限的 18%，随后回复该次伤害的 25%。",
  mount3_baihu: "开战统率提高 18 点，第一回合优先行动。",
  mount3_wuyun: "攻击有 25% 概率暴击，暴击伤害提高 40%。",
  mount3_kuaihang: "受到攻击时有 22% 概率闪避。",
  mount3_zixing: "攻击时无视目标 30% 统率，并提高 12% 伤害。",
  mount3_jingfan: "入场获得兵力上限 15% 的护盾，首次受击再减免 20%。",
  pouch3_tiesuo: "造成伤害后，将 30% 伤害传导给另一名敌人。",
  pouch3_wugu: "每回合开始为己方全体回复智力×18% 兵力。",
  pouch3_guohe: "攻击前驱散目标护盾与受击减免，并使其下次输出降低智力×30%。",
  pouch3_lebu: "攻击前有 35% 概率使目标跳过下次行动。",
  pouch3_bingliang: "敌方受到的治疗降低 50%，每回合开始降低敌方下次输出智力×18%。",
  pouch3_huoshao: "每回合开始对敌方全体造成智力×35% 火攻并施加灼烧；对藤甲额外造成 40% 伤害。",
  weapon3_guanshi: "攻击无视目标闪避，并无视目标 25% 统率，伤害提高 15%。",
  weapon3_yuxi: "入场时己方全体武力、智力、统率提高 8%。",
  armor3_zhuque: "受到火计、符火与灼烧等火攻伤害降低 40%；受到火攻并存活后对攻击者施加灼烧。",
  pouch3_shuiyan: "每回合开始对敌方全体造成智力×32% 伤害，并降低其下次输出与 8 点统率。",
  pouch3_qingnang: "每回合开始回复智力×28% 兵力并净化跳过、灼烧、混乱与输出降低；兵力低于 30% 时额外回复智力×40%。",
  weapon3: "攻击命中后，若目标兵力低于上限 40%，追加武力×55% 斩杀伤害。",
  weapon3_snake: "普通攻击与攻击技命中后，对另一名敌人造成武力×38% 溅射伤害。",
  weapon3_twin: "造成伤害后回复该次伤害 20% 的兵力。",
  weapon3_fan: "智力结算与火攻伤害提高 22%；火计命中后施加智力×15% 灼烧。",
  weapon3_sky: "目标兵力高于上限 60% 时，本次伤害提高 20%。",
  weapon3_heaven: "攻击命中后使目标统率降低 12 点，最低保留 1 点。",
  armor3: "受到的伤害降低 12%；每场战斗首次受到致命伤害时保留 1 点兵力。",
  armor3_tiger: "受到普攻、攻击技或控场伤害并存活后，对攻击者造成统率×35% 反击。",
  armor3_king: "入场为己方全体获得自身统率×28% 的护盾。",
  armor3_tortoise: "免疫跳过行动与混乱；成功抵挡控制时回复统率×18% 兵力。",
  armor3_trigrams: "受到智力伤害与装备伤害降低 25%；每回合开始获得统率×20% 的受击减免。",
  mount3_dilu: "兵力首次低于 30% 时回复兵力上限 18%，每场一次。",
  mount3_jueying: "受到攻击时有 18% 概率闪避，闪避成功后对攻击者造成武力×40% 反击。",
  mount3: "开战武力提高 12 点，第一回合造成的伤害提高 15%。",
  mount3_feidian: "入场获得兵力上限 12% 的护盾；受击存活后为兵力最低的队友回复统率×15%。",
  mount3_lion: "击杀目标后立即对另一名敌人发动武力×60% 追击。",
  pouch3: "每回合开始有 40% 概率对随机敌人造成智力×70% 雷击。",
  pouch3_duel: "攻击前与目标决斗：自身造成武力×50% 伤害，目标若存活则以武力×35% 反击。",
  pouch3_peach: "入场使己方全体兵力上限提高 8%，并回复所提高的兵力。",
  pouch3_steal: "攻击前夺取目标护盾与下次增伤；若无可夺取，则使目标下次输出降低智力×22%。",
  pouch3_chencang: "攻击前有 30% 概率改为攻击敌方兵力最低的单位，且该次伤害提高 18%。"
};

// 彩装以固定后缀区分款式，legacy 沿用旧档的类型 + 3，连字符只用于同款实例。
export const ITEMS = Object.entries(TYPES).flatMap(([key, type]) => {
  const make = (name, tier, suffix = "") => {
    const id = key + tier + suffix;
    return {
      id, type: key, name,
      quality: "铜银金彩"[tier], tier, stat: type.stat,
      base: [3, 6, 10, 15][tier], step: [1, 1.2, 1.5, 2][tier],
      effect: EFFECTS[id] || ""
    };
  };
  return [
    ...type.names.map((name, tier) => make(name, tier)),
    ...Object.entries(type.gold).map(([code, name]) => make(name, 2, "_" + code)),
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

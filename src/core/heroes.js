// MVP-1.2 示例武将四维属性与技能数据（明确标注：数值与技能参数均为测试占位，待用户确认调整）

export const SKILL_TYPES = Object.freeze({
  ATTACK: "attack",
  CONTROL: "control",
  COUNTER: "counter",
  PASSIVE: "passive"
});

export const SKILL_TYPE_ORDER = Object.freeze([
  SKILL_TYPES.ATTACK,
  SKILL_TYPES.CONTROL,
  SKILL_TYPES.COUNTER,
  SKILL_TYPES.PASSIVE
]);

export const SKILL_TYPE_META = Object.freeze({
  [SKILL_TYPES.ATTACK]: {
    id: SKILL_TYPES.ATTACK,
    name: "攻击技",
    short: "攻",
    summary: "普攻时概率触发，替代普攻造成技能伤害"
  },
  [SKILL_TYPES.CONTROL]: {
    id: SKILL_TYPES.CONTROL,
    name: "控场技",
    short: "控",
    summary: "普攻前或普攻后概率触发控制效果"
  },
  [SKILL_TYPES.COUNTER]: {
    id: SKILL_TYPES.COUNTER,
    name: "卖血技",
    short: "卖",
    summary: "受到普攻实际伤害且存活时概率触发"
  },
  [SKILL_TYPES.PASSIVE]: {
    id: SKILL_TYPES.PASSIVE,
    name: "被动技",
    short: "被",
    summary: "开战初始化全局生效，不重复叠加"
  }
});

// 四维属性：武力(might)、智力(intellect)、统率/防御(command)、兵力/血量(troops)
export const HEROES = Object.freeze([
  // 攻击技（3 名）
  Object.freeze({
    id: "guanyu",
    name: "关羽",
    faction: "蜀",
    emblem: "关",
    roleTag: "攻守兼备",
    color: "#15803d",
    stats: Object.freeze({ might: 98, intellect: 76, command: 92, troops: 1050 }),
    skill: Object.freeze({
      id: "qinglong_zhan",
      name: "青龙斩",
      type: SKILL_TYPES.ATTACK,
      timing: "replace_attack",
      chance: 0.35,
      multiplier: 1.8,
      description: "普攻时 35% 概率替代普攻，按武/智较高项造成 180% 伤害（再经统率减伤，占位）"
    })
  }),
  Object.freeze({
    id: "zhangfei",
    name: "张飞",
    faction: "蜀",
    emblem: "张",
    roleTag: "暴力强攻",
    color: "#166534",
    stats: Object.freeze({ might: 100, intellect: 38, command: 72, troops: 1150 }),
    skill: Object.freeze({
      id: "nu_ji",
      name: "怒击",
      type: SKILL_TYPES.ATTACK,
      timing: "replace_attack",
      chance: 0.4,
      multiplier: 1.6,
      description: "普攻时 40% 概率替代普攻，按武/智较高项造成 160% 伤害（再经统率减伤，占位）"
    })
  }),
  Object.freeze({
    id: "zhaoyun",
    name: "赵云",
    faction: "蜀",
    emblem: "赵",
    roleTag: "均衡突击",
    color: "#0f766e",
    stats: Object.freeze({ might: 96, intellect: 78, command: 90, troops: 1000 }),
    skill: Object.freeze({
      id: "long_dan",
      name: "龙胆",
      type: SKILL_TYPES.ATTACK,
      timing: "replace_attack",
      chance: 0.3,
      multiplier: 2.0,
      description: "普攻时 30% 概率替代普攻，按武/智较高项造成 200% 伤害（再经统率减伤，占位）"
    })
  }),

  // 控场技（3 名）
  Object.freeze({
    id: "zhugeliang",
    name: "诸葛亮",
    faction: "蜀",
    emblem: "亮",
    roleTag: "智谋统帅",
    color: "#047857",
    stats: Object.freeze({ might: 38, intellect: 100, command: 96, troops: 850 }),
    skill: Object.freeze({
      id: "ba_zhen",
      name: "八阵",
      type: SKILL_TYPES.CONTROL,
      timing: "before",
      chance: 0.25,
      status: "stun",
      description: "普攻前 25% 概率使目标眩晕（跳过下一次行动，占位）"
    })
  }),
  Object.freeze({
    id: "guojia",
    name: "郭嘉",
    faction: "魏",
    emblem: "嘉",
    roleTag: "高智控场",
    color: "#1d4ed8",
    stats: Object.freeze({ might: 32, intellect: 98, command: 70, troops: 800 }),
    skill: Object.freeze({
      id: "qi_mou",
      name: "奇谋",
      type: SKILL_TYPES.CONTROL,
      timing: "after",
      chance: 0.3,
      status: "stun",
      description: "普攻后 30% 概率使目标眩晕（跳过下一次行动，占位）"
    })
  }),
  Object.freeze({
    id: "zhouyu",
    name: "周瑜",
    faction: "吴",
    emblem: "瑜",
    roleTag: "先手谋攻",
    color: "#b91c1c",
    stats: Object.freeze({ might: 72, intellect: 96, command: 98, troops: 950 }),
    skill: Object.freeze({
      id: "huo_ji",
      name: "火计",
      type: SKILL_TYPES.CONTROL,
      timing: "before",
      chance: 0.2,
      status: "stun",
      description: "普攻前 20% 概率使目标眩晕（跳过下一次行动，占位）"
    })
  }),

  // 卖血技（3 名）
  Object.freeze({
    id: "xiahoudun",
    name: "夏侯惇",
    faction: "魏",
    emblem: "惇",
    roleTag: "防守反击",
    color: "#1e40af",
    stats: Object.freeze({ might: 90, intellect: 65, command: 86, troops: 1200 }),
    skill: Object.freeze({
      id: "gang_lie",
      name: "刚烈",
      type: SKILL_TYPES.COUNTER,
      timing: "on_normal_damaged",
      chance: 0.4,
      effect: "damage",
      multiplier: 0.8,
      description: "受普攻伤害且存活时 40% 概率按自身武/智较高项反击 80% 伤害（再经统率减伤，占位）"
    })
  }),
  Object.freeze({
    id: "dianwei",
    name: "典韦",
    faction: "魏",
    emblem: "韦",
    roleTag: "高兵反击",
    color: "#312e81",
    stats: Object.freeze({ might: 99, intellect: 35, command: 65, troops: 1300 }),
    skill: Object.freeze({
      id: "e_lai",
      name: "恶来",
      type: SKILL_TYPES.COUNTER,
      timing: "on_normal_damaged",
      chance: 0.3,
      effect: "damage",
      multiplier: 1.2,
      description: "受普攻伤害且存活时 30% 概率按自身武/智较高项反击 120% 伤害（再经统率减伤，占位）"
    })
  }),
  Object.freeze({
    id: "huanggai",
    name: "黄盖",
    faction: "吴",
    emblem: "盖",
    roleTag: "持续恢复",
    color: "#991b1b",
    stats: Object.freeze({ might: 85, intellect: 68, command: 82, troops: 1250 }),
    skill: Object.freeze({
      id: "ku_rou",
      name: "苦肉",
      type: SKILL_TYPES.COUNTER,
      timing: "on_normal_damaged",
      chance: 0.35,
      effect: "heal",
      healAmount: 100,
      description: "受普攻伤害且存活时 35% 概率回复 100 兵力（不超过兵力上限，占位）"
    })
  }),

  // 被动技（3 名）
  Object.freeze({
    id: "caocao",
    name: "曹操",
    faction: "魏",
    emblem: "曹",
    roleTag: "全能统帅",
    color: "#2563eb",
    stats: Object.freeze({ might: 75, intellect: 94, command: 99, troops: 1000 }),
    skill: Object.freeze({
      id: "wei_wu",
      name: "魏武",
      type: SKILL_TYPES.PASSIVE,
      timing: "battle_start",
      stat: "might_intellect",
      bonusRatio: 0.15,
      description: "全局生效：自身武力与智力分别 +15%（结算仍只取较高项，占位）"
    })
  }),
  Object.freeze({
    id: "liubei",
    name: "刘备",
    faction: "蜀",
    emblem: "刘",
    roleTag: "兵力续航",
    color: "#15803d",
    stats: Object.freeze({ might: 76, intellect: 82, command: 88, troops: 1150 }),
    skill: Object.freeze({
      id: "ren_de",
      name: "仁德",
      type: SKILL_TYPES.PASSIVE,
      timing: "battle_start",
      stat: "troops",
      bonusRatio: 0.2,
      description: "全局生效：自身兵力上限 +20%（开战满兵，占位）"
    })
  }),
  Object.freeze({
    id: "sunquan",
    name: "孙权",
    faction: "吴",
    emblem: "孙",
    roleTag: "防御先手",
    color: "#dc2626",
    stats: Object.freeze({ might: 68, intellect: 86, command: 95, troops: 1050 }),
    skill: Object.freeze({
      id: "zhi_heng",
      name: "制衡",
      type: SKILL_TYPES.PASSIVE,
      timing: "battle_start",
      stat: "command",
      bonusRatio: 0.2,
      description: "全局生效：自身统率 +20%（同时提升防御减伤与行动先手，占位）"
    })
  })
]);

export const HERO_MAP = Object.freeze(
  Object.assign(
    Object.create(null),
    Object.fromEntries(HEROES.map((hero) => [hero.id, hero]))
  )
);

export function getHeroById(heroId, heroMap = HERO_MAP) {
  if (!heroId || typeof heroId !== "string" || !heroMap || typeof heroMap !== "object") {
    return null;
  }
  if (!Object.prototype.hasOwnProperty.call(heroMap, heroId)) {
    return null;
  }
  const hero = heroMap[heroId];
  if (!hero || typeof hero !== "object" || !hero.skill || typeof hero.skill !== "object") {
    return null;
  }
  return hero;
}

// MVP 默认我方推荐编队（2v2，可直接一键开战）
export const DEFAULT_PLAYER_FORMATION = Object.freeze([
  Object.freeze({
    mainId: "guanyu",
    deputyIds: Object.freeze(["zhugeliang", "xiahoudun", "caocao"])
  }),
  Object.freeze({
    mainId: "zhaoyun",
    deputyIds: Object.freeze(["guojia", "huanggai", "liubei"])
  })
]);

// MVP 敌方预设编队（独立选将，曹操以高智力+高统率担任主将，体现智力结算）
export const PRESET_ENEMY_FORMATION = Object.freeze([
  Object.freeze({
    mainId: "zhangfei",
    deputyIds: Object.freeze(["zhouyu", "dianwei", "sunquan"])
  }),
  Object.freeze({
    mainId: "caocao",
    deputyIds: Object.freeze(["guanyu", "guojia", "xiahoudun"])
  })
]);

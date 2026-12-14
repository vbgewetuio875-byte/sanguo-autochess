// 可养成武将的四维与专属技能配置
// 技能机制、属性挂钩与遗计阵亡必发为用户已确认规则；概率、倍率、上限及基础四维为 MVP 占位可调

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
    summary: "普攻时概率触发，替代普攻并按指定属性释放强力攻击"
  },
  [SKILL_TYPES.CONTROL]: {
    id: SKILL_TYPES.CONTROL,
    name: "控场技",
    short: "控",
    summary: "攻击前概率触发，施加攻防增减益、直伤或回复，随后继续攻击"
  },
  [SKILL_TYPES.COUNTER]: {
    id: SKILL_TYPES.COUNTER,
    name: "卖血技",
    short: "卖",
    summary: "受伤后概率反制，雷击在普攻命中前判定，遗计阵亡必发，反击不递归"
  },
  [SKILL_TYPES.PASSIVE]: {
    id: SKILL_TYPES.PASSIVE,
    name: "被动技",
    short: "被",
    summary: "入场必定激活并持续生效，禁止重复叠加"
  }
});

export const HEROES = Object.freeze([
  // ===== 攻击技（4 名） =====
  Object.freeze({
    id: "guanyu",
    name: "关羽",
    stars: 5,
    faction: "蜀",
    emblem: "关",
    roleTag: "破武强攻",
    color: "#15803d",
    stats: Object.freeze({ might: 98, intellect: 76, command: 92, troops: 1050 }),
    skill: Object.freeze({
      id: "wu_sheng",
      name: "武圣",
      type: SKILL_TYPES.ATTACK,
      kind: "wu_sheng",
      timing: "replace_attack",
      stat: "might",
      chance: 0.4,
      baseMultiplier: 1.65,
      bonusMultiplier: 2.1,
      description: "普攻 40% 替代普攻，单体造成武力×165%伤害；若目标武力低于自身，改为武力×210%（占位）"
    })
  }),
  Object.freeze({
    id: "zhangfei",
    name: "张飞",
    stars: 5,
    faction: "蜀",
    emblem: "张",
    roleTag: "多段爆发",
    color: "#166534",
    stats: Object.freeze({ might: 100, intellect: 38, command: 72, troops: 1150 }),
    skill: Object.freeze({
      id: "pao_xiao",
      name: "咆哮",
      type: SKILL_TYPES.ATTACK,
      kind: "pao_xiao",
      timing: "replace_attack",
      stat: "might",
      chance: 0.35,
      hits: 3,
      multiplier: 0.7,
      description: "普攻 35% 替代普攻，对同一目标连续造成 3 段武力×70%伤害，目标阵亡即停（占位）"
    })
  }),
  Object.freeze({
    id: "zhugeliang",
    name: "诸葛亮",
    stars: 5,
    faction: "蜀",
    emblem: "亮",
    roleTag: "全体火攻",
    color: "#047857",
    stats: Object.freeze({ might: 38, intellect: 100, command: 96, troops: 850 }),
    skill: Object.freeze({
      id: "huo_ji",
      name: "火计",
      type: SKILL_TYPES.ATTACK,
      kind: "huo_ji",
      timing: "replace_attack",
      stat: "intellect",
      chance: 0.35,
      multiplier: 1.25,
      description: "普攻 35% 替代普攻，对敌方全体逐目标造成智力×125%伤害（占位）"
    })
  }),
  Object.freeze({
    id: "dianwei",
    name: "典韦",
    stars: 5,
    faction: "魏",
    emblem: "韦",
    roleTag: "自损重击",
    color: "#312e81",
    stats: Object.freeze({ might: 99, intellect: 35, command: 65, troops: 1300 }),
    skill: Object.freeze({
      id: "qiang_xi",
      name: "强袭",
      type: SKILL_TYPES.ATTACK,
      kind: "qiang_xi",
      timing: "replace_attack",
      stat: "might",
      chance: 0.4,
      selfCostRatio: 0.04,
      multiplier: 2.3,
      description: "普攻 40% 替代普攻，自损最大兵力 4%（保底留 1 兵），单体造成武力×230%伤害（占位）"
    })
  }),

  // ===== 控场技（4 名，均在攻击前触发） =====
  Object.freeze({
    id: "zhaoyun",
    name: "赵云",
    stars: 5,
    faction: "蜀",
    emblem: "赵",
    roleTag: "攻守蓄势",
    color: "#0f766e",
    stats: Object.freeze({ might: 96, intellect: 78, command: 90, troops: 1000 }),
    skill: Object.freeze({
      id: "long_dan",
      name: "龙胆",
      type: SKILL_TYPES.CONTROL,
      kind: "long_dan",
      timing: "before",
      stat: "might",
      chance: 0.4,
      dealBonusRatio: 0.6,
      takenReductionRatio: 0.45,
      description: "攻击前 40% 触发，自身下次增伤 +武力×60%、下次受击减免 +武力×45%（占位）"
    })
  }),
  Object.freeze({
    id: "zhouyu",
    name: "周瑜",
    stars: 5,
    faction: "吴",
    emblem: "瑜",
    roleTag: "反间压制",
    color: "#b91c1c",
    stats: Object.freeze({ might: 72, intellect: 96, command: 98, troops: 950 }),
    skill: Object.freeze({
      id: "fan_jian",
      name: "反间",
      type: SKILL_TYPES.CONTROL,
      kind: "fan_jian",
      timing: "before",
      stat: "intellect",
      chance: 0.35,
      damageMultiplier: 0.8,
      dealPenaltyRatio: 0.45,
      description: "攻击前 35% 触发，单体造成智力×80%直伤，随后降低目标下次输出 智力×45%（占位）"
    })
  }),
  Object.freeze({
    id: "huanggai",
    name: "黄盖",
    stars: 5,
    faction: "吴",
    emblem: "盖",
    roleTag: "连环苦肉",
    color: "#991b1b",
    stats: Object.freeze({ might: 85, intellect: 68, command: 82, troops: 1250 }),
    skill: Object.freeze({
      id: "ku_rou",
      name: "苦肉",
      type: SKILL_TYPES.CONTROL,
      kind: "ku_rou",
      timing: "before",
      stat: "might",
      chance: 0.4,
      chainChance: 0.35,
      maxTriggers: 3,
      selfCostRatio: 0.03,
      dealBonusRatio: 0.65,
      description: "攻击前 40% 触发，自损最大兵力 3%（留 1 兵），下次增伤 +武力×65%；35% 连续触发最多 3 次（占位）"
    })
  }),
  Object.freeze({
    id: "liubei",
    name: "刘备",
    stars: 5,
    faction: "蜀",
    emblem: "刘",
    roleTag: "仁德辅攻",
    color: "#15803d",
    stats: Object.freeze({ might: 76, intellect: 82, command: 88, troops: 1150 }),
    skill: Object.freeze({
      id: "ren_de",
      name: "仁德",
      type: SKILL_TYPES.CONTROL,
      kind: "ren_de",
      timing: "before",
      stat: "command",
      chance: 0.4,
      healRatio: 0.8,
      allyDealBonusRatio: 0.55,
      description: "攻击前 40% 触发，自身回复 统率×80% 兵力，并使随机 1 名存活队友下次增伤 +统率×55%（占位）"
    })
  }),

  // ===== 卖血技（3 名） =====
  Object.freeze({
    id: "guojia",
    name: "郭嘉",
    stars: 5,
    faction: "魏",
    emblem: "嘉",
    roleTag: "遗计护队",
    color: "#1d4ed8",
    stats: Object.freeze({ might: 32, intellect: 98, command: 70, troops: 800 }),
    skill: Object.freeze({
      id: "yi_ji",
      name: "遗计",
      type: SKILL_TYPES.COUNTER,
      kind: "yi_ji",
      timing: "on_damaged_or_death",
      stat: "intellect",
      chance: 0.35,
      triggerOnDeath: true,
      maxTargets: 2,
      takenReductionRatio: 0.65,
      description: "受伤 35% 触发、阵亡必定触发，使最多 2 名存活队友下次受击减免 +智力×65%（占位）"
    })
  }),
  Object.freeze({
    id: "xiahoudun",
    name: "夏侯惇",
    stars: 5,
    faction: "魏",
    emblem: "惇",
    roleTag: "统率刚烈",
    color: "#1e40af",
    stats: Object.freeze({ might: 90, intellect: 65, command: 86, troops: 1200 }),
    skill: Object.freeze({
      id: "gang_lie",
      name: "刚烈",
      type: SKILL_TYPES.COUNTER,
      kind: "gang_lie",
      timing: "on_damaged",
      stat: "command",
      chance: 0.4,
      damageMultiplier: 1.1,
      description: "受敌方伤害存活时 40% 触发，对伤害来源造成 统率×110% 反击伤害（占位）"
    })
  }),
  Object.freeze({
    id: "caocao",
    name: "曹操",
    stars: 5,
    faction: "魏",
    emblem: "曹",
    roleTag: "奸雄反制",
    color: "#2563eb",
    stats: Object.freeze({ might: 75, intellect: 94, command: 99, troops: 1000 }),
    skill: Object.freeze({
      id: "jian_xiong",
      name: "奸雄",
      type: SKILL_TYPES.COUNTER,
      kind: "jian_xiong",
      timing: "on_damaged",
      stat: "command",
      chance: 0.4,
      enemyDealPenaltyRatio: 0.45,
      selfDealBonusRatio: 0.55,
      description: "受敌方伤害存活时 40% 触发，降低来源下次输出 统率×45%，自身下次增伤 +统率×55%（占位）"
    })
  }),

  // ===== 被动技（1 名） =====
  Object.freeze({
    id: "sunquan",
    name: "孙权",
    stars: 5,
    faction: "吴",
    emblem: "孙",
    roleTag: "制衡统智",
    color: "#dc2626",
    stats: Object.freeze({ might: 68, intellect: 86, command: 95, troops: 1050 }),
    skill: Object.freeze({
      id: "zhi_heng",
      name: "制衡",
      type: SKILL_TYPES.PASSIVE,
      kind: "zhi_heng",
      timing: "battle_start",
      stat: "command_intellect",
      bonusRatio: 0.15,
      description: "入场即生效，自身基础统率与智力各提高 15%，持续整场，不叠加。"
    })
  }),
  Object.freeze({
    id: "yellowchief", name: "黄巾统领", faction: "群", stars: 3,
    emblem: "领", roleTag: "单体强攻", color: "#c18023",
    stats: Object.freeze({ might: 78, intellect: 44, command: 68, troops: 920 }),
    skill: Object.freeze({
      id: "po_zhen", name: "破阵", type: SKILL_TYPES.ATTACK,
      kind: "single_strike", timing: "replace_attack", stat: "might",
      chance: 0.25, multiplier: 1.4,
      description: "攻击时有 25% 概率改为破阵，对单个目标造成武力×140%伤害。"
    })
  }),
  Object.freeze({
    id: "luzhi", name: "卢植", faction: "群", stars: 4,
    emblem: "卢", roleTag: "儒将护阵", color: "#a04048",
    stats: Object.freeze({ might: 58, intellect: 91, command: 93, troops: 980 }),
    skill: Object.freeze({
      id: "jing_lue", name: "经略", type: SKILL_TYPES.CONTROL,
      kind: "jing_lue", timing: "before", stat: "intellect",
      chance: 0.3, takenReductionRatio: 0.4,
      description: "攻击前有 30% 概率使我方当前兵力比例最低的武将（含自身）下次受击减免智力×40%的伤害。"
    })
  }),
  Object.freeze({
    id: "zhangmancheng", name: "张曼成", faction: "群", stars: 4,
    emblem: "令", roleTag: "黄天号令", color: "#b76117",
    stats: Object.freeze({ might: 86, intellect: 66, command: 90, troops: 1080 }),
    skill: Object.freeze({
      id: "huang_tian_ling", name: "黄天令", type: SKILL_TYPES.CONTROL,
      kind: "huang_tian_ling", timing: "before", stat: "command",
      chance: 0.30, dealBonusRatio: 0.40,
      description: "攻击前有 30% 概率使自身和场上武力最高的一名友军下次伤害各增加自身统率×40%。"
    })
  }),
  Object.freeze({
    id: "zhangjiao", name: "张角", faction: "群", stars: 5,
    emblem: "雷", roleTag: "大贤良师", color: "#9240be",
    stats: Object.freeze({ might: 65, intellect: 97, command: 99, troops: 1220 }),
    skill: Object.freeze({
      id: "lei_ji", name: "雷击", type: SKILL_TYPES.COUNTER,
      kind: "lei_ji", stat: "command", chance: 0.35, damageMultiplier: 1.10,
      description: "受到普通攻击时有 35% 概率闪避本次攻击，并对场上一名随机敌人造成统率×110%的伤害。"
    })
  }),
  Object.freeze({
    id: "zhangliang", name: "张梁", faction: "群", stars: 4,
    emblem: "虎", roleTag: "人公将军", color: "#cf6521",
    stats: Object.freeze({ might: 94, intellect: 55, command: 80, troops: 1120 }),
    skill: Object.freeze({
      id: "hu_fen", name: "虎奋", type: SKILL_TYPES.ATTACK,
      kind: "single_strike", stat: "might", chance: 0.32, multiplier: 1.60,
      description: "攻击时有 32% 概率以重拳替代普攻，对当前目标造成武力×160%的伤害。"
    })
  }),
  Object.freeze({
    id: "zhangbao", name: "张宝", faction: "群", stars: 4,
    emblem: "符", roleTag: "地公将军", color: "#158675",
    stats: Object.freeze({ might: 57, intellect: 94, command: 84, troops: 990 }),
    skill: Object.freeze({
      id: "di_fu", name: "地缚符", type: SKILL_TYPES.CONTROL,
      kind: "di_fu", stat: "intellect", timing: "before", chance: 0.30, dealPenaltyRatio: 0.40,
      description: "攻击前有 30% 概率使场上武力最高的两名敌人下次伤害各降低自身智力×40%。"
    })
  }),
  Object.freeze({
    id: "zhujun", name: "朱儁", faction: "群", stars: 4,
    emblem: "烈", roleTag: "破围先锋", color: "#ba3034",
    stats: Object.freeze({ might: 90, intellect: 74, command: 85, troops: 1060 }),
    skill: Object.freeze({
      id: "cheng_sheng", name: "乘胜", type: SKILL_TYPES.ATTACK,
      kind: "single_strike", stat: "might", chance: 0.30, multiplier: 1.55,
      description: "攻击时有 30% 概率替代普攻，追击场上兵力比例最低的敌人，造成武力×155%的伤害。"
    })
  }),
  Object.freeze({
    id: "huangfusong", name: "皇甫嵩", faction: "群", stars: 4,
    emblem: "镇", roleTag: "汉廷名帅", color: "#4363aa",
    stats: Object.freeze({ might: 82, intellect: 83, command: 95, troops: 1100 }),
    skill: Object.freeze({
      id: "zhen_jun", name: "镇军", type: SKILL_TYPES.PASSIVE,
      kind: "zhen_jun", stat: "command_might", bonusRatio: 0.12,
      description: "入场时自身武力与统率各提高 12%，持续整场战斗。"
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

// MVP-1.4 新默认合法 3 首发 + 2 后备我方编队（12 武将全利用、零冲突、零重复）
export const DEFAULT_PLAYER_FORMATION = Object.freeze({
  starters: Object.freeze([
    Object.freeze({ mainId: "guanyu", deputyIds: Object.freeze(["zhaoyun", "xiahoudun"]) }),
    Object.freeze({ mainId: "zhugeliang", deputyIds: Object.freeze(["liubei"]) }),
    Object.freeze({ mainId: "guojia", deputyIds: Object.freeze(["zhouyu"]) })
  ]),
  reserves: Object.freeze([
    Object.freeze({ mainId: "zhangfei", deputyIds: Object.freeze(["huanggai", "sunquan"]) }),
    Object.freeze({ mainId: "dianwei", deputyIds: Object.freeze(["caocao"]) })
  ])
});

// MVP-1.4 新预设合法 3 首发 + 2 后备敌方编队（独立选将、12 武将全利用、零冲突）
export const PRESET_ENEMY_FORMATION = Object.freeze({
  starters: Object.freeze([
    Object.freeze({ mainId: "zhangfei", deputyIds: Object.freeze(["huanggai", "caocao"]) }),
    Object.freeze({ mainId: "zhouyu", deputyIds: Object.freeze(["dianwei", "xiahoudun"]) }),
    Object.freeze({ mainId: "guanyu", deputyIds: Object.freeze(["zhaoyun", "guojia"]) })
  ]),
  reserves: Object.freeze([
    Object.freeze({ mainId: "zhugeliang", deputyIds: Object.freeze(["sunquan"]) }),
    Object.freeze({ mainId: "liubei", deputyIds: Object.freeze([]) })
  ])
});

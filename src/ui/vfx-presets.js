// 12 武将技能专属视觉特效预设 + 通用战斗特效预设（MVP-1.6：关联统一时间轴、具象渲染器与 12 种物理粒子模式）

import { getSkillTimeline } from "./skill-timeline.js";

export const SKILL_VFX_PRESETS = Object.freeze({
  wu_sheng: Object.freeze({
    id: "wu_sheng",
    heroId: "guanyu",
    codename: "青龙断岳",
    renderer: "crescent_slash",
    targeting: "enemy_single",
    movement: "full-dash",
    impactProfile: "ultimate",
    primary: "#22C55E",
    secondary: "#FACC15",
    accent: "#FEF08A",
    durationMs: 960,
    particleMode: "arc_sparks",
    particleCount: 34,
    actorPose: "windup_lunge"
  }),
  pao_xiao: Object.freeze({
    id: "pao_xiao",
    heroId: "zhangfei",
    codename: "虎啸震阵",
    renderer: "sonic_barrage",
    targeting: "enemy_single",
    movement: "full-dash",
    impactProfile: "heavy",
    primary: "#F59E0B",
    secondary: "#EF4444",
    accent: "#1F2937",
    durationMs: 1080,
    particleMode: "radial_shock",
    particleCount: 34,
    actorPose: "roar_lean"
  }),
  huo_ji: Object.freeze({
    id: "huo_ji",
    heroId: "zhugeliang",
    codename: "八阵玄机",
    renderer: "bagua_inferno",
    targeting: "enemy_all",
    movement: "in-place",
    impactProfile: "heavy",
    primary: "#34D399",
    secondary: "#F97316",
    accent: "#FEF3C7",
    durationMs: 980,
    particleMode: "rising_embers",
    particleCount: 44,
    actorPose: "float_cast"
  }),
  qiang_xi: Object.freeze({
    id: "qiang_xi",
    heroId: "dianwei",
    codename: "双戟镇军",
    renderer: "twin_halberd_slam",
    targeting: "enemy_single",
    movement: "full-dash",
    impactProfile: "ultimate",
    primary: "#D97706",
    secondary: "#DC2626",
    accent: "#94A3B8",
    durationMs: 920,
    particleMode: "heavy_debris",
    particleCount: 34,
    actorPose: "heavy_charge"
  }),
  long_dan: Object.freeze({
    id: "long_dan",
    heroId: "zhaoyun",
    codename: "双龙护胆",
    renderer: "silver_dragon_coil",
    targeting: "self",
    movement: "in-place",
    impactProfile: "none",
    primary: "#38BDF8",
    secondary: "#FDE047",
    accent: "#F8FAFC",
    durationMs: 1040,
    particleMode: "spiral_orbit",
    particleCount: 30,
    actorPose: "swift_guard"
  }),
  fan_jian: Object.freeze({
    id: "fan_jian",
    heroId: "zhouyu",
    codename: "赤壁火凤",
    renderer: "crimson_feather_fire",
    targeting: "enemy_single",
    movement: "in-place",
    impactProfile: "medium",
    primary: "#EF4444",
    secondary: "#F59E0B",
    accent: "#A855F7",
    durationMs: 840,
    particleMode: "curved_feathers",
    particleCount: 34,
    actorPose: "fan_wave"
  }),
  ku_rou: Object.freeze({
    id: "ku_rou",
    heroId: "huanggai",
    codename: "断链烈心",
    renderer: "crimson_pulse_fury",
    targeting: "self",
    movement: "in-place",
    impactProfile: "none",
    primary: "#EA580C",
    secondary: "#B91C1C",
    accent: "#FDE68A",
    durationMs: 620,
    particleMode: "heartbeat_embers",
    particleCount: 28,
    actorPose: "pulse_brace"
  }),
  ren_de: Object.freeze({
    id: "ren_de",
    heroId: "liubei",
    codename: "仁德青莲",
    renderer: "emerald_spring_blessing",
    targeting: "self_and_ally",
    movement: "in-place",
    impactProfile: "none",
    primary: "#10B981",
    secondary: "#FBBF24",
    accent: "#ECFDF5",
    durationMs: 760,
    particleMode: "ascending_motes",
    particleCount: 28,
    actorPose: "benevolent_raise"
  }),
  yi_ji: Object.freeze({
    id: "yi_ji",
    heroId: "guojia",
    codename: "鬼谋星简",
    renderer: "starfall_scheme",
    targeting: "allies",
    movement: "in-place",
    impactProfile: "none",
    primary: "#6366F1",
    secondary: "#38BDF8",
    accent: "#E0E7FF",
    durationMs: 740,
    particleMode: "constellation_links",
    particleCount: 32,
    actorPose: "scroll_flash"
  }),
  gang_lie: Object.freeze({
    id: "gang_lie",
    heroId: "xiahoudun",
    codename: "玄铁怒锋",
    renderer: "iron_counter_blade",
    targeting: "enemy_source",
    movement: "short-counter",
    impactProfile: "heavy",
    primary: "#3B82F6",
    secondary: "#EF4444",
    accent: "#E2E8F0",
    durationMs: 600,
    particleMode: "steel_shards",
    particleCount: 26,
    actorPose: "counter_brace"
  }),
  jian_xiong: Object.freeze({
    id: "jian_xiong",
    heroId: "caocao",
    codename: "魏武倚天",
    renderer: "imperial_command_wave",
    targeting: "source_and_self",
    movement: "in-place",
    impactProfile: "medium",
    primary: "#8B5CF6",
    secondary: "#F59E0B",
    accent: "#60A5FA",
    durationMs: 780,
    particleMode: "imperial_chains",
    particleCount: 30,
    actorPose: "sovereign_command"
  }),
  zhi_heng: Object.freeze({
    id: "zhi_heng",
    heroId: "sunquan",
    codename: "江东制衡",
    renderer: "jiangdong_tide_aura",
    targeting: "self",
    movement: "in-place",
    impactProfile: "none",
    primary: "#DC2626",
    secondary: "#38BDF8",
    accent: "#FCD34D",
    durationMs: 760,
    particleMode: "tide_vortex",
    particleCount: 30,
    actorPose: "sovereign_command"
  })
});

export const COMMON_VFX_PRESETS = Object.freeze({
  normal_attack: Object.freeze({
    id: "normal_attack",
    renderer: "normal_slash",
    movement: "light-lunge",
    impactProfile: "light",
    primary: "#F8FAFC",
    secondary: "#FDE68A",
    durationMs: 420,
    particleCount: 12
  }),
  hit: Object.freeze({ id: "hit", renderer: "hit_spark", primary: "#FCA5A5", secondary: "#FFFFFF", durationMs: 240, particleCount: 12 }),
  pao_xiao_thrust: Object.freeze({ id: "pao_xiao_thrust", renderer: "serpent_spear_thrust", primary: "#F59E0B", secondary: "#EF4444", durationMs: 260, particleCount: 14 }),
  huo_ji_flare: Object.freeze({ id: "huo_ji_flare", renderer: "fire_meteor_flare", primary: "#F97316", secondary: "#FEF3C7", durationMs: 320, particleCount: 14 }),
  self_cost: Object.freeze({ id: "self_cost", renderer: "self_cost_ring", primary: "#DC2626", secondary: "#FDBA74", durationMs: 320, particleCount: 10 }),
  heal: Object.freeze({ id: "heal", renderer: "heal_motes", primary: "#34D399", secondary: "#A7F3D0", durationMs: 420, particleCount: 14 }),
  buff: Object.freeze({ id: "buff", renderer: "buff_ring", primary: "#FBBF24", secondary: "#FEF08A", durationMs: 400, particleCount: 12 }),
  debuff: Object.freeze({ id: "debuff", renderer: "debuff_sigil", primary: "#A855F7", secondary: "#E9D5FF", durationMs: 400, particleCount: 12 }),
  reserve_enter: Object.freeze({ id: "reserve_enter", renderer: "reserve_banner", primary: "#38BDF8", secondary: "#FDE047", durationMs: 580, particleCount: 24 }),
  defeat: Object.freeze({ id: "defeat", renderer: "defeat_dissolve", primary: "#94A3B8", secondary: "#EF4444", durationMs: 560, particleCount: 18 }),
  victory: Object.freeze({ id: "victory", renderer: "victory_fanfare", primary: "#F59E0B", secondary: "#34D399", durationMs: 1350, particleCount: 44 }),
  battle_loss: Object.freeze({ id: "battle_loss", renderer: "loss_ember", primary: "#EF4444", secondary: "#64748B", durationMs: 1100, particleCount: 26 }),
  battle_draw: Object.freeze({ id: "battle_draw", renderer: "draw_ring", primary: "#CBD5E1", secondary: "#FBBF24", durationMs: 950, particleCount: 20 })
});

const variants = {
  hu_zhao: { ...SKILL_VFX_PRESETS.wu_sheng, id:"hu_zhao", heroId:"hejin", codename:"虎诏", primary:"#c44119", secondary:"#ffe095" },
  mai_guan: { ...SKILL_VFX_PRESETS.yi_ji, id:"mai_guan", heroId:"liuhong", codename:"卖官", primary:"#d99932", secondary:"#ffe095" },
  feng_yi: { ...SKILL_VFX_PRESETS.ren_de, id:"feng_yi", heroId:"hetaihou", codename:"凤仪", primary:"#be354b", secondary:"#ffe095" },
  nong_quan: { ...SKILL_VFX_PRESETS.jian_xiong, id:"nong_quan", heroId:"zhangrang", codename:"弄权", primary:"#9458db", secondary:"#ffe095" },
  zhen_du: { ...SKILL_VFX_PRESETS.gang_lie, id:"zhen_du", heroId:"liru", codename:"鸩毒", primary:"#41bc65", secondary:"#ffe095" },
  man_chong: { ...SKILL_VFX_PRESETS.wu_sheng, id:"man_chong", heroId:"niufu", codename:"蛮冲", primary:"#159992", secondary:"#ffe095" },
  lie_fu: { ...SKILL_VFX_PRESETS.wu_sheng, id:"lie_fu", heroId:"panfeng", codename:"裂斧", primary:"#23ad99", secondary:"#ffe095" },
  jun_ji: { ...SKILL_VFX_PRESETS.zhi_heng, id:"jun_ji", heroId:"hanchief", codename:"军纪", primary:"#398dec", secondary:"#ffe095" },
  an_min: { ...SKILL_VFX_PRESETS.ren_de, id:"an_min", heroId:"liubian", codename:"安民", primary:"#3edaaa", secondary:"#ffe095" },
  mi_zhao: { ...SKILL_VFX_PRESETS.long_dan, id:"mi_zhao", heroId:"liuxie", codename:"密诏", primary:"#bd3424", secondary:"#ffe095" },
  du_ci: { ...SKILL_VFX_PRESETS.gang_lie, id:"du_ci", heroId:"dongbai", codename:"毒刺", primary:"#ae52f0", secondary:"#ffe095" },
  chou_mou: { ...SKILL_VFX_PRESETS.jian_xiong, id:"chou_mou", heroId:"wangyun", codename:"筹谋", primary:"#499adc", secondary:"#ffe095" },
  luan_ji: { ...SKILL_VFX_PRESETS.huo_ji, id:"luan_ji", heroId:"yuanshao", codename:"乱击", primary:"#ffbc31", secondary:"#ffe095" },
  li_jian: { ...SKILL_VFX_PRESETS.fan_jian, id:"li_jian", heroId:"diaochan", codename:"离间", primary:"#ff639d", secondary:"#ffe095" },
  beng_huai: { ...SKILL_VFX_PRESETS.zhi_heng, id:"beng_huai", heroId:"dongzhuo", codename:"崩坏", primary:"#db243a", secondary:"#ffe095" },
  lei_ji: { ...SKILL_VFX_PRESETS.gang_lie, id: "lei_ji", heroId: "zhangjiao", codename: "雷击", primary: "#b463ff", secondary: "#ece1ff" },
  hu_fen: { ...SKILL_VFX_PRESETS.wu_sheng, id: "hu_fen", heroId: "zhangliang", codename: "虎奋", primary: "#ff8425", secondary: "#ffdc52" },
  di_fu: { ...SKILL_VFX_PRESETS.jian_xiong, id: "di_fu", heroId: "zhangbao", codename: "地缚符", primary: "#28d3a5", secondary: "#ffdc62" },
  cheng_sheng: { ...SKILL_VFX_PRESETS.wu_sheng, id: "cheng_sheng", heroId: "zhujun", codename: "乘胜", primary: "#ff3956", secondary: "#fff0c4" },
  zhen_jun: { ...SKILL_VFX_PRESETS.zhi_heng, id: "zhen_jun", heroId: "huangfusong", codename: "镇军", primary: "#528eff", secondary: "#ffd670" },
  huang_tian_ling: { ...SKILL_VFX_PRESETS.yi_ji, id: "huang_tian_ling", heroId: "zhangmancheng", codename: "黄天令", primary: "#ffa420", secondary: "#ffe777", accent: "#ff6c26" },
  po_zhen: { ...SKILL_VFX_PRESETS.wu_sheng, id: "po_zhen", heroId: "yellowchief", codename: "破阵", primary: "#ffb72d", secondary: "#fff0cc" },
  jing_lue: { ...SKILL_VFX_PRESETS.yi_ji, id: "jing_lue", heroId: "luzhi", codename: "经略", primary: "#28ad95", secondary: "#ffda70" }
};

export function getSkillVfxPreset(skillId) {
  if (Object.hasOwn(variants, skillId)) return { ...variants[skillId], timeline: getSkillTimeline(skillId) };
  if (typeof skillId === "string" && Object.prototype.hasOwnProperty.call(SKILL_VFX_PRESETS, skillId)) {
    const preset = SKILL_VFX_PRESETS[skillId];
    const tl = getSkillTimeline(skillId);
    return tl ? { ...preset, timeline: tl } : preset;
  }
  return null;
}

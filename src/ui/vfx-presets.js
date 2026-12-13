// 12 武将技能专属视觉特效预设 + 通用战斗特效预设（严格区分几何形态、轨迹、粒子与配色）

export const SKILL_VFX_PRESETS = Object.freeze({
  wu_sheng: Object.freeze({
    id: "wu_sheng",
    heroId: "guanyu",
    codename: "青龙断岳",
    renderer: "crescent_slash",
    targeting: "enemy_single",
    primary: "#22C55E",
    secondary: "#FACC15",
    accent: "#FEF08A",
    durationMs: 780,
    particleMode: "arc_sparks",
    particleCount: 28,
    actorPose: "windup_lunge"
  }),
  pao_xiao: Object.freeze({
    id: "pao_xiao",
    heroId: "zhangfei",
    codename: "虎啸震阵",
    renderer: "sonic_barrage",
    targeting: "enemy_single",
    primary: "#F59E0B",
    secondary: "#EF4444",
    accent: "#1F2937",
    durationMs: 740,
    particleMode: "radial_shock",
    particleCount: 26,
    actorPose: "roar_lean"
  }),
  huo_ji: Object.freeze({
    id: "huo_ji",
    heroId: "zhugeliang",
    codename: "八阵玄机",
    renderer: "bagua_inferno",
    targeting: "enemy_all",
    primary: "#34D399",
    secondary: "#F97316",
    accent: "#FEF3C7",
    durationMs: 960,
    particleMode: "rising_embers",
    particleCount: 42,
    actorPose: "float_cast"
  }),
  qiang_xi: Object.freeze({
    id: "qiang_xi",
    heroId: "dianwei",
    codename: "双戟镇军",
    renderer: "twin_halberd_slam",
    targeting: "enemy_single",
    primary: "#D97706",
    secondary: "#DC2626",
    accent: "#94A3B8",
    durationMs: 780,
    particleMode: "heavy_debris",
    particleCount: 30,
    actorPose: "heavy_charge"
  }),
  long_dan: Object.freeze({
    id: "long_dan",
    heroId: "zhaoyun",
    codename: "银龙穿阵",
    renderer: "silver_dragon_coil",
    targeting: "self",
    primary: "#38BDF8",
    secondary: "#F8FAFC",
    accent: "#FDE047",
    durationMs: 660,
    particleMode: "spiral_orbit",
    particleCount: 24,
    actorPose: "swift_guard"
  }),
  fan_jian: Object.freeze({
    id: "fan_jian",
    heroId: "zhouyu",
    codename: "赤壁流焰",
    renderer: "crimson_feather_fire",
    targeting: "enemy_single",
    primary: "#EF4444",
    secondary: "#F59E0B",
    accent: "#A855F7",
    durationMs: 880,
    particleMode: "curved_feathers",
    particleCount: 34,
    actorPose: "fan_wave"
  }),
  ku_rou: Object.freeze({
    id: "ku_rou",
    heroId: "huanggai",
    codename: "赤胆烈心",
    renderer: "crimson_pulse_fury",
    targeting: "self",
    primary: "#EA580C",
    secondary: "#B91C1C",
    accent: "#FDE68A",
    durationMs: 700,
    particleMode: "heartbeat_embers",
    particleCount: 26,
    actorPose: "pulse_brace"
  }),
  ren_de: Object.freeze({
    id: "ren_de",
    heroId: "liubei",
    codename: "仁德春晖",
    renderer: "emerald_spring_blessing",
    targeting: "self_and_ally",
    primary: "#10B981",
    secondary: "#FBBF24",
    accent: "#ECFDF5",
    durationMs: 840,
    particleMode: "ascending_motes",
    particleCount: 28,
    actorPose: "benevolent_raise"
  }),
  yi_ji: Object.freeze({
    id: "yi_ji",
    heroId: "guojia",
    codename: "鬼谋星落",
    renderer: "starfall_scheme",
    targeting: "allies",
    primary: "#6366F1",
    secondary: "#38BDF8",
    accent: "#E0E7FF",
    durationMs: 860,
    particleMode: "constellation_links",
    particleCount: 34,
    actorPose: "scroll_flash"
  }),
  gang_lie: Object.freeze({
    id: "gang_lie",
    heroId: "xiahoudun",
    codename: "玄铁怒锋",
    renderer: "iron_counter_blade",
    targeting: "enemy_source",
    primary: "#3B82F6",
    secondary: "#EF4444",
    accent: "#E2E8F0",
    durationMs: 680,
    particleMode: "steel_shards",
    particleCount: 24,
    actorPose: "counter_brace"
  }),
  jian_xiong: Object.freeze({
    id: "jian_xiong",
    heroId: "caocao",
    codename: "魏武号令",
    renderer: "imperial_command_wave",
    targeting: "source_and_self",
    primary: "#8B5CF6",
    secondary: "#F59E0B",
    accent: "#60A5FA",
    durationMs: 900,
    particleMode: "imperial_chains",
    particleCount: 32,
    actorPose: "sovereign_command"
  }),
  zhi_heng: Object.freeze({
    id: "zhi_heng",
    heroId: "sunquan",
    codename: "江东雄风",
    renderer: "jiangdong_tide_aura",
    targeting: "self",
    primary: "#DC2626",
    secondary: "#38BDF8",
    accent: "#FCD34D",
    durationMs: 860,
    particleMode: "tide_vortex",
    particleCount: 30,
    actorPose: "sovereign_command"
  })
});

export const COMMON_VFX_PRESETS = Object.freeze({
  normal_attack: Object.freeze({ id: "normal_attack", renderer: "normal_slash", primary: "#F8FAFC", secondary: "#FDE68A", durationMs: 320, particleCount: 10 }),
  hit: Object.freeze({ id: "hit", renderer: "hit_spark", primary: "#FCA5A5", secondary: "#FFFFFF", durationMs: 220, particleCount: 10 }),
  heal: Object.freeze({ id: "heal", renderer: "heal_motes", primary: "#34D399", secondary: "#A7F3D0", durationMs: 420, particleCount: 14 }),
  buff: Object.freeze({ id: "buff", renderer: "buff_ring", primary: "#FBBF24", secondary: "#FEF08A", durationMs: 400, particleCount: 12 }),
  debuff: Object.freeze({ id: "debuff", renderer: "debuff_sigil", primary: "#A855F7", secondary: "#E9D5FF", durationMs: 400, particleCount: 12 }),
  reserve_enter: Object.freeze({ id: "reserve_enter", renderer: "reserve_banner", primary: "#38BDF8", secondary: "#FDE047", durationMs: 580, particleCount: 24 }),
  defeat: Object.freeze({ id: "defeat", renderer: "defeat_dissolve", primary: "#94A3B8", secondary: "#EF4444", durationMs: 560, particleCount: 18 }),
  victory: Object.freeze({ id: "victory", renderer: "victory_fanfare", primary: "#F59E0B", secondary: "#34D399", durationMs: 1350, particleCount: 44 }),
  battle_loss: Object.freeze({ id: "battle_loss", renderer: "loss_ember", primary: "#EF4444", secondary: "#64748B", durationMs: 1100, particleCount: 26 }),
  battle_draw: Object.freeze({ id: "battle_draw", renderer: "draw_ring", primary: "#CBD5E1", secondary: "#FBBF24", durationMs: 950, particleCount: 20 })
});

export function getSkillVfxPreset(skillId) {
  if (typeof skillId === "string" && Object.prototype.hasOwnProperty.call(SKILL_VFX_PRESETS, skillId)) {
    return SKILL_VFX_PRESETS[skillId];
  }
  return null;
}

// 统一技能演出时间轴（MVP-1.6：12 武将技能 + 普攻的标准化 0~1 拍点、1×/2×/4× 时长与事件等待预算）

export const SKILL_TIMELINES = Object.freeze({
  wu_sheng: Object.freeze({
    id: "wu_sheng",
    heroId: "guanyu",
    movement: "full-dash",
    impactProfile: "ultimate",
    audioProfile: "azure-blade",
    durations: Object.freeze({ 1: 960, 2: 550, 4: 320 }),
    phases: Object.freeze({
      start: 0,
      windupEnd: 0.09,
      dashEnd: 0.24,
      summon: 0.29,
      raiseEnd: 0.47,
      impact: 0.58,
      hitStopEnd: 0.635,
      recover: 0.74,
      returnStart: 0.75,
      returnEnd: 0.94,
      end: 1
    })
  }),

  pao_xiao: Object.freeze({
    id: "pao_xiao",
    heroId: "zhangfei",
    movement: "full-dash",
    impactProfile: "heavy",
    audioProfile: "tiger-spear",
    durations: Object.freeze({ 1: 1080, 2: 620, 4: 360 }),
    phases: Object.freeze({
      start: 0,
      windupEnd: 0.08,
      dashEnd: 0.22,
      summon: 0.24,
      impact: 0.38,
      impact2: 0.56,
      impact3: 0.74,
      hitStopEnd: 0.785,
      recover: 0.80,
      returnStart: 0.81,
      returnEnd: 0.96,
      end: 1
    })
  }),

  huo_ji: Object.freeze({
    id: "huo_ji",
    heroId: "zhugeliang",
    movement: "in-place",
    impactProfile: "heavy",
    audioProfile: "bagua-inferno",
    durations: Object.freeze({ 1: 980, 2: 550, 4: 320 }),
    phases: Object.freeze({
      start: 0,
      windupEnd: 0.14,
      summon: 0.28,
      impact: 0.60,
      hitStopEnd: 0.64,
      recover: 0.78,
      end: 1
    })
  }),

  qiang_xi: Object.freeze({
    id: "qiang_xi",
    heroId: "dianwei",
    movement: "full-dash",
    impactProfile: "ultimate",
    audioProfile: "twin-halberd",
    durations: Object.freeze({ 1: 920, 2: 520, 4: 300 }),
    phases: Object.freeze({
      start: 0,
      selfCost: 0.15,
      windupEnd: 0.20,
      dashEnd: 0.36,
      summon: 0.38,
      raiseEnd: 0.49,
      impact: 0.60,
      hitStopEnd: 0.655,
      recover: 0.75,
      returnStart: 0.76,
      returnEnd: 0.95,
      end: 1
    })
  }),

  long_dan: Object.freeze({
    id: "long_dan",
    heroId: "zhaoyun",
    movement: "in-place",
    impactProfile: "none",
    audioProfile: "twin-dragons",
    durations: Object.freeze({ 1: 1040, 2: 580, 4: 340 }),
    phases: Object.freeze({
      start: 0,
      gatherEnd: 0.12,
      summon: 0.18,
      orbitMid: 0.50,
      riseEnd: 0.71,
      impact: 0.76,
      shieldStart: 0.79,
      recover: 0.90,
      end: 1
    })
  }),

  fan_jian: Object.freeze({
    id: "fan_jian",
    heroId: "zhouyu",
    movement: "in-place",
    impactProfile: "medium",
    audioProfile: "fire-phoenix",
    durations: Object.freeze({ 1: 840, 2: 470, 4: 280 }),
    phases: Object.freeze({
      start: 0,
      windupEnd: 0.14,
      summon: 0.22,
      launch: 0.34,
      impact: 0.61,
      hitStopEnd: 0.64,
      seal: 0.76,
      recover: 0.86,
      end: 1
    })
  }),

  ku_rou: Object.freeze({
    id: "ku_rou",
    heroId: "huanggai",
    movement: "in-place",
    impactProfile: "none",
    audioProfile: "broken-chain",
    durations: Object.freeze({ 1: 620, 2: 350, 4: 210 }),
    phases: Object.freeze({
      start: 0,
      windupEnd: 0.16,
      summon: 0.28,
      selfCost: 0.34,
      impact: 0.52,
      recover: 0.78,
      end: 1
    })
  }),

  ren_de: Object.freeze({
    id: "ren_de",
    heroId: "liubei",
    movement: "in-place",
    impactProfile: "none",
    audioProfile: "jade-lotus",
    durations: Object.freeze({ 1: 760, 2: 430, 4: 250 }),
    phases: Object.freeze({
      start: 0,
      windupEnd: 0.16,
      summon: 0.30,
      heal: 0.42,
      impact: 0.60,
      recover: 0.82,
      end: 1
    })
  }),

  yi_ji: Object.freeze({
    id: "yi_ji",
    heroId: "guojia",
    movement: "in-place",
    impactProfile: "none",
    audioProfile: "star-scroll",
    durations: Object.freeze({ 1: 740, 2: 420, 4: 250 }),
    phases: Object.freeze({
      start: 0,
      windupEnd: 0.15,
      summon: 0.28,
      impact: 0.58,
      recover: 0.82,
      end: 1
    })
  }),

  gang_lie: Object.freeze({
    id: "gang_lie",
    heroId: "xiahoudun",
    movement: "short-counter",
    impactProfile: "heavy",
    audioProfile: "iron-counter",
    durations: Object.freeze({ 1: 600, 2: 340, 4: 200 }),
    phases: Object.freeze({
      start: 0,
      windupEnd: 0.10,
      dashEnd: 0.28,
      summon: 0.22,
      impact: 0.48,
      hitStopEnd: 0.54,
      returnStart: 0.62,
      returnEnd: 0.90,
      recover: 0.88,
      end: 1
    })
  }),

  jian_xiong: Object.freeze({
    id: "jian_xiong",
    heroId: "caocao",
    movement: "in-place",
    impactProfile: "medium",
    audioProfile: "imperial-edict",
    durations: Object.freeze({ 1: 780, 2: 440, 4: 260 }),
    phases: Object.freeze({
      start: 0,
      windupEnd: 0.16,
      summon: 0.30,
      impact: 0.58,
      siphon: 0.72,
      recover: 0.84,
      end: 1
    })
  }),

  zhi_heng: Object.freeze({
    id: "zhi_heng",
    heroId: "sunquan",
    movement: "in-place",
    impactProfile: "none",
    audioProfile: "tidal-balance",
    durations: Object.freeze({ 1: 760, 2: 430, 4: 250 }),
    phases: Object.freeze({
      start: 0,
      windupEnd: 0.18,
      summon: 0.34,
      impact: 0.64,
      recover: 0.84,
      end: 1
    })
  }),

  normal_attack: Object.freeze({
    id: "normal_attack",
    heroId: null,
    movement: "light-lunge",
    impactProfile: "light",
    audioProfile: "normal-slash",
    durations: Object.freeze({ 1: 420, 2: 240, 4: 130 }),
    phases: Object.freeze({
      start: 0,
      windupEnd: 0.12,
      dashEnd: 0.38,
      impact: 0.48,
      hitStopEnd: 0.51,
      returnStart: 0.56,
      returnEnd: 0.92,
      end: 1
    })
  })
});

export const SKILL_IDS_12 = Object.freeze([
  "wu_sheng",
  "pao_xiao",
  "huo_ji",
  "qiang_xi",
  "long_dan",
  "fan_jian",
  "ku_rou",
  "ren_de",
  "yi_ji",
  "gang_lie",
  "jian_xiong",
  "zhi_heng"
]);

const heroTimelines = {
  hu_zhao: { ...SKILL_TIMELINES.wu_sheng, id: "hu_zhao", heroId: "hejin" },
  mai_guan: { ...SKILL_TIMELINES.yi_ji, id: "mai_guan", heroId: "liuhong" },
  feng_yi: { ...SKILL_TIMELINES.ren_de, id: "feng_yi", heroId: "hetaihou" },
  nong_quan: { ...SKILL_TIMELINES.jian_xiong, id: "nong_quan", heroId: "zhangrang" },
  zhen_du: { ...SKILL_TIMELINES.gang_lie, id: "zhen_du", heroId: "liru" },
  man_chong: { ...SKILL_TIMELINES.wu_sheng, id: "man_chong", heroId: "niufu" },
  lie_fu: { ...SKILL_TIMELINES.wu_sheng, id: "lie_fu", heroId: "panfeng" },
  jun_ji: { ...SKILL_TIMELINES.zhi_heng, id: "jun_ji", heroId: "hanchief" },
  an_min: { ...SKILL_TIMELINES.ren_de, id: "an_min", heroId: "liubian" },
  mi_zhao: { ...SKILL_TIMELINES.long_dan, durations:{1:630,2:410,4:280}, id: "mi_zhao", heroId: "liuxie" },
  du_ci: { ...SKILL_TIMELINES.gang_lie, id: "du_ci", heroId: "dongbai" },
  chou_mou: { ...SKILL_TIMELINES.jian_xiong, id: "chou_mou", heroId: "wangyun" },
  luan_ji: { ...SKILL_TIMELINES.huo_ji, id: "luan_ji", heroId: "yuanshao" },
  luo_shen: { ...SKILL_TIMELINES.long_dan, id: "luo_shen", heroId: "zhenji" },
  guo_se: { ...SKILL_TIMELINES.fan_jian, id: "guo_se", heroId: "daqiao" },
  qi_cai: { ...SKILL_TIMELINES.huo_ji, id:"qi_cai", heroId:"huangyueying" },
  qi_xi: { ...SKILL_TIMELINES.fan_jian, id:"qi_xi", heroId:"ganning" },
  lian_ying: { ...SKILL_TIMELINES.huo_ji, id:"lian_ying", heroId:"luxun" },
  tu_xi: { ...SKILL_TIMELINES.long_dan, id:"tu_xi", heroId:"zhangliao" },
  tian_ming: { ...SKILL_TIMELINES.zhi_heng, id:"tian_ming", heroId:"simayi" },
  long_yin: { ...SKILL_TIMELINES.wu_sheng, id:"long_yin", heroId:"guanping" },
  wu_shuang: { ...SKILL_TIMELINES.qiang_xi, id:"wu_shuang", heroId:"lvlingqi" },
  shou_mian: { ...SKILL_TIMELINES.fan_jian, id:"shou_mian", heroId:"zhugezhan" },
  an_le: { ...SKILL_TIMELINES.ren_de, id:"an_le", heroId:"liushan" },
  gu_shou: { ...SKILL_TIMELINES.zhi_heng, id:"gu_shou", heroId:"shuchief" },
  po_lang: { ...SKILL_TIMELINES.wu_sheng, id:"po_lang", heroId:"wuchief" },
  ju_feng: { ...SKILL_TIMELINES.gang_lie, id:"ju_feng", heroId:"weichief" },
  fang_zhu: { ...SKILL_TIMELINES.gang_lie, id:"fang_zhu", movement:"in-place", heroId:"caopi" },
  duan_chang: { ...SKILL_TIMELINES.yi_ji, id:"duan_chang", heroId:"caiwenji" },
  tian_xiang: { ...SKILL_TIMELINES.gang_lie, id: "tian_xiang", heroId: "xiaoqiao" },
  li_jian: { ...SKILL_TIMELINES.fan_jian, id: "li_jian", heroId: "diaochan" },
  beng_huai: { ...SKILL_TIMELINES.zhi_heng, id: "beng_huai", heroId: "dongzhuo" },
  lei_ji: { ...SKILL_TIMELINES.gang_lie, id: "lei_ji", heroId: "zhangjiao" },
  hu_fen: { ...SKILL_TIMELINES.wu_sheng, id: "hu_fen", heroId: "zhangliang" },
  di_fu: { ...SKILL_TIMELINES.jian_xiong, id: "di_fu", heroId: "zhangbao" },
  cheng_sheng: { ...SKILL_TIMELINES.wu_sheng, id: "cheng_sheng", heroId: "zhujun" },
  zhen_jun: { ...SKILL_TIMELINES.zhi_heng, id: "zhen_jun", heroId: "huangfusong" },
};

export function getSkillTimeline(skillId) {
  if (Object.hasOwn(heroTimelines, skillId)) return heroTimelines[skillId];
  if (skillId === "huang_tian_ling") {
    return { ...SKILL_TIMELINES.yi_ji, id: skillId, heroId: "zhangmancheng" };
  }
  if (skillId === "po_zhen" || skillId === "jing_lue") {
    const base = SKILL_TIMELINES[skillId === "po_zhen" ? "wu_sheng" : "yi_ji"];
    return { ...base, id: skillId, heroId: skillId === "po_zhen" ? "yellowchief" : "luzhi" };
  }
  if (typeof skillId === "string" && Object.prototype.hasOwnProperty.call(SKILL_TIMELINES, skillId)) {
    return SKILL_TIMELINES[skillId];
  }
  return null;
}

export function normalizeSpeedTier(speed) {
  const s = Number(speed);
  if (!Number.isFinite(s) || s <= 0) return 1;
  if (s >= 4) return 4;
  if (s >= 2) return 2;
  return 1;
}

export function getScaledDurationMs(skillId, speed = 1) {
  const tl = getSkillTimeline(skillId);
  if (!tl) {
    const tier = normalizeSpeedTier(speed);
    return Math.round(500 / (tier === 4 ? 2.4 : tier === 2 ? 1.6 : 1));
  }
  const tier = normalizeSpeedTier(speed);
  return tl.durations[tier] || tl.durations[1];
}

export function getPhaseTimeMs(skillId, phaseKey, speed = 1) {
  const tl = getSkillTimeline(skillId);
  if (!tl) return 0;
  const p = typeof phaseKey === "number" ? phaseKey : tl.phases[phaseKey] ?? 0;
  const clamped = Math.max(0, Math.min(1, p));
  return Math.round(getScaledDurationMs(skillId, speed) * clamped);
}

export function getSkillHitPhases(skillId, actualHits = 1) {
  const tl = getSkillTimeline(skillId);
  if (!tl) return [0.5];
  if (skillId === "pao_xiao") {
    const all = [tl.phases.impact, tl.phases.impact2, tl.phases.impact3];
    const count = Math.max(1, Math.min(3, Number(actualHits) || 1));
    return all.slice(0, count);
  }
  return [tl.phases.impact ?? 0.55];
}

/**
 * 计算与统一演出时间轴合并后的单事件步进等待（ms）：
 * - 已纳入技能预算的关联事件不再叠加旧版整段等待，确保 1×/2×/4× 整场总时长在预算内；
 * - 命中事件（damage）精准落在武器劈砍/法术爆发拍点上；
 * - 保持单循环 playback.js 顺序消费，绝不跳事件。
 */
export function resolveMergedStepDelay(ev, speed = 1, planInfo = null) {
  const spd = Number.isFinite(speed) && speed > 0 ? speed : 1;
  const minDelay = spd >= 4 ? 32 : spd >= 2 ? 42 : 55;

  if (!ev || typeof ev !== "object") {
    return Math.max(minDelay, Math.round(300 / spd));
  }

  // 若事件属于某个已关联的技能演出分段，严格使用该分段的合并等待时长
  if (planInfo && typeof planInfo.waitMs === "number" && Number.isFinite(planInfo.waitMs)) {
    return Math.max(minDelay, Math.round(planInfo.waitMs));
  }

  // 通用默认事件节奏（保持与 MVP-1.5 接近并轻微紧凑化状态消耗，抵消大招的戏剧停顿）
  let base = 280;
  switch (ev.type) {
    case "battle_start":
      base = 240;
      break;
    case "passive_apply":
      return Math.max(minDelay, Math.round(getScaledDurationMs(ev.skillId || "zhi_heng", spd) * 0.72));
    case "round_start":
      base = 220;
      break;
    case "round_end":
      base = 90;
      break;
    case "stat_change":
    case "status_consume":
      base = 75;
      break;
    case "self_cost":
      base = 170;
      break;
    case "status_apply":
      base = 190;
      break;
    case "attack_action":
      base = ev.source === "normal" ? 190 : 120;
      break;
    case "damage":
      base = ev.source === "normal" ? 260 : 300;
      break;
    case "heal":
      base = 240;
      break;
    case "skill_trigger":
      return Math.max(minDelay, Math.round(getScaledDurationMs(ev.skillId, spd) * 0.56));
    case "unit_defeated":
      base = 380;
      break;
    case "reserve_enter":
      base = 460;
      break;
    case "battle_end":
      base = 360;
      break;
    default:
      base = 260;
      break;
  }

  // 2×/4× 保持明确的加速手感（2× <= 0.65×1×，4× <= 0.40×1×）
  const factor = spd >= 4 ? 0.30 : spd >= 2 ? 0.54 : 1;
  return Math.max(minDelay, Math.round(base * factor));
}

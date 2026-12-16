// 12 武将技能多拍同步 Web Audio 合成音效预设 + 通用战斗音效预设（MVP-1.6：严格对齐 skill-timeline.js 拍点，零外部音频文件）
// 支持合成类型：kick（低频重击下扫+中低频冲击）、transient（瞬态脆响）、metal（非整数倍金属泛音）、tone（常规波形）、noise（滤波噪声）

export const SKILL_SFX_PRESETS = Object.freeze({
  // 01. 关羽 · 武圣：冲锋破风(0.09) → 神兵金鸣(0.29) → 下劈破空(0.47) → 命中重击 Kick+瞬态脆响(0.58) → 青龙低吟(0.65)（严格 ≤ 8 实声部，绝不自淘汰）
  wu_sheng: Object.freeze({
    id: "wu_sheng",
    heroId: "guanyu",
    label: "青龙断岳",
    priority: 5,
    layers: [
      { kind: "noise", cue: "dash-whoosh", phase: 0.09, filterType: "bandpass", startFreq: 420, endFreq: 1650, q: 2.0, delay: 0.086, dur: 0.14, gain: 0.24, priority: 2 },
      { kind: "metal", cue: "blade-summon", phase: 0.29, baseFreq: 680, ratio: 2.76, delay: 0.278, dur: 0.16, gain: 0.26, priority: 3 },
      { kind: "noise", cue: "blade-swing", phase: 0.47, filterType: "bandpass", startFreq: 2100, endFreq: 360, q: 1.8, delay: 0.451, dur: 0.12, gain: 0.30, priority: 3 },
      { kind: "kick", cue: "heavy-impact", phase: 0.58, startFreq: 160, endFreq: 48, punchFreq: 220, delay: 0.557, dur: 0.19, gain: 0.50, saturate: true, priority: 5 },
      { kind: "transient", cue: "impact-crack", phase: 0.58, startFreq: 2800, endFreq: 750, delay: 0.557, dur: 0.048, gain: 0.38, priority: 5 },
      { kind: "tone", cue: "dragon-resonance", phase: 0.65, wave: "sawtooth", startFreq: 146, endFreq: 82, filterFreq: 520, delay: 0.624, dur: 0.24, gain: 0.24, saturate: true, priority: 2 }
    ]
  }),

  // 02. 张飞 · 咆哮：战鼓起势(0.04) → 冲锋虎吼(0.18) → 第 1 段蛇矛穿刺(0.38)；后续 2/3 段由真实 damage 事件精确同步触发（防嵌套反击偏移且严格 ≤ 6 实声部）
  pao_xiao: Object.freeze({
    id: "pao_xiao",
    heroId: "zhangfei",
    label: "虎啸震阵",
    priority: 5,
    layers: [
      { kind: "kick", cue: "war-drum", phase: 0.04, startFreq: 130, endFreq: 46, delay: 0.043, dur: 0.14, gain: 0.32, priority: 2 },
      { kind: "noise", cue: "tiger-roar", phase: 0.18, filterType: "bandpass", startFreq: 520, endFreq: 210, q: 3.2, delay: 0.194, dur: 0.22, gain: 0.30, saturate: true, priority: 3 },
      { kind: "kick", cue: "hit-1-body", hitIndex: 1, phase: 0.38, startFreq: 145, endFreq: 58, delay: 0.410, dur: 0.12, gain: 0.34, priority: 5 },
      { kind: "transient", cue: "hit-1", hitIndex: 1, phase: 0.38, startFreq: 2200, endFreq: 640, delay: 0.410, dur: 0.055, gain: 0.32, priority: 5 }
    ]
  }),

  // 03. 诸葛亮 · 火计：羽扇起风(0.06) → 八卦清音(0.24) → 阵法共鸣(0.40) → 烈焰流星主爆(0.60) → 余烬噼啪(0.76)
  huo_ji: Object.freeze({
    id: "huo_ji",
    heroId: "zhugeliang",
    label: "八阵玄机",
    priority: 5,
    layers: [
      { kind: "noise", cue: "fan-wind", phase: 0.06, filterType: "bandpass", startFreq: 1200, endFreq: 2400, q: 2.2, delay: 0.059, dur: 0.14, gain: 0.18, priority: 2 },
      { kind: "tone", cue: "bagua-chime-1", phase: 0.24, wave: "sine", startFreq: 523.25, endFreq: 659.25, delay: 0.235, dur: 0.18, gain: 0.22, priority: 3 },
      { kind: "tone", cue: "bagua-chime-2", phase: 0.38, wave: "triangle", startFreq: 783.99, endFreq: 1046.5, delay: 0.372, dur: 0.20, gain: 0.24, priority: 3 },
      { kind: "kick", cue: "inferno-boom", phase: 0.60, startFreq: 150, endFreq: 45, punchFreq: 190, delay: 0.588, dur: 0.22, gain: 0.46, saturate: true, priority: 5 },
      { kind: "noise", cue: "inferno-roar", phase: 0.60, filterType: "lowpass", startFreq: 2100, endFreq: 340, q: 1.5, delay: 0.588, dur: 0.30, gain: 0.36, priority: 5 },
      { kind: "transient", cue: "ember-crackle", phase: 0.76, startFreq: 3400, endFreq: 1100, delay: 0.745, dur: 0.09, gain: 0.20, priority: 1 }
    ]
  }),

  // 04. 典韦 · 强袭：暗红自损闷鼓(0.15) → 双铁戟交鸣(0.38) → 沉重砸地重击(0.60) → 碎岩落声(0.70)
  qiang_xi: Object.freeze({
    id: "qiang_xi",
    heroId: "dianwei",
    label: "双戟镇军",
    priority: 5,
    layers: [
      { kind: "kick", cue: "self-cost-pulse", phase: 0.15, startFreq: 112, endFreq: 52, delay: 0.138, dur: 0.12, gain: 0.32, priority: 3 },
      { kind: "metal", cue: "halberd-clash", phase: 0.38, baseFreq: 490, ratio: 2.58, delay: 0.350, dur: 0.14, gain: 0.26, priority: 3 },
      { kind: "noise", cue: "slam-whoosh", phase: 0.50, filterType: "bandpass", startFreq: 1400, endFreq: 280, q: 1.6, delay: 0.460, dur: 0.11, gain: 0.26, priority: 3 },
      { kind: "kick", cue: "halberd-slam", phase: 0.60, startFreq: 165, endFreq: 38, punchFreq: 215, delay: 0.552, dur: 0.22, gain: 0.52, saturate: true, priority: 5 },
      { kind: "transient", cue: "ground-shatter", phase: 0.60, startFreq: 2400, endFreq: 520, delay: 0.552, dur: 0.06, gain: 0.38, priority: 5 },
      { kind: "noise", cue: "debris-tail", phase: 0.70, filterType: "lowpass", startFreq: 980, endFreq: 190, q: 1.2, delay: 0.644, dur: 0.18, gain: 0.22, priority: 1 }
    ]
  }),

  // 05. 赵云 · 龙胆（仅自身，严禁爆炸受击音）：柔和聚气(0.04) → 银蓝龙吟左(0.16) → 银金龙吟右(0.30) → 双龙升腾和声(0.52) → 双龙昂首护盾晶鸣(0.76)
  long_dan: Object.freeze({
    id: "long_dan",
    heroId: "zhaoyun",
    label: "双龙护胆",
    priority: 5,
    layers: [
      { kind: "noise", cue: "mist-gather", phase: 0.04, filterType: "bandpass", startFreq: 600, endFreq: 1900, q: 2.4, delay: 0.042, dur: 0.14, gain: 0.16, priority: 1 },
      { kind: "tone", cue: "azure-dragon-rise", phase: 0.16, wave: "triangle", startFreq: 293.66, endFreq: 587.33, pan: -0.45, delay: 0.166, dur: 0.26, gain: 0.24, priority: 3 },
      { kind: "tone", cue: "gold-dragon-rise", phase: 0.30, wave: "sine", startFreq: 440.0, endFreq: 880.0, pan: 0.45, delay: 0.312, dur: 0.28, gain: 0.24, priority: 3 },
      { kind: "tone", cue: "twin-ascend", phase: 0.52, wave: "sawtooth", startFreq: 392.0, endFreq: 783.99, filterFreq: 1500, pan: -0.2, delay: 0.541, dur: 0.24, gain: 0.22, priority: 4 },
      { kind: "metal", cue: "dragon-scale-shield", phase: 0.76, baseFreq: 880.0, ratio: 1.5, pan: 0.15, delay: 0.790, dur: 0.24, gain: 0.28, priority: 5 },
      { kind: "tone", cue: "shield-chord", phase: 0.78, wave: "sine", startFreq: 1174.66, endFreq: 1318.51, delay: 0.811, dur: 0.20, gain: 0.22, priority: 4 }
    ]
  }),

  // 06. 周瑜 · 反间：火羽破风(0.10) → 清越凤鸣上扬(0.28) → 火焰冲击命中(0.61) → 暗紫封印尾音(0.76)
  fan_jian: Object.freeze({
    id: "fan_jian",
    heroId: "zhouyu",
    label: "赤壁火凤",
    priority: 4,
    layers: [
      { kind: "noise", cue: "feather-whoosh", phase: 0.10, filterType: "bandpass", startFreq: 950, endFreq: 2400, q: 2.2, delay: 0.084, dur: 0.16, gain: 0.22, priority: 2 },
      { kind: "tone", cue: "phoenix-cry", phase: 0.28, wave: "triangle", startFreq: 659.25, endFreq: 1244.5, delay: 0.235, dur: 0.22, gain: 0.26, priority: 4 },
      { kind: "kick", cue: "flame-hit", phase: 0.61, startFreq: 145, endFreq: 56, delay: 0.512, dur: 0.16, gain: 0.36, saturate: true, priority: 5 },
      { kind: "noise", cue: "flame-burst", phase: 0.61, filterType: "bandpass", startFreq: 1800, endFreq: 480, q: 1.8, delay: 0.512, dur: 0.18, gain: 0.28, priority: 4 },
      { kind: "tone", cue: "seal-debuff", phase: 0.76, wave: "sawtooth", startFreq: 340, endFreq: 155, filterFreq: 900, delay: 0.638, dur: 0.18, gain: 0.20, priority: 2 }
    ]
  }),

  // 07. 黄盖 · 苦肉：低沉战鼓(0.10) → 锁链绷紧(0.32) → 铁链崩裂爆发(0.52，连触自动升调)
  ku_rou: Object.freeze({
    id: "ku_rou",
    heroId: "huanggai",
    label: "断链烈心",
    priority: 4,
    layers: [
      { kind: "kick", cue: "heart-drum", phase: 0.10, startFreq: 120, endFreq: 52, delay: 0.062, dur: 0.11, gain: 0.34, priority: 3 },
      { kind: "metal", cue: "chain-strain", phase: 0.32, baseFreq: 560, ratio: 2.35, delay: 0.198, dur: 0.11, gain: 0.24, priority: 3 },
      { kind: "kick", cue: "chain-snap-body", phase: 0.52, startFreq: 150, endFreq: 58, delay: 0.322, dur: 0.14, gain: 0.38, saturate: true, priority: 5 },
      { kind: "transient", cue: "chain-snap", phase: 0.52, startFreq: 3200, endFreq: 850, delay: 0.322, dur: 0.055, gain: 0.32, priority: 5 },
      { kind: "tone", cue: "fury-rise", phase: 0.62, wave: "triangle", startFreq: 280, endFreq: 520, delay: 0.384, dur: 0.18, gain: 0.22, priority: 2 }
    ]
  }),

  // 08. 刘备 · 仁德：清风起势(0.08) → 宫商角春晖和弦(0.30/0.42) → 玉磬亮音祝福队友(0.60)
  ren_de: Object.freeze({
    id: "ren_de",
    heroId: "liubei",
    label: "仁德青莲",
    priority: 4,
    layers: [
      { kind: "tone", cue: "lotus-chord-1", phase: 0.12, wave: "sine", startFreq: 440.0, endFreq: 440.0, delay: 0.091, dur: 0.20, gain: 0.22, priority: 3 },
      { kind: "tone", cue: "lotus-chord-2", phase: 0.34, wave: "sine", startFreq: 554.37, endFreq: 659.25, delay: 0.258, dur: 0.22, gain: 0.22, priority: 3 },
      { kind: "metal", cue: "jade-chime", phase: 0.60, baseFreq: 880.0, ratio: 1.5, delay: 0.456, dur: 0.24, gain: 0.24, priority: 5 },
      { kind: "tone", cue: "petal-shimmer", phase: 0.72, wave: "triangle", startFreq: 1046.5, endFreq: 1318.5, delay: 0.547, dur: 0.18, gain: 0.18, priority: 2 }
    ]
  }),

  // 09. 郭嘉 · 遗计：竹简展开摩擦(0.08) → 冰蓝星音(0.28) → 护盾晶鸣(0.58) → 空灵回声(0.74)
  yi_ji: Object.freeze({
    id: "yi_ji",
    heroId: "guojia",
    label: "鬼谋星简",
    priority: 4,
    layers: [
      { kind: "noise", cue: "scroll-unfold", phase: 0.08, filterType: "highpass", startFreq: 1800, endFreq: 3200, q: 1.8, delay: 0.059, dur: 0.12, gain: 0.16, priority: 2 },
      { kind: "tone", cue: "star-hum", phase: 0.26, wave: "sine", startFreq: 261.63, endFreq: 220.0, delay: 0.192, dur: 0.30, gain: 0.24, priority: 3 },
      { kind: "metal", cue: "talisman-shield", phase: 0.58, baseFreq: 987.77, ratio: 1.49, delay: 0.429, dur: 0.24, gain: 0.24, priority: 5 },
      { kind: "tone", cue: "ethereal-tail", phase: 0.74, wave: "triangle", startFreq: 1174.66, endFreq: 1318.51, delay: 0.548, dur: 0.20, gain: 0.18, priority: 2 }
    ]
  }),

  // 10. 夏侯惇 · 刚烈：铁甲反震急起(0.06) → 逆向刀风(0.26) → 硬质重斩反击(0.48)
  gang_lie: Object.freeze({
    id: "gang_lie",
    heroId: "xiahoudun",
    label: "玄铁怒锋",
    priority: 5,
    layers: [
      { kind: "metal", cue: "mask-clang", phase: 0.06, baseFreq: 620, ratio: 2.65, delay: 0.036, dur: 0.10, gain: 0.24, priority: 3 },
      { kind: "noise", cue: "counter-whoosh", phase: 0.26, filterType: "bandpass", startFreq: 2400, endFreq: 560, q: 2.4, delay: 0.156, dur: 0.12, gain: 0.28, priority: 3 },
      { kind: "kick", cue: "counter-impact", phase: 0.48, startFreq: 160, endFreq: 50, punchFreq: 230, delay: 0.288, dur: 0.16, gain: 0.44, saturate: true, priority: 5 },
      { kind: "transient", cue: "counter-slash", phase: 0.48, startFreq: 2900, endFreq: 760, delay: 0.288, dur: 0.052, gain: 0.36, priority: 5 }
    ]
  }),

  // 11. 曹操 · 奸雄：帝王低鼓(0.06) → 旗面与倚天剑鸣(0.28) → 剑落镇压低频(0.58) → 能量回流(0.72)
  jian_xiong: Object.freeze({
    id: "jian_xiong",
    heroId: "caocao",
    label: "魏武倚天",
    priority: 4,
    layers: [
      { kind: "kick", cue: "imperial-drum", phase: 0.06, startFreq: 110, endFreq: 48, delay: 0.047, dur: 0.18, gain: 0.36, priority: 3 },
      { kind: "metal", cue: "yitian-ring", phase: 0.28, baseFreq: 520, ratio: 2.72, delay: 0.218, dur: 0.16, gain: 0.24, priority: 3 },
      { kind: "tone", cue: "imperial-horn", phase: 0.56, wave: "sawtooth", startFreq: 164.81, endFreq: 220.0, filterFreq: 760, delay: 0.437, dur: 0.24, gain: 0.28, saturate: true, priority: 5 },
      { kind: "tone", cue: "siphon-rise", phase: 0.72, wave: "triangle", startFreq: 293.66, endFreq: 440.0, delay: 0.562, dur: 0.20, gain: 0.22, priority: 3 }
    ]
  }),

  // 12. 孙权 · 制衡：江东潮水(0.06) → 天平金属轻响(0.32) → 平衡双辉和弦(0.64)
  zhi_heng: Object.freeze({
    id: "zhi_heng",
    heroId: "sunquan",
    label: "江东制衡",
    priority: 4,
    layers: [
      { kind: "noise", cue: "jiangdong-tide", phase: 0.06, filterType: "bandpass", startFreq: 340, endFreq: 1200, q: 1.5, delay: 0.046, dur: 0.24, gain: 0.24, priority: 2 },
      { kind: "metal", cue: "scale-balance", phase: 0.34, baseFreq: 740, ratio: 1.5, delay: 0.258, dur: 0.16, gain: 0.22, priority: 3 },
      { kind: "tone", cue: "balance-chord-a", phase: 0.64, wave: "triangle", startFreq: 392.0, endFreq: 587.33, delay: 0.486, dur: 0.24, gain: 0.26, priority: 5 },
      { kind: "tone", cue: "balance-chord-b", phase: 0.66, wave: "sine", startFreq: 587.33, endFreq: 880.0, delay: 0.502, dur: 0.24, gain: 0.24, priority: 4 }
    ]
  })
});

export const COMMON_SFX_PRESETS = Object.freeze({
  normal_attack: Object.freeze({
    id: "normal_attack",
    priority: 2,
    layers: [
      { kind: "noise", phase: 0.18, filterType: "bandpass", startFreq: 1500, endFreq: 480, q: 2.0, delay: 0.04, dur: 0.08, gain: 0.18, priority: 1 },
      { kind: "tone", phase: 0.22, wave: "triangle", startFreq: 320, endFreq: 135, delay: 0.05, dur: 0.08, gain: 0.16, priority: 1 }
    ]
  }),
  hit: Object.freeze({
    id: "hit",
    priority: 2,
    layers: [
      { kind: "kick", startFreq: 145, endFreq: 54, delay: 0, dur: 0.095, gain: 0.28, priority: 2 },
      { kind: "transient", startFreq: 2100, endFreq: 520, delay: 0, dur: 0.04, gain: 0.22, priority: 2 }
    ]
  }),
  hit_crisp: Object.freeze({
    id: "hit_crisp",
    priority: 2,
    layers: [
      { kind: "transient", cue: "hit-crisp", startFreq: 2600, endFreq: 850, delay: 0, dur: 0.036, gain: 0.20, priority: 2 }
    ]
  }),
  hit_heavy: Object.freeze({
    id: "hit_heavy",
    priority: 5,
    layers: [
      { kind: "kick", cue: "fallback-heavy-impact", startFreq: 160, endFreq: 48, delay: 0, dur: 0.18, gain: 0.46, saturate: true, priority: 5 },
      { kind: "transient", cue: "fallback-heavy-crack", startFreq: 2800, endFreq: 720, delay: 0, dur: 0.048, gain: 0.36, priority: 5 }
    ]
  }),
  pao_xiao_hit2: Object.freeze({
    id: "pao_xiao_hit2",
    priority: 5,
    layers: [
      { kind: "kick", cue: "hit-2-body", startFreq: 155, endFreq: 55, delay: 0, dur: 0.13, gain: 0.38, priority: 5 },
      { kind: "transient", cue: "hit-2", startFreq: 2500, endFreq: 720, delay: 0, dur: 0.055, gain: 0.34, priority: 5 }
    ]
  }),
  pao_xiao_hit3: Object.freeze({
    id: "pao_xiao_hit3",
    priority: 5,
    layers: [
      { kind: "kick", cue: "hit-3-finisher", startFreq: 175, endFreq: 44, punchFreq: 240, delay: 0, dur: 0.20, gain: 0.48, saturate: true, priority: 5 },
      { kind: "transient", cue: "hit-3-crack", startFreq: 3000, endFreq: 700, delay: 0, dur: 0.06, gain: 0.38, priority: 5 }
    ]
  }),
  self_cost: Object.freeze({
    id: "self_cost",
    priority: 2,
    layers: [
      { kind: "kick", startFreq: 108, endFreq: 52, delay: 0, dur: 0.10, gain: 0.24, priority: 2 }
    ]
  }),
  heal: Object.freeze({
    id: "heal",
    priority: 2,
    layers: [
      { kind: "tone", wave: "sine", startFreq: 523.25, endFreq: 659.25, delay: 0, dur: 0.12, gain: 0.18, priority: 2 },
      { kind: "tone", wave: "sine", startFreq: 659.25, endFreq: 783.99, delay: 0.08, dur: 0.16, gain: 0.18, priority: 2 }
    ]
  }),
  buff: Object.freeze({
    id: "buff",
    priority: 2,
    layers: [
      { kind: "tone", wave: "triangle", startFreq: 440, endFreq: 659.25, delay: 0, dur: 0.16, gain: 0.18, priority: 2 }
    ]
  }),
  debuff: Object.freeze({
    id: "debuff",
    priority: 2,
    layers: [
      { kind: "tone", wave: "sawtooth", startFreq: 380, endFreq: 180, delay: 0, dur: 0.18, gain: 0.16, filterFreq: 800, priority: 2 }
    ]
  }),
  reserve_enter: Object.freeze({
    id: "reserve_enter",
    priority: 4,
    layers: [
      { kind: "kick", startFreq: 120, endFreq: 54, delay: 0, dur: 0.14, gain: 0.34, priority: 4 },
      { kind: "tone", wave: "triangle", startFreq: 329.63, endFreq: 493.88, delay: 0.08, dur: 0.18, gain: 0.24, priority: 3 },
      { kind: "tone", wave: "triangle", startFreq: 493.88, endFreq: 659.25, delay: 0.18, dur: 0.24, gain: 0.24, priority: 3 }
    ]
  }),
  defeat: Object.freeze({
    id: "defeat",
    priority: 4,
    layers: [
      { kind: "tone", wave: "triangle", startFreq: 260, endFreq: 95, delay: 0, dur: 0.28, gain: 0.30, priority: 4 },
      { kind: "kick", startFreq: 120, endFreq: 42, delay: 0.04, dur: 0.30, gain: 0.34, priority: 4 }
    ]
  }),
  victory: Object.freeze({
    id: "victory",
    priority: 5,
    layers: [
      { kind: "tone", wave: "triangle", startFreq: 523.25, endFreq: 523.25, delay: 0, dur: 0.16, gain: 0.24, priority: 5 },
      { kind: "tone", wave: "triangle", startFreq: 659.25, endFreq: 659.25, delay: 0.12, dur: 0.16, gain: 0.24, priority: 5 },
      { kind: "tone", wave: "triangle", startFreq: 783.99, endFreq: 783.99, delay: 0.24, dur: 0.18, gain: 0.26, priority: 5 },
      { kind: "tone", wave: "sine", startFreq: 1046.5, endFreq: 1046.5, delay: 0.36, dur: 0.42, gain: 0.28, priority: 5 }
    ]
  }),
  battle_loss: Object.freeze({
    id: "battle_loss",
    priority: 5,
    layers: [
      { kind: "tone", wave: "triangle", startFreq: 392.0, endFreq: 349.23, delay: 0, dur: 0.22, gain: 0.24, priority: 5 },
      { kind: "tone", wave: "triangle", startFreq: 311.13, endFreq: 261.63, delay: 0.20, dur: 0.26, gain: 0.24, priority: 5 },
      { kind: "tone", wave: "sine", startFreq: 196.0, endFreq: 130.81, delay: 0.42, dur: 0.40, gain: 0.28, priority: 5 }
    ]
  }),
  battle_draw: Object.freeze({
    id: "battle_draw",
    priority: 5,
    layers: [
      { kind: "tone", wave: "sine", startFreq: 440, endFreq: 440, delay: 0, dur: 0.20, gain: 0.22, priority: 5 },
      { kind: "tone", wave: "sine", startFreq: 523.25, endFreq: 493.88, delay: 0.18, dur: 0.30, gain: 0.22, priority: 5 }
    ]
  })
});

function pitched(base, id, heroId, label, ratio) {
  const layers = base.layers.map(layer => {
    const copy = { ...layer };
    for (const key of ["startFreq", "endFreq", "baseFreq"]) {
      if (copy[key]) copy[key] = Math.round(copy[key] * ratio);
    }
    return copy;
  });
  return { ...base, id, heroId, label, layers };
}
const variants = {
  hu_zhao: pitched(SKILL_SFX_PRESETS.wu_sheng, "hu_zhao", "hejin", "虎诏", 0.92),
  mai_guan: pitched(SKILL_SFX_PRESETS.yi_ji, "mai_guan", "liuhong", "卖官", 1.31),
  feng_yi: pitched(SKILL_SFX_PRESETS.ren_de, "feng_yi", "hetaihou", "凤仪", 1.13),
  nong_quan: pitched(SKILL_SFX_PRESETS.jian_xiong, "nong_quan", "zhangrang", "弄权", 1.41),
  zhen_du: pitched(SKILL_SFX_PRESETS.gang_lie, "zhen_du", "liru", "鸩毒", 0.91),
  man_chong: pitched(SKILL_SFX_PRESETS.wu_sheng, "man_chong", "niufu", "蛮冲", 0.62),
  lie_fu: pitched(SKILL_SFX_PRESETS.wu_sheng, "lie_fu", "panfeng", "裂斧", 0.612),
  jun_ji: pitched(SKILL_SFX_PRESETS.zhi_heng, "jun_ji", "hanchief", "军纪", 0.703),
  an_min: pitched(SKILL_SFX_PRESETS.ren_de, "an_min", "liubian", "安民", 0.794),
  mi_zhao: pitched(SKILL_SFX_PRESETS.long_dan, "mi_zhao", "liuxie", "密诏", 0.885),
  du_ci: pitched(SKILL_SFX_PRESETS.gang_lie, "du_ci", "dongbai", "毒刺", 0.976),
  chou_mou: pitched(SKILL_SFX_PRESETS.jian_xiong, "chou_mou", "wangyun", "筹谋", 1.067),
  luan_ji: pitched(SKILL_SFX_PRESETS.huo_ji, "luan_ji", "yuanshao", "乱击", 1.158),
  luo_shen: pitched(SKILL_SFX_PRESETS.long_dan, "luo_shen", "zhenji", "洛神", 1.344),
  guo_se: pitched(SKILL_SFX_PRESETS.fan_jian, "guo_se", "daqiao", "国色", 1.413),
  tian_xiang: pitched(SKILL_SFX_PRESETS.gang_lie, "tian_xiang", "xiaoqiao", "天香", 1.491),
  li_jian: pitched(SKILL_SFX_PRESETS.fan_jian, "li_jian", "diaochan", "离间", 1.249),
  beng_huai: pitched(SKILL_SFX_PRESETS.zhi_heng, "beng_huai", "dongzhuo", "崩坏", 0.57),
  lei_ji: pitched(SKILL_SFX_PRESETS.gang_lie, "lei_ji", "zhangjiao", "雷击", 1.32),
  hu_fen: pitched(SKILL_SFX_PRESETS.wu_sheng, "hu_fen", "zhangliang", "虎奋", 0.69),
  di_fu: pitched(SKILL_SFX_PRESETS.jian_xiong, "di_fu", "zhangbao", "地缚符", 0.82),
  cheng_sheng: pitched(SKILL_SFX_PRESETS.wu_sheng, "cheng_sheng", "zhujun", "乘胜", 1.21),
  zhen_jun: pitched(SKILL_SFX_PRESETS.zhi_heng, "zhen_jun", "huangfusong", "镇军", 0.76),
  huang_tian_ling: pitched(SKILL_SFX_PRESETS.jian_xiong, "huang_tian_ling", "zhangmancheng", "黄天令", 1.24),
  po_zhen: pitched(SKILL_SFX_PRESETS.wu_sheng, "po_zhen", "yellowchief", "破阵", 0.8),
  jing_lue: pitched(SKILL_SFX_PRESETS.yi_ji, "jing_lue", "luzhi", "经略", 1.18)
};

export function getSkillSfxPreset(skillId) {
  if (Object.hasOwn(variants, skillId)) return variants[skillId];
  if (typeof skillId === "string" && Object.prototype.hasOwnProperty.call(SKILL_SFX_PRESETS, skillId)) {
    return SKILL_SFX_PRESETS[skillId];
  }
  return null;
}

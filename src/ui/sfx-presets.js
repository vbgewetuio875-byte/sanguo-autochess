// 12 武将技能专属 Web Audio 合成音效预设 + 通用战斗音效预设（零外部音频文件）

export const SKILL_SFX_PRESETS = Object.freeze({
  // 01. 关羽 · 武圣：低频聚气 + 金属破风 + 厚重金石斩击（破武时叠加高亢龙鸣）
  wu_sheng: Object.freeze({
    id: "wu_sheng",
    heroId: "guanyu",
    label: "青龙断岳",
    priority: 3,
    layers: [
      { kind: "tone", wave: "triangle", startFreq: 140, endFreq: 260, delay: 0, dur: 0.14, gain: 0.24 },
      { kind: "noise", filterType: "bandpass", startFreq: 1600, endFreq: 420, q: 2.2, delay: 0.1, dur: 0.16, gain: 0.3 },
      { kind: "tone", wave: "sawtooth", startFreq: 520, endFreq: 95, delay: 0.14, dur: 0.24, gain: 0.32, filterFreq: 1800 },
      { kind: "tone", wave: "sine", startFreq: 110, endFreq: 48, delay: 0.15, dur: 0.22, gain: 0.36 }
    ]
  }),

  // 02. 张飞 · 咆哮：低沉战鼓 + 粗犷怒吼滤波噪声 + 低频震荡冲击
  pao_xiao: Object.freeze({
    id: "pao_xiao",
    heroId: "zhangfei",
    label: "虎啸震阵",
    priority: 3,
    layers: [
      { kind: "tone", wave: "sine", startFreq: 125, endFreq: 42, delay: 0, dur: 0.18, gain: 0.42 },
      { kind: "noise", filterType: "bandpass", startFreq: 420, endFreq: 220, q: 3.5, delay: 0.04, dur: 0.26, gain: 0.34 },
      { kind: "tone", wave: "sawtooth", startFreq: 185, endFreq: 78, delay: 0.06, dur: 0.24, gain: 0.26, filterFreq: 680 }
    ]
  }),

  // 03. 诸葛亮 · 火计：清亮八卦钟音 + 五声音阶琶音 + 烈焰呼啸爆燃
  huo_ji: Object.freeze({
    id: "huo_ji",
    heroId: "zhugeliang",
    label: "八阵玄机",
    priority: 4,
    layers: [
      { kind: "tone", wave: "sine", startFreq: 523.25, endFreq: 523.25, delay: 0, dur: 0.16, gain: 0.2 },
      { kind: "tone", wave: "triangle", startFreq: 659.25, endFreq: 659.25, delay: 0.07, dur: 0.16, gain: 0.2 },
      { kind: "tone", wave: "sine", startFreq: 783.99, endFreq: 1046.5, delay: 0.14, dur: 0.2, gain: 0.22 },
      { kind: "noise", filterType: "lowpass", startFreq: 1800, endFreq: 380, q: 1.4, delay: 0.16, dur: 0.34, gain: 0.34 },
      { kind: "tone", wave: "sawtooth", startFreq: 220, endFreq: 64, delay: 0.18, dur: 0.28, gain: 0.24, filterFreq: 900 }
    ]
  }),

  // 04. 典韦 · 强袭：双重铁戟金属撞击 + 低频战鼓 + 沉重劈地
  qiang_xi: Object.freeze({
    id: "qiang_xi",
    heroId: "dianwei",
    label: "双戟镇军",
    priority: 3,
    layers: [
      { kind: "tone", wave: "square", startFreq: 340, endFreq: 110, delay: 0, dur: 0.1, gain: 0.22, filterFreq: 1100 },
      { kind: "tone", wave: "square", startFreq: 420, endFreq: 92, delay: 0.09, dur: 0.12, gain: 0.24, filterFreq: 1200 },
      { kind: "tone", wave: "sine", startFreq: 130, endFreq: 38, delay: 0.14, dur: 0.26, gain: 0.44 },
      { kind: "noise", filterType: "lowpass", startFreq: 950, endFreq: 180, q: 1.2, delay: 0.14, dur: 0.22, gain: 0.3 }
    ]
  }),

  // 05. 赵云 · 龙胆：清越银枪金属鸣响 + 快速上扬龙吟滑音 + 护盾清鸣
  long_dan: Object.freeze({
    id: "long_dan",
    heroId: "zhaoyun",
    label: "银龙穿阵",
    priority: 3,
    layers: [
      { kind: "tone", wave: "triangle", startFreq: 587.33, endFreq: 1174.66, delay: 0, dur: 0.16, gain: 0.24 },
      { kind: "tone", wave: "sine", startFreq: 880, endFreq: 1318.5, delay: 0.08, dur: 0.22, gain: 0.2 },
      { kind: "noise", filterType: "highpass", startFreq: 2400, endFreq: 4200, q: 1.8, delay: 0.04, dur: 0.12, gain: 0.15 }
    ]
  }),

  // 06. 周瑜 · 反间：诡谲滑音破风 + 滤波烈焰流火 + 爆燃弱化音
  fan_jian: Object.freeze({
    id: "fan_jian",
    heroId: "zhouyu",
    label: "赤壁流焰",
    priority: 3,
    layers: [
      { kind: "tone", wave: "triangle", startFreq: 740, endFreq: 440, delay: 0, dur: 0.18, gain: 0.22 },
      { kind: "noise", filterType: "bandpass", startFreq: 900, endFreq: 2100, q: 2.0, delay: 0.06, dur: 0.22, gain: 0.28 },
      { kind: "tone", wave: "sawtooth", startFreq: 310, endFreq: 135, delay: 0.18, dur: 0.2, gain: 0.24, filterFreq: 1200 }
    ]
  }),

  // 07. 黄盖 · 苦肉：双段心跳闷鼓 + 炽烈火花爆裂 + 战意升温（连触时可按 triggerIndex 升调）
  ku_rou: Object.freeze({
    id: "ku_rou",
    heroId: "huanggai",
    label: "赤胆烈心",
    priority: 3,
    layers: [
      { kind: "tone", wave: "sine", startFreq: 115, endFreq: 55, delay: 0, dur: 0.11, gain: 0.36 },
      { kind: "tone", wave: "sine", startFreq: 145, endFreq: 68, delay: 0.11, dur: 0.14, gain: 0.38 },
      { kind: "noise", filterType: "bandpass", startFreq: 1500, endFreq: 700, q: 2.4, delay: 0.12, dur: 0.18, gain: 0.24 },
      { kind: "tone", wave: "triangle", startFreq: 260, endFreq: 480, delay: 0.16, dur: 0.16, gain: 0.2 }
    ]
  }),

  // 08. 刘备 · 仁德：柔和上行宫商角三音 + 清亮铃音 + 温暖和声
  ren_de: Object.freeze({
    id: "ren_de",
    heroId: "liubei",
    label: "仁德春晖",
    priority: 3,
    layers: [
      { kind: "tone", wave: "sine", startFreq: 440, endFreq: 440, delay: 0, dur: 0.18, gain: 0.22 },
      { kind: "tone", wave: "sine", startFreq: 554.37, endFreq: 554.37, delay: 0.08, dur: 0.18, gain: 0.22 },
      { kind: "tone", wave: "triangle", startFreq: 659.25, endFreq: 880, delay: 0.16, dur: 0.26, gain: 0.22 }
    ]
  }),

  // 09. 郭嘉 · 遗计：低音玄秘悬浮和声 + 清脆星铃连响（阵亡必发时加重星陨余韵）
  yi_ji: Object.freeze({
    id: "yi_ji",
    heroId: "guojia",
    label: "鬼谋星落",
    priority: 4,
    layers: [
      { kind: "tone", wave: "sine", startFreq: 246.94, endFreq: 196.0, delay: 0, dur: 0.32, gain: 0.24 },
      { kind: "tone", wave: "sine", startFreq: 987.77, endFreq: 987.77, delay: 0.07, dur: 0.18, gain: 0.18 },
      { kind: "tone", wave: "triangle", startFreq: 1174.66, endFreq: 1318.51, delay: 0.15, dur: 0.24, gain: 0.18 }
    ]
  }),

  // 10. 夏侯惇 · 刚烈：铁甲弹反铿锵 + 低音摩擦 + 猩红寒刃下滑斩击
  gang_lie: Object.freeze({
    id: "gang_lie",
    heroId: "xiahoudun",
    label: "玄铁怒锋",
    priority: 3,
    layers: [
      { kind: "tone", wave: "square", startFreq: 680, endFreq: 210, delay: 0, dur: 0.11, gain: 0.24, filterFreq: 1600 },
      { kind: "noise", filterType: "bandpass", startFreq: 2200, endFreq: 650, q: 3.0, delay: 0.04, dur: 0.16, gain: 0.28 },
      { kind: "tone", wave: "sawtooth", startFreq: 390, endFreq: 98, delay: 0.08, dur: 0.18, gain: 0.28, filterFreq: 1400 }
    ]
  }),

  // 11. 曹操 · 奸雄：低沉帝王号角 + 庄重战鼓 + 威压双音和弦
  jian_xiong: Object.freeze({
    id: "jian_xiong",
    heroId: "caocao",
    label: "魏武号令",
    priority: 4,
    layers: [
      { kind: "tone", wave: "sawtooth", startFreq: 164.81, endFreq: 220.0, delay: 0, dur: 0.28, gain: 0.24, filterFreq: 760 },
      { kind: "tone", wave: "sawtooth", startFreq: 246.94, endFreq: 293.66, delay: 0.06, dur: 0.28, gain: 0.2, filterFreq: 860 },
      { kind: "tone", wave: "sine", startFreq: 98, endFreq: 52, delay: 0.02, dur: 0.24, gain: 0.36 }
    ]
  }),

  // 12. 孙权 · 制衡：滤波江潮浪声 + 明亮吴韵铜角 + 快速上行双辉和弦
  zhi_heng: Object.freeze({
    id: "zhi_heng",
    heroId: "sunquan",
    label: "江东雄风",
    priority: 4,
    layers: [
      { kind: "noise", filterType: "bandpass", startFreq: 350, endFreq: 1100, q: 1.5, delay: 0, dur: 0.26, gain: 0.22 },
      { kind: "tone", wave: "triangle", startFreq: 392.0, endFreq: 587.33, delay: 0.05, dur: 0.22, gain: 0.24 },
      { kind: "tone", wave: "sine", startFreq: 587.33, endFreq: 880.0, delay: 0.14, dur: 0.26, gain: 0.24 }
    ]
  })
});

export const COMMON_SFX_PRESETS = Object.freeze({
  normal_attack: Object.freeze({
    id: "normal_attack",
    priority: 1,
    layers: [
      { kind: "noise", filterType: "bandpass", startFreq: 1400, endFreq: 520, q: 2.0, delay: 0, dur: 0.08, gain: 0.18 },
      { kind: "tone", wave: "triangle", startFreq: 310, endFreq: 140, delay: 0.02, dur: 0.09, gain: 0.16 }
    ]
  }),
  hit: Object.freeze({
    id: "hit",
    priority: 1,
    layers: [
      { kind: "tone", wave: "sine", startFreq: 145, endFreq: 54, delay: 0, dur: 0.09, gain: 0.26 },
      { kind: "noise", filterType: "lowpass", startFreq: 900, endFreq: 260, q: 1.0, delay: 0, dur: 0.07, gain: 0.18 }
    ]
  }),
  heal: Object.freeze({
    id: "heal",
    priority: 2,
    layers: [
      { kind: "tone", wave: "sine", startFreq: 523.25, endFreq: 659.25, delay: 0, dur: 0.12, gain: 0.18 },
      { kind: "tone", wave: "sine", startFreq: 659.25, endFreq: 783.99, delay: 0.08, dur: 0.16, gain: 0.18 }
    ]
  }),
  buff: Object.freeze({
    id: "buff",
    priority: 2,
    layers: [
      { kind: "tone", wave: "triangle", startFreq: 440, endFreq: 659.25, delay: 0, dur: 0.16, gain: 0.18 }
    ]
  }),
  debuff: Object.freeze({
    id: "debuff",
    priority: 2,
    layers: [
      { kind: "tone", wave: "sawtooth", startFreq: 380, endFreq: 180, delay: 0, dur: 0.18, gain: 0.16, filterFreq: 800 }
    ]
  }),
  reserve_enter: Object.freeze({
    id: "reserve_enter",
    priority: 4,
    layers: [
      { kind: "tone", wave: "sine", startFreq: 110, endFreq: 55, delay: 0, dur: 0.14, gain: 0.34 },
      { kind: "tone", wave: "triangle", startFreq: 329.63, endFreq: 493.88, delay: 0.08, dur: 0.18, gain: 0.24 },
      { kind: "tone", wave: "triangle", startFreq: 493.88, endFreq: 659.25, delay: 0.18, dur: 0.24, gain: 0.24 }
    ]
  }),
  defeat: Object.freeze({
    id: "defeat",
    priority: 4,
    layers: [
      { kind: "tone", wave: "triangle", startFreq: 260, endFreq: 95, delay: 0, dur: 0.28, gain: 0.3 },
      { kind: "tone", wave: "sine", startFreq: 120, endFreq: 45, delay: 0.05, dur: 0.32, gain: 0.34 }
    ]
  }),
  victory: Object.freeze({
    id: "victory",
    priority: 5,
    layers: [
      { kind: "tone", wave: "triangle", startFreq: 523.25, endFreq: 523.25, delay: 0, dur: 0.16, gain: 0.24 },
      { kind: "tone", wave: "triangle", startFreq: 659.25, endFreq: 659.25, delay: 0.12, dur: 0.16, gain: 0.24 },
      { kind: "tone", wave: "triangle", startFreq: 783.99, endFreq: 783.99, delay: 0.24, dur: 0.18, gain: 0.26 },
      { kind: "tone", wave: "sine", startFreq: 1046.5, endFreq: 1046.5, delay: 0.36, dur: 0.42, gain: 0.28 }
    ]
  }),
  battle_loss: Object.freeze({
    id: "battle_loss",
    priority: 5,
    layers: [
      { kind: "tone", wave: "triangle", startFreq: 392.0, endFreq: 349.23, delay: 0, dur: 0.22, gain: 0.24 },
      { kind: "tone", wave: "triangle", startFreq: 311.13, endFreq: 261.63, delay: 0.2, dur: 0.26, gain: 0.24 },
      { kind: "tone", wave: "sine", startFreq: 196.0, endFreq: 130.81, delay: 0.42, dur: 0.4, gain: 0.28 }
    ]
  }),
  battle_draw: Object.freeze({
    id: "battle_draw",
    priority: 5,
    layers: [
      { kind: "tone", wave: "sine", startFreq: 440, endFreq: 440, delay: 0, dur: 0.2, gain: 0.22 },
      { kind: "tone", wave: "sine", startFreq: 523.25, endFreq: 493.88, delay: 0.18, dur: 0.3, gain: 0.22 }
    ]
  })
});

export function getSkillSfxPreset(skillId) {
  if (typeof skillId === "string" && Object.prototype.hasOwnProperty.call(SKILL_SFX_PRESETS, skillId)) {
    return SKILL_SFX_PRESETS[skillId];
  }
  return null;
}

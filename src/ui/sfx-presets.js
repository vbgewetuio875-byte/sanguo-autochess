import { HEROES } from "../core/heroes.js";
import { getSkillTimeline } from "./skill-timeline.js";

// 起势 / 引导 / 命中 / 尾韵。频率以 Hz 表示，琴、磬使用 D 宫五声音阶的音级序列。
const score = {
  duan_chang: ["胡笳 · 泣弦 · 弦断 · 寒风","qin 643","wind 512","chime 850","qin 410"],
  fang_zhu: ["诏书 · 铁索 · 禁锢 · 低钟","silk 495","blade 366","gong 172","dark 152"],
  ju_feng: ["盾响 · 挺枪 · 余振","wood 402","blade 375","gong 106"],
  po_lang: ["浪涌 · 刀击 · 水花","water 677","blade 406","water 500"],
  gu_shou: ["列盾 · 擂鼓 · 低鸣","wind 411","drum 122","gong 140"],
  an_le: ["笙歌 · 玉印 · 暖弦","qin 310","wood 612","qin 42"],
  shou_mian: ["扇风 · 玉阵 · 回音","silk 861","chime 631","qin 210"],
  wu_shuang: ["旋戟 · 重破 · 铁鸣","blade 538","drum 162","gong 211"],
  long_yin: ["长风 · 劈斩 · 刀鸣","wind 739","drum 158","blade 433"],
  tian_ming: ["星盘 · 暗流 · 古钟 · 星落","qin 520","wind 430","gong 123","chime 642"],
  tu_xi: ["铁骑 · 戟风 · 突阵 · 铮鸣","drum 136","wind 1190","blade 395","gong 165"],
  lian_ying: ["展卷 · 破空 · 火阵 · 燎原","silk 720","volley 740","drum 149","fire 810"],
  qi_xi: ["锦铃 · 浪涌 · 刀落 · 飞沫","chime 531","water 940","blade 511","water 860"],
  qi_cai: ["木鸢展翅 · 机簧 · 弩击 · 箭雨","wind 840","qin 314","wood 690","arrows 740"],
  wu_sheng: ["长刀破风 · 刀背金鸣 · 战鼓重斩 · 青铜余振", "wind 740", "blade 441", "drum 160", "gong 147"],
  pao_xiao: ["擂鼓 · 虎啸 · 地裂 · 低频震荡", "drum 128", "roar 380", "drum 149", "crunch 390"],
  huo_ji: ["羽扇 · 火球聚风 · 爆燃 · 余烬", "silk 880", "wind 470", "drum 132", "fire 680"],
  qiang_xi: ["短斧起势 · 斧刃破风 · 闷击 · 碎裂", "blade 264", "wind 510", "drum 124", "crunch 740"],
  long_dan: ["银枪三刺 · 双龙交错 · 枪尖寒芒 · 玉磬", "volley 1500", "blade 720", "blade 881", "chime 754"],
  fan_jian: ["拨弦 · 羽扇掠风 · 火浪 · 火星", "qin 024", "silk 660", "drum 175", "fire 1050"],
  ku_rou: ["锁链拖曳 · 短促吸气 · 鞭击 · 铁环回响", "blade 331", "wind 890", "drum 185", "blade 493"],
  ren_de: ["古琴上行 · 暖风 · 玉磬 · 弦音相和", "qin 0123", "silk 510", "chime 457", "qin 35"],
  yi_ji: ["风铃 · 冰雾 · 晶磬 · 冰晶散落", "chime 875", "water 1270", "chime 645", "water 920"],
  gang_lie: ["抽刃 · 回身破风 · 刀盾撞击 · 铁刃震鸣", "blade 390", "wind 1160", "drum 171", "blade 583"],
  jian_xiong: ["低钟 · 暗流 · 青铜鼎 · 倚天剑鸣", "gong 110", "wind 320", "gong 147", "blade 440"],
  zhi_heng: ["拨弦 · 清风 · 玉子落盘 · 金弦", "qin 31", "silk 970", "wood 930", "blade 587"],
  lei_ji: ["静电蓄积 · 电弧撕裂 · 雷霆重击 · 滚雷", "hiss 2100", "crack 3100", "drum 143", "rumble 185"],
  beng_huai: ["暗钟 · 铁骑咆哮 · 巨鼓 · 地动", "gong 92", "roar 240", "drum 114", "rumble 127"],
  luan_ji: ["绷弦齐射 · 密集箭雨 · 箭簇入木 · 远处落矢", "qin 3021", "volley 980", "wood 370", "arrows 525"],
  li_jian: ["轻纱 · 琵琶挑弦 · 双弦对答 · 丝带回旋", "silk 1350", "qin 532", "qin 746", "wind 610"],
  luo_shen: ["水流 · 琴弦涟漪 · 玉滴 · 下行清磬", "water 740", "qin 543", "chime 875", "water 1520"],
  guo_se: ["红绸 · 古筝扫弦 · 玉印落定 · 弦音收束", "silk 790", "qin 135", "wood 731", "qin 531"],
  tian_xiang: ["蝶翼 · 逆风 · 磬声反弹 · 桃花泛音", "silk 1650", "water 1170", "chime 572", "qin 42"],
  jing_lue: ["展卷 · 竹简落案 · 琴弦", "silk 820", "wood 515", "qin 32"],
  huang_tian_ling: ["号令聚风 · 法鼓 · 铜铃", "wind 580", "drum 147", "gong 294"],
  hu_fen: ["虎吼 · 拳震 · 碎石", "roar 441", "drum 137", "crunch 630"],
  di_fu: ["低吟 · 震土 · 沙砾", "dark 139", "drum 116", "crunch 290"],
  cheng_sheng: ["快马双风 · 冲阵 · 剑锋", "volley 880", "drum 172", "blade 605"],
  zhen_jun: ["鼓令 · 甲胄齐鸣 · 低钟", "drum 121", "blade 312", "gong 165"],
  hu_zhao: ["拔剑 · 军令重鼓 · 虎符相扣", "blade 488", "drum 154", "wood 760"],
  mai_guan: ["钱串 · 铜钱碰撞 · 碎玉", "qin 54", "blade 816", "chime 75"],
  feng_yi: ["暗弦 · 凤鸣玉磬 · 香雾", "dark 220", "chime 46", "silk 1040"],
  nong_quan: ["袖风 · 不协和暗弦 · 气声", "silk 580", "dark 196", "hiss 1260"],
  zhen_du: ["低音摩擦 · 毒液落盏 · 腐蚀嘶声", "dark 156", "wood 640", "hiss 1930"],
  man_chong: ["重骑破风 · 撞击 · 甲片", "wind 390", "drum 112", "blade 265"],
  an_min: ["暖风 · 古琴 · 玉铃", "silk 450", "qin 024", "chime 54"],
  mi_zhao: ["衣袖 · 印玺 · 密令低钟", "silk 1230", "wood 806", "gong 220"],
  du_ci: ["毒雾 · 针锋 · 暗弦", "hiss 1660", "blade 945", "dark 233"],
  chou_mou: ["古琴低拨 · 棋子 · 帷幕风", "qin 20", "wood 460", "silk 620"],
  lie_fu: ["短斧", "wind 645", "drum 138", "wood 310"],
  jun_ji: ["军鼓", "silk 670", "wood 390", "gong 196"],
  po_zhen: ["破阵", "wind 485", "drum 155", "blade 302"]
};

function arrange({id:heroId,skill,stars}) {
  const id = skill.id;
  const [label,...parts] = score[id];
  const { phases, durations } = getSkillTimeline(id);
  const hit = phases.impact;
  const epic = stars === 5;
  const end = epic ? Math.min(0.99, Math.max(0.73,durations[1]/1000)) : stars===4 ? 0.635 : 0.62;
  const times = epic ? [0.04,hit*0.54,hit,hit+0.035] : [0.05,hit,hit+0.025];
  const cues = {
    wu_sheng:["dash-whoosh","blade-summon","heavy-impact","dragon-resonance"],
    pao_xiao:["war-drum","tiger-roar","hit-1","ground-split"],
    long_dan:["azure-dragon-rise","gold-dragon-rise","dragon-scale-shield"],
    huo_ji:[,, "inferno-boom"], gang_lie:[,, "counter-impact"], yi_ji:[,, "talisman-shield"]
  };
  const layers = parts.map((part,i)=>{
    const [kind,value] = part.split(" ");
    const phase = times[i];
    const core = phase === hit;
    const dur = Math.max(.074,Math.min(end-phase*durations[1]/1000,
      kind==="drum" ? .165 : core ? .32 : phase<hit ? (hit-phase)*durations[1]/1000+.045 : .45));
    const layer = {kind,value,phase,dur,cue:cues[id]?.[i] || id+"-"+i, priority:core?5:phase<hit?3:2,
      pan:core ? 0 : i%2 ? .23 : -.23, gain:(core ? .39 : phase<hit ? .135 : .135)*(epic ? 1 : stars===4 ? .84 : .63)};
    if (core && ["qin","chime","blade","gong","dark"].includes(kind)) {
      layer.accent={kind:"wood",value:kind==="blade"?"1130":"690",phase,dur:.066,cue:id+"-strike",priority:3,gain:kind==="blade" ? .205 : .14};
    }
    if (id==="wu_sheng" && i===1) layer.accent={kind:"wind",value:"1250",phase:.47,dur:.115,cue:"blade-swing",gain:.22,priority:3};
    if (kind==="drum") layer.accent={kind:"hammer",value:id==="lei_ji"?"3800":"950",phase,dur:.067,
      cue:id==="wu_sheng"?"impact-crack":layer.cue+"-skin",priority:core?4:2,gain:layer.gain*.65};
    if (layer.accent && core) layer.accent.impact=true;
    return layer;
  });
  return [id,Object.freeze({id,heroId,label,priority:5,stars,layers})];
}
export const SKILL_SFX_PRESETS = Object.freeze(Object.fromEntries(HEROES.map(arrange)));
export function getSkillSfxPreset(id) {
  return typeof id==="string" && Object.hasOwn(SKILL_SFX_PRESETS,id) ? SKILL_SFX_PRESETS[id] : null;
}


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
      { kind: "tone", wave: "triangle", startFreq: 380, endFreq: 180, delay: 0, dur: 0.18, gain: 0.16, filterFreq: 800, priority: 2 }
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

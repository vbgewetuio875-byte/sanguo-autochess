// MVP-1.6 自动化测试套件（64 项独立断言：GEO-01..12 / TL-01..16 / LIFE-01..15 / SFX-01..16 / Canvas 12 技能多阶段渲染）

import {
  DEFAULT_PLAYER_FORMATION,
  HEROES,
  HERO_MAP,
  PRESET_ENEMY_FORMATION
} from "../src/core/heroes.js";
import { runBattle } from "../src/core/battle.js";
import {
  SKILL_IDS_12,
  SKILL_TIMELINES,
  getPhaseTimeMs,
  getScaledDurationMs,
  getSkillHitPhases,
  getSkillTimeline
} from "../src/ui/skill-timeline.js";
import {
  computeDashGeometry,
  computeKnockbackVector,
  sampleDashMotion,
  sampleKnockbackMotion,
  sampleStageShake
} from "../src/ui/skill-geometry.js";
import { createVfxEngine } from "../src/ui/vfx.js";
import { SKILL_SFX_PRESETS } from "../src/ui/sfx-presets.js";
import { createSfxEngine } from "../src/ui/sfx.js";
import {
  analyzeBattleEvents,
  createPresentationCoordinator
} from "../src/ui/presentation.js";
import { createBattlefieldView } from "../src/ui/battlefield.js";
import { createPlaybackController } from "../src/ui/playback.js";
import { assert, assertDeepEqual, assertEqual, test } from "./runner.js";

function createInstrumentCanvasContext() {
  const calls = [];
  let saveDepth = 0;
  let fillCount = 0;
  let strokeCount = 0;
  let closePathCount = 0;
  let nonFinite = 0;

  const checkNums = (...nums) => {
    for (const n of nums) {
      if (typeof n === "number" && !Number.isFinite(n)) nonFinite += 1;
    }
  };

  return {
    canvas: { width: 800, height: 400 },
    calls,
    getStats: () => ({ saveDepth, fillCount, strokeCount, closePathCount, nonFinite, totalCalls: calls.length }),
    reset() {
      calls.length = 0;
      saveDepth = 0;
      fillCount = 0;
      strokeCount = 0;
      closePathCount = 0;
      nonFinite = 0;
    },
    save() { saveDepth += 1; calls.push("save"); },
    restore() { saveDepth -= 1; calls.push("restore"); },
    clearRect(x, y, w, h) { checkNums(x, y, w, h); calls.push("clearRect"); },
    setTransform() {},
    translate(x, y) { checkNums(x, y); calls.push(`t:${Math.round(x)},${Math.round(y)}`); },
    rotate(a) { checkNums(a); calls.push(`r:${Math.round(a * 100)}`); },
    scale(x, y) { checkNums(x, y); },
    rect(x, y, w, h) { checkNums(x, y, w, h); },
    clip() { calls.push("clip"); },
    beginPath() { calls.push("beginPath"); },
    closePath() { closePathCount += 1; calls.push("closePath"); },
    moveTo(x, y) { checkNums(x, y); },
    lineTo(x, y) { checkNums(x, y); },
    quadraticCurveTo(a, b, c, d) { checkNums(a, b, c, d); },
    bezierCurveTo(a, b, c, d, e, f) { checkNums(a, b, c, d, e, f); },
    arc(x, y, r, s, e) { checkNums(x, y, r, s, e); },
    ellipse(x, y, rx, ry, rot, s, e) { checkNums(x, y, rx, ry, rot, s, e); },
    fillRect(x, y, w, h) { checkNums(x, y, w, h); fillCount += 1; calls.push("fillRect"); },
    strokeRect(x, y, w, h) { checkNums(x, y, w, h); strokeCount += 1; },
    stroke() { strokeCount += 1; calls.push("stroke"); },
    fill() { fillCount += 1; calls.push("fill"); },
    setLineDash() {},
    createLinearGradient(a, b, c, d) { checkNums(a, b, c, d); return { addColorStop() {} }; },
    createRadialGradient(a, b, c, d, e, f) { checkNums(a, b, c, d, e, f); return { addColorStop() {} }; }
  };
}

function createRichFakeAudioContext() {
  const stats = {
    oscillators: 0,
    bufferSources: 0,
    immediateStops: 0,
    scheduledStops: 0,
    startTimes: []
  };
  class FakeAudioContext {
    constructor() {
      this.state = "suspended";
      this.currentTime = 1.0;
      this.sampleRate = 44100;
      this.destination = {};
    }
    resume() { this.state = "running"; return Promise.resolve(); }
    close() { return Promise.resolve(); }
    createGain() {
      return {
        gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} },
        connect() {},
        disconnect() {}
      };
    }
    createDynamicsCompressor() { return { connect() {}, disconnect() {} }; }
    createWaveShaper() { return { curve: null, oversample: "none", connect() {}, disconnect() {} }; }
    createStereoPanner() { return { pan: { setValueAtTime() {} }, connect() {}, disconnect() {} }; }
    createBiquadFilter() {
      return { type: "lowpass", Q: { value: 1 }, frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {} };
    }
    createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
    createOscillator() {
      stats.oscillators += 1;
      return {
        type: "sine",
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        disconnect() {},
        start(t) { stats.startTimes.push(t); },
        stop(w) { if (w === undefined) stats.immediateStops += 1; else stats.scheduledStops += 1; }
      };
    }
    createBufferSource() {
      stats.bufferSources += 1;
      return {
        buffer: null,
        connect() {},
        disconnect() {},
        start(t) { stats.startTimes.push(t); },
        stop(w) { if (w === undefined) stats.immediateStops += 1; else stats.scheduledStops += 1; }
      };
    }
  }
  return { Ctor: FakeAudioContext, stats };
}

function createFakeTimers() {
  let seq = 0;
  let now = 0;
  const tasks = new Map();
  return {
    get activeCount() { return tasks.size; },
    setTimeout(fn, ms) {
      const id = ++seq;
      tasks.set(id, { fn, due: now + Math.max(0, ms) });
      return id;
    },
    clearTimeout(id) { tasks.delete(id); },
    advance(ms) {
      const targetNow = now + ms;
      while (true) {
        let nextId = null;
        let nextTask = null;
        for (const [id, t] of tasks.entries()) {
          if (t.due <= targetNow && (!nextTask || t.due < nextTask.due)) {
            nextId = id;
            nextTask = t;
          }
        }
        if (!nextTask) break;
        now = nextTask.due;
        tasks.delete(nextId);
        nextTask.fn();
      }
      now = targetNow;
    }
  };
}

// =========================================================================
// A. 动态位移与坐标测试（GEO-01 .. GEO-12）
// =========================================================================

test("MVP-1.6 位移几何[A组]", "[GEO-01] 左方冲向右方终点位于目标左侧且保留安全间距", () => {
  const geo = computeDashGeometry({
    start: { x: 160, y: 200 },
    target: { x: 760, y: 200 },
    actorBox: { width: 120, height: 112 },
    targetBox: { width: 120, height: 112 },
    stageBox: { width: 920, height: 420 },
    mode: "full-dash"
  });
  assert(geo.valid && geo.dx > 350, "左向右完整冲锋应产生明显正位移");
  assert(geo.end.x < 760 - 120, "驻停终点不得穿透目标画框");
  assertEqual(geo.facing, 1);
});

test("MVP-1.6 位移几何[A组]", "[GEO-02] 右方冲向左方方向严格镜像", () => {
  const geo = computeDashGeometry({
    start: { x: 760, y: 200 },
    target: { x: 160, y: 200 },
    actorBox: { width: 120, height: 112 },
    targetBox: { width: 120, height: 112 },
    stageBox: { width: 920, height: 420 },
    mode: "full-dash"
  });
  assert(geo.valid && geo.dx < -350, "右向左完整冲锋应产生对称负位移");
  assert(geo.end.x > 160 + 120, "驻停终点不得穿透左方目标");
  assertEqual(geo.facing, -1);
});

test("MVP-1.6 位移几何[A组]", "[GEO-03] 上下错位目标执行真实二维对角平移", () => {
  const geo = computeDashGeometry({
    start: { x: 160, y: 90 },
    target: { x: 740, y: 330 },
    actorBox: { width: 110, height: 100 },
    targetBox: { width: 110, height: 100 },
    stageBox: { width: 920, height: 440 },
    mode: "full-dash"
  });
  assert(geo.valid && geo.dx > 200 && geo.dy > 80, "跨行冲锋必须同时具备水平与垂直位移");
});

test("MVP-1.6 位移几何[A组]", "[GEO-04] 同行极近距离绝不穿透目标", () => {
  const geo = computeDashGeometry({
    start: { x: 200, y: 180 },
    target: { x: 260, y: 180 },
    actorBox: { width: 120, height: 110 },
    targetBox: { width: 120, height: 110 },
    stageBox: { width: 800, height: 400 },
    mode: "full-dash"
  });
  assertEqual(geo.travelDistance, 0, "间距已小于安全分离距离时冲锋距离必须收敛为 0");
});

test("MVP-1.6 位移几何[A组]", "[GEO-05] 零距离输入不产生 NaN 并安全降级", () => {
  const geo = computeDashGeometry({
    start: { x: 200, y: 200 },
    target: { x: 200, y: 200 },
    stageBox: { width: 800, height: 400 },
    mode: "full-dash"
  });
  assert(!geo.valid);
  assert(Number.isFinite(geo.dx) && Number.isFinite(geo.dy) && Number.isFinite(geo.end.x));
});

test("MVP-1.6 位移几何[A组]", "[GEO-06] 844×390 横屏全席位组合冲锋绝不越界", () => {
  const stageBox = { width: 810, height: 240 };
  const actorBox = { width: 66, height: 64 };
  const pSeats = [{ x: 46, y: 40 }, { x: 46, y: 116 }, { x: 46, y: 192 }];
  const eSeats = [{ x: 764, y: 40 }, { x: 764, y: 116 }, { x: 764, y: 192 }];
  for (const s of pSeats) {
    for (const t of eSeats) {
      const g = computeDashGeometry({ start: s, target: t, actorBox, targetBox: actorBox, stageBox, mode: "full-dash" });
      assert(g.end.x - actorBox.width / 2 >= 0 && g.end.x + actorBox.width / 2 <= stageBox.width);
      assert(g.end.y - actorBox.height / 2 >= 0 && g.end.y + actorBox.height / 2 <= stageBox.height);
    }
  }
});

test("MVP-1.6 位移几何[A组]", "[GEO-07] 1280×800 桌面全席位组合冲锋绝不越界", () => {
  const stageBox = { width: 860, height: 520 };
  const actorBox = { width: 132, height: 122 };
  const pSeats = [{ x: 140, y: 95 }, { x: 140, y: 260 }, { x: 140, y: 425 }];
  const eSeats = [{ x: 720, y: 95 }, { x: 720, y: 260 }, { x: 720, y: 425 }];
  for (const s of pSeats) {
    for (const t of eSeats) {
      const g = computeDashGeometry({ start: s, target: t, actorBox, targetBox: actorBox, stageBox, mode: "full-dash" });
      assert(g.end.x - actorBox.width / 2 >= 0 && g.end.x + actorBox.width / 2 <= stageBox.width);
      assert(g.end.y - actorBox.height / 2 >= 0 && g.end.y + actorBox.height / 2 <= stageBox.height);
    }
  }
});

test("MVP-1.6 位移几何[A组]", "[GEO-08] 目标缺失时自动降级为原地演出", () => {
  const geo = computeDashGeometry({ start: { x: 160, y: 200 }, target: null, stageBox: { width: 800, height: 400 }, mode: "full-dash" });
  assertEqual(geo.valid, false);
  assertEqual(geo.dx, 0);
});

test("MVP-1.6 位移几何[A组]", "[GEO-09] 画框尺寸变化后驻停安全距离动态重算", () => {
  const gDesktop = computeDashGeometry({
    start: { x: 140, y: 200 }, target: { x: 700, y: 200 },
    actorBox: { width: 132, height: 122 }, targetBox: { width: 132, height: 122 },
    stageBox: { width: 860, height: 440 }, mode: "full-dash"
  });
  const gMobile = computeDashGeometry({
    start: { x: 140, y: 200 }, target: { x: 700, y: 200 },
    actorBox: { width: 66, height: 64 }, targetBox: { width: 66, height: 64 },
    stageBox: { width: 860, height: 440 }, mode: "full-dash"
  });
  assert(gMobile.travelDistance > gDesktop.travelDistance, "较小画框应允许更近的安全驻停距离");
});

test("MVP-1.6 位移几何[A组]", "[GEO-10] 冲锋回位终点与击退/震屏结束帧精确归零", () => {
  const geo = computeDashGeometry({ start: { x: 140, y: 200 }, target: { x: 700, y: 200 }, stageBox: { width: 860, height: 440 }, mode: "full-dash" });
  const tl = getSkillTimeline("wu_sheng");
  const mid = sampleDashMotion(0.32, geo, tl);
  const end = sampleDashMotion(1.0, geo, tl);
  assert(mid.active && Math.abs(mid.x) > 100);
  assertEqual(end.x, 0);
  assertEqual(end.y, 0);
  assertEqual(end.active, false);

  const kbEnd = sampleKnockbackMotion(1.0, { dx: 12, dy: 0, distance: 12 });
  assertEqual(kbEnd.x, 0);
  const shEnd = sampleStageShake(1.0, "ultimate", { stageBox: { width: 800, height: 400 } });
  assertEqual(shEnd.x, 0);
});

test("MVP-1.6 位移几何[A组]", "[GEO-11] 反击位移与方向性击退严格指向实际来源/目标方向", () => {
  const counter = computeDashGeometry({
    start: { x: 700, y: 280 }, target: { x: 140, y: 120 },
    stageBox: { width: 860, height: 440 }, mode: "short-counter"
  });
  assert(counter.dx < 0 && counter.dy < 0, "右下方刚烈反击左上方攻击者应朝左上突进");
  const kbLeft = computeKnockbackVector({ source: { x: 700, y: 200 }, target: { x: 160, y: 200 }, stageBox: { width: 860, height: 440 }, intensity: "heavy" });
  const kbRight = computeKnockbackVector({ source: { x: 160, y: 200 }, target: { x: 700, y: 200 }, stageBox: { width: 860, height: 440 }, intensity: "heavy" });
  assert(kbLeft.dx < 0 && kbRight.dx > 0, "左右受击击退方向必须相反，严禁固定向右抖动");
});

test("MVP-1.6 位移几何[A组]", "[GEO-12] 普攻轻突进距离受预算上限约束", () => {
  const actorBox = { width: 120, height: 110 };
  const lunge = computeDashGeometry({
    start: { x: 140, y: 200 }, target: { x: 760, y: 200 },
    actorBox, targetBox: actorBox, stageBox: { width: 900, height: 440 }, mode: "light-lunge"
  });
  assert(lunge.travelDistance > 0 && lunge.travelDistance <= actorBox.width * 0.31, "普攻轻突进不得超过自身画框宽度 30%");
});

// =========================================================================
// B. 演出时间轴与只读事件关联测试（TL-01 .. TL-16）
// =========================================================================

test("MVP-1.6 时间轴[B组]", "[TL-01] 12 武将技能全部具备有效时间轴配置", () => {
  assertEqual(SKILL_IDS_12.length, 12);
  for (const id of SKILL_IDS_12) {
    const tl = getSkillTimeline(id);
    assert(Boolean(tl) && tl.durations[1] >= 500, `${id} 必须拥有有效时间轴`);
  }
});

test("MVP-1.6 时间轴[B组]", "[TL-02] 所有标准化拍点严格位于 0~1 且单调合法", () => {
  for (const tl of Object.values(SKILL_TIMELINES)) {
    for (const [k, v] of Object.entries(tl.phases)) {
      assert(typeof v === "number" && v >= 0 && v <= 1, `${tl.id}.${k} 超出 0~1 范围`);
    }
  }
});

test("MVP-1.6 时间轴[B组]", "[TL-03] 1×/2×/4× 时长严格按配置递减生效", () => {
  for (const id of SKILL_IDS_12) {
    const d1 = getScaledDurationMs(id, 1);
    const d2 = getScaledDurationMs(id, 2);
    const d4 = getScaledDurationMs(id, 4);
    assert(d1 > d2 && d2 > d4 && d4 >= 180, `${id} 倍速时长须严格递减且保底可读`);
  }
});

test("MVP-1.6 时间轴[B组]", "[TL-04] 武圣视觉命中拍点与重击音效拍点误差 <= 1ms", () => {
  const tl = getSkillTimeline("wu_sheng");
  const impactCue = SKILL_SFX_PRESETS.wu_sheng.layers.find((l) => l.cue === "heavy-impact");
  assert(Boolean(impactCue), "武圣必须存在 heavy-impact 拍点");
  const vfxMs = getPhaseTimeMs("wu_sheng", "impact", 1);
  const sfxMs = getPhaseTimeMs("wu_sheng", impactCue.phase, 1);
  assert(Math.abs(vfxMs - sfxMs) <= 1, `武圣音画命中差 ${Math.abs(vfxMs - sfxMs)}ms 超标`);
});

test("MVP-1.6 时间轴[B组]", "[TL-05] 龙胆双龙护盾拍点与晶鸣共鸣音误差 <= 1ms", () => {
  const shieldCue = SKILL_SFX_PRESETS.long_dan.layers.find((l) => l.cue === "dragon-scale-shield");
  assert(Boolean(shieldCue), "龙胆必须存在护盾共鸣音");
  const vfxMs = getPhaseTimeMs("long_dan", "impact", 1);
  const sfxMs = getPhaseTimeMs("long_dan", shieldCue.phase, 1);
  assert(Math.abs(vfxMs - sfxMs) <= 1);
});

test("MVP-1.6 时间轴[B组]", "[TL-06] 张飞同一次三段咆哮仅触发一次完整冲锋", () => {
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "pao_xiao", skillName: "咆哮", skillType: "attack", totalHits: 3 },
    { type: "attack_action", round: 1, actorId: "p0", targetId: "e0", source: "attack", actionName: "咆哮" },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "咆哮", hitIndex: 1, totalHits: 3 },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "咆哮", hitIndex: 2, totalHits: 3 },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "咆哮", hitIndex: 3, totalHits: 3 }
  ];
  const res = analyzeBattleEvents(events);
  const plan = res.plansByTrigger.get(0);
  assertEqual(plan.actualHits, 3);
  assertEqual(res.plansByTrigger.size, 1, "三段伤害应归属同一次咆哮冲锋计划");
});

test("MVP-1.6 时间轴[B组]", "[TL-07] 张飞提前击杀目标时绝不补造不存在的后续命中", () => {
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "pao_xiao", skillName: "咆哮", skillType: "attack", totalHits: 3 },
    { type: "attack_action", round: 1, actorId: "p0", targetId: "e0", source: "attack", actionName: "咆哮" },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "咆哮", hitIndex: 1, totalHits: 3 },
    { type: "unit_defeated", round: 1, unitId: "e0" }
  ];
  const res = analyzeBattleEvents(events);
  assertEqual(res.plansByTrigger.get(0).actualHits, 1);
  assertEqual(getSkillHitPhases("pao_xiao", 1).length, 1);
});

test("MVP-1.6 时间轴[B组]", "[TL-08] 火计多目标群攻共享一次主爆发音且不重复主重击", () => {
  const fake = createRichFakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p1", targetId: "e0", skillId: "huo_ji", skillName: "火计", skillType: "attack", isAoe: true },
    { type: "attack_action", round: 1, actorId: "p1", targetId: "e0", source: "attack", actionName: "火计" },
    { type: "damage", round: 1, actorId: "p1", targetId: "e0", source: "attack", skillName: "火计", amount: 120 },
    { type: "damage", round: 1, actorId: "p1", targetId: "e1", source: "attack", skillName: "火计", amount: 110 },
    { type: "damage", round: 1, actorId: "p1", targetId: "e2", source: "attack", skillName: "火计", amount: 105 }
  ];
  coord.prepareBattle(events);
  events.forEach((ev, idx) => coord.handleEvent(ev, 1, { eventIndex: idx }));
  const booms = sfx.getState().recentCues.filter((c) => c.cue === "inferno-boom");
  assertEqual(booms.length, 1, "火计三目标仅允许一次主爆音");
  sfx.destroy();
});

test("MVP-1.6 时间轴[B组]", "[TL-09] 典韦强袭准确区分自损事件与敌方命中伤害", () => {
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "qiang_xi", skillName: "强袭", skillType: "attack" },
    { type: "self_cost", round: 1, unitId: "p0", skillName: "强袭", amount: 40 },
    { type: "attack_action", round: 1, actorId: "p0", targetId: "e0", source: "attack", actionName: "强袭" },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "强袭", amount: 220 }
  ];
  const res = analyzeBattleEvents(events);
  const plan = res.plansByTrigger.get(0);
  assertEqual(plan.selfCostIndex, 1);
  assertDeepEqual(plan.damageIndexes, [3]);
});

test("MVP-1.6 时间轴[B组]", "[TL-10] 黄盖苦肉连续三次触发各自独立关联处理", () => {
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "p0", skillId: "ku_rou", skillName: "苦肉", skillType: "control", triggerIndex: 1 },
    { type: "self_cost", round: 1, unitId: "p0", skillName: "苦肉", amount: 30 },
    { type: "status_apply", round: 1, actorId: "p0", targetId: "p0", skillName: "苦肉", field: "nextDealBonus" },
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "p0", skillId: "ku_rou", skillName: "苦肉", skillType: "control", triggerIndex: 2, isChain: true },
    { type: "self_cost", round: 1, unitId: "p0", skillName: "苦肉", amount: 30 },
    { type: "status_apply", round: 1, actorId: "p0", targetId: "p0", skillName: "苦肉", field: "nextDealBonus" },
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "p0", skillId: "ku_rou", skillName: "苦肉", skillType: "control", triggerIndex: 3, isChain: true },
    { type: "self_cost", round: 1, unitId: "p0", skillName: "苦肉", amount: 30 },
    { type: "status_apply", round: 1, actorId: "p0", targetId: "p0", skillName: "苦肉", field: "nextDealBonus" }
  ];
  const res = analyzeBattleEvents(events);
  assertEqual(res.plansByTrigger.size, 3, "三次苦肉连触必须拥有 3 个独立关联计划");
});

test("MVP-1.6 时间轴[B组]", "[TL-11] 夏侯惇刚烈反击绝不被原攻击技能去重机制吞并", () => {
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "wu_sheng", skillName: "武圣", skillType: "attack" },
    { type: "attack_action", round: 1, actorId: "p0", targetId: "e0", source: "attack", actionName: "武圣" },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "武圣", amount: 210 },
    { type: "skill_trigger", round: 1, actorId: "e0", targetId: "p0", skillId: "gang_lie", skillName: "刚烈", skillType: "counter" },
    { type: "damage", round: 1, actorId: "e0", targetId: "p0", source: "counter", skillName: "刚烈", amount: 95 }
  ];
  const res = analyzeBattleEvents(events);
  assertEqual(res.damageOwner.get(2).skillId, "wu_sheng");
  assertEqual(res.damageOwner.get(4).skillId, "gang_lie", "刚烈反击伤害必须独立归属刚烈");
});

test("MVP-1.6 时间轴[B组]", "[TL-12] 郭嘉阵亡遗计仍能读取最后有效战场锚点坐标", () => {
  if (typeof document === "undefined") return;
  const stage = document.createElement("div");
  stage.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 400 });
  const bf = createBattlefieldView(stage, { basePath: "../" });
  const sample = runBattle({ playerFormation: DEFAULT_PLAYER_FORMATION, enemyFormation: PRESET_ENEMY_FORMATION, seed: 20261212, heroMap: HERO_MAP });
  bf.applyEvent(sample.events[0], 1);
  const frame = stage.querySelector('[data-unit-id="player-starter-2"] .hero-portrait-frame');
  frame.getBoundingClientRect = () => ({ left: 80, top: 260, width: 120, height: 112 });
  const before = bf.getUnitCenter("player-starter-2");
  assert(Boolean(before));
  bf.applyEvent({ type: "unit_defeated", round: 2, unitId: "player-starter-2", unitName: "郭嘉" }, 1);
  const after = bf.getUnitCenter("player-starter-2");
  assertDeepEqual(after, before, "阵亡后锚点坐标快照仍须有效");
});

test("MVP-1.6 时间轴[B组]", "[TL-13] 孙权制衡替补入场被动事件仅触发一次不重复", () => {
  const sample = runBattle({ playerFormation: DEFAULT_PLAYER_FORMATION, enemyFormation: PRESET_ENEMY_FORMATION, seed: 20261212, heroMap: HERO_MAP });
  const zhiHengEvents = sample.events.filter((e) => e.type === "passive_apply" && e.skillId === "zhi_heng");
  const seenUnits = new Set(zhiHengEvents.map((e) => e.unitId));
  assertEqual(zhiHengEvents.length, seenUnits.size, "同一单位制衡被动仅允许触发一次");
});

test("MVP-1.6 时间轴[B组]", "[TL-14] 武圣单次命中主重击仅消费一次（不重复播音）", () => {
  const fake = createRichFakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "wu_sheng", skillName: "武圣", skillType: "attack" },
    { type: "attack_action", round: 1, actorId: "p0", targetId: "e0", source: "attack", actionName: "武圣" },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "武圣", amount: 220 }
  ];
  coord.prepareBattle(events);
  const oscBefore = fake.stats.oscillators;
  coord.handleEvent(events[0], 1, { eventIndex: 0 });
  const oscAfterTrigger = fake.stats.oscillators;
  coord.handleEvent(events[1], 1, { eventIndex: 1 });
  coord.handleEvent(events[2], 1, { eventIndex: 2 });
  assert(oscAfterTrigger > oscBefore, "skill_trigger 应调度武圣多拍音效");
  assertEqual(fake.stats.oscillators, oscAfterTrigger, "已关联武圣 damage 绝不得重复播放主重击");
  sfx.destroy();
});

test("MVP-1.6 时间轴[B组]", "[TL-15] 演出中途切换倍速保持进度推进且不重复消费命中", () => {
  const fakeCtx = createInstrumentCanvasContext();
  const vfx = createVfxEngine({
    stageEl: { getBoundingClientRect: () => ({ width: 800, height: 400 }) },
    canvas: { width: 800, height: 400, getContext: () => fakeCtx },
    reducedMotion: false,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {}
  });
  vfx.init();
  vfx.playSkill("wu_sheng", { from: { x: 140, y: 200 }, targets: [{ x: 640, y: 200 }] });
  vfx.step(0.25);
  vfx.setSpeed(4);
  vfx.step(0.15);
  vfx.step(0.25);
  assertEqual(vfx.getDebugState().activeEffects, 0, "中途切 4× 后应平滑完成并清空而非重置重播");
  vfx.destroy();
});

test("MVP-1.6 时间轴[B组]", "[TL-16] 完整黄金战斗事件流 #20261212 逐字段一致且源事件未被篡改", () => {
  const r1 = runBattle({ playerFormation: DEFAULT_PLAYER_FORMATION, enemyFormation: PRESET_ENEMY_FORMATION, seed: 20261212, heroMap: HERO_MAP });
  const snapshotBefore = JSON.stringify(r1.events);
  const analysis = analyzeBattleEvents(r1.events);
  assert(analysis.plansByTrigger.size > 0);
  assertEqual(r1.winner, "enemy");
  assertEqual(r1.rounds, 13);
  assertEqual(r1.events.length, 431);
  assertEqual(JSON.stringify(r1.events), snapshotBefore, "只读事件关联绝不得篡改任何核心事件字段");
});

// =========================================================================
// C. 暂停、重播与生命周期清理测试（LIFE-01 .. LIFE-15）
// =========================================================================

function createLifecycleRig({ initiallyHidden = false } = {}) {
  let pageHidden = initiallyHidden;
  const timers = createFakeTimers();
  const stage = document.createElement("div");
  stage.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 400 });
  const controlsEl = document.createElement("div");
  const logEl = document.createElement("div");
  const fakeCtx = createInstrumentCanvasContext();
  const fakeAudio = createRichFakeAudioContext();
  const bf = createBattlefieldView(stage, { basePath: "../", reducedMotion: false });
  const vfx = createVfxEngine({
    stageEl: stage,
    canvas: { width: 800, height: 400, getContext: () => fakeCtx },
    reducedMotion: false,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {}
  });
  vfx.init();
  const sfx = createSfxEngine({ AudioContextCtor: fakeAudio.Ctor, storage: null });
  const coord = createPresentationCoordinator({ battlefieldView: bf, vfx, sfx });
  const pb = createPlaybackController({
    controlsEl,
    logEl,
    battlefieldView: bf,
    presentation: coord,
    sfx,
    onBackToFormation() {},
    isPageHidden: () => pageHidden,
    timers
  });
  const battle = runBattle({ playerFormation: DEFAULT_PLAYER_FORMATION, enemyFormation: PRESET_ENEMY_FORMATION, seed: 20261212, heroMap: HERO_MAP });
  return {
    stage, bf, vfx, sfx, coord, pb, battle, timers,
    setHidden(v) { pageHidden = Boolean(v); pb.setHiddenPaused(pageHidden); }
  };
}

test("MVP-1.6 生命周期[C组]", "[LIFE-01] 冲锋途中手动暂停后武将位移立即归零", () => {
  if (typeof document === "undefined") return;
  const rig = createLifecycleRig();
  rig.pb.loadBattle(rig.battle, true);
  rig.bf.setActorMotion("player-starter-0", { x: 220, y: 12, scaleX: 1.05, scaleY: 1.05, rotation: 3, active: true });
  assertEqual(rig.bf.getMotionDebugState().activeDashCount, 1);
  rig.pb.pause("manual");
  assertEqual(rig.bf.getMotionDebugState().activeDashCount, 0, "手动暂停后冲锋位移必须归零");
  rig.pb.stop(); rig.vfx.destroy(); rig.sfx.destroy();
});

test("MVP-1.6 生命周期[C组]", "[LIFE-02] 举刀过程中查看详情后位移归零且音频停止", () => {
  if (typeof document === "undefined") return;
  const rig = createLifecycleRig();
  rig.pb.loadBattle(rig.battle, true);
  rig.bf.setActorMotion("player-starter-0", { x: 260, y: 0, scaleX: 1.08, scaleY: 1.08, rotation: -4, active: true });
  rig.sfx.playSkill("wu_sheng");
  rig.pb.pauseForInspect();
  assertEqual(rig.bf.getMotionDebugState().activeDashCount, 0);
  assertEqual(rig.sfx.getState().activeVoices, 0);
  rig.pb.stop(); rig.vfx.destroy(); rig.sfx.destroy();
});

test("MVP-1.6 生命周期[C组]", "[LIFE-03] 命中停顿期间切后台立即归零位移并停音", () => {
  if (typeof document === "undefined") return;
  const rig = createLifecycleRig();
  rig.pb.loadBattle(rig.battle, true);
  rig.bf.setActorMotion("player-starter-0", { x: 280, y: 0, scaleX: 1.09, scaleY: 1.09, rotation: 7, active: true });
  rig.setHidden(true);
  assertEqual(rig.bf.getMotionDebugState().activeDashCount, 0);
  assertEqual(rig.vfx.getDebugState().paused, true);
  assertEqual(rig.sfx.getState().activeVoices, 0);
  rig.pb.stop(); rig.vfx.destroy(); rig.sfx.destroy();
});

test("MVP-1.6 生命周期[C组]", "[LIFE-04] 回位阶段重播彻底清零并创建新表现会话", () => {
  if (typeof document === "undefined") return;
  const rig = createLifecycleRig();
  rig.pb.loadBattle(rig.battle, true);
  const s1 = rig.coord.getState().sessionId;
  rig.bf.setActorMotion("player-starter-0", { x: 110, y: 0, scaleX: 1.02, scaleY: 1.02, rotation: -2, active: true });
  rig.pb.replay();
  assert(rig.coord.getState().sessionId > s1, "重播必须生成新会话 ID");
  assertEqual(rig.bf.getMotionDebugState().activeDashCount, 0);
  rig.pb.stop(); rig.vfx.destroy(); rig.sfx.destroy();
});

test("MVP-1.6 生命周期[C组]", "[LIFE-05] 双龙盘旋中点击返回彻底清空特效、位移与声部", () => {
  if (typeof document === "undefined") return;
  const rig = createLifecycleRig();
  rig.pb.loadBattle(rig.battle, true);
  rig.vfx.playSkill("long_dan", { from: { x: 120, y: 200 }, targets: [{ x: 120, y: 200 }] });
  rig.sfx.playSkill("long_dan");
  rig.pb.stop();
  assertEqual(rig.vfx.getDebugState().activeEffects, 0);
  assertEqual(rig.sfx.getState().activeVoices, 0);
  assertEqual(rig.bf.getMotionDebugState().activeDashCount, 0);
  rig.vfx.destroy(); rig.sfx.destroy();
});

test("MVP-1.6 生命周期[C组]", "[LIFE-06] 连续调用 clearEffects() 严格幂等不抛错", () => {
  if (typeof document === "undefined") return;
  const rig = createLifecycleRig();
  rig.pb.loadBattle(rig.battle, false);
  for (let i = 0; i < 5; i += 1) {
    rig.bf.clearEffects();
    rig.coord.clear();
  }
  assertEqual(rig.bf.getMotionDebugState().activeDashCount, 0);
  rig.vfx.destroy(); rig.sfx.destroy();
});

test("MVP-1.6 生命周期[C组]", "[LIFE-07] 手动暂停与详情暂停叠加不误恢复", () => {
  if (typeof document === "undefined") return;
  const rig = createLifecycleRig();
  rig.pb.loadBattle(rig.battle, true);
  rig.pb.pause("manual");
  rig.pb.pauseForInspect();
  rig.pb.resumeFromInspect();
  assertEqual(rig.pb.getState().status, "paused");
  rig.pb.stop(); rig.vfx.destroy(); rig.sfx.destroy();
});

test("MVP-1.6 生命周期[C组]", "[LIFE-08] 手动暂停与后台暂停叠加不误恢复", () => {
  if (typeof document === "undefined") return;
  const rig = createLifecycleRig();
  rig.pb.loadBattle(rig.battle, true);
  rig.pb.pause("manual");
  rig.setHidden(true);
  rig.setHidden(false);
  assertEqual(rig.pb.getState().status, "paused");
  rig.pb.stop(); rig.vfx.destroy(); rig.sfx.destroy();
});

test("MVP-1.6 生命周期[C组]", "[LIFE-09] 详情与后台暂停叠加按各自解除条件保持暂停", () => {
  if (typeof document === "undefined") return;
  const rig = createLifecycleRig();
  rig.pb.loadBattle(rig.battle, true);
  rig.pb.pauseForInspect();
  rig.setHidden(true);
  rig.setHidden(false);
  assertEqual(rig.pb.getState().status, "paused");
  rig.pb.resumeFromInspect();
  assertEqual(rig.pb.getState().status, "playing");
  rig.pb.stop(); rig.vfx.destroy(); rig.sfx.destroy();
});

test("MVP-1.6 生命周期[C组]", "[LIFE-10] 三种暂停原因（manual+inspect+hidden）同时存在严格受保护", () => {
  if (typeof document === "undefined") return;
  const rig = createLifecycleRig();
  rig.pb.loadBattle(rig.battle, true);
  rig.pb.pause("manual");
  rig.pb.pauseForInspect();
  rig.setHidden(true);
  assertEqual(rig.pb.getState().pauseReasons.length, 3);
  rig.pb.resume("manual");
  assertEqual(rig.pb.getState().status, "paused");
  rig.pb.resumeFromInspect();
  assertEqual(rig.pb.getState().status, "paused");
  rig.setHidden(false);
  assertEqual(rig.pb.getState().status, "playing");
  rig.pb.stop(); rig.vfx.destroy(); rig.sfx.destroy();
});

test("MVP-1.6 生命周期[C组]", "[LIFE-11] 替补入场绝不继承阵亡前任的位移状态", () => {
  if (typeof document === "undefined") return;
  const rig = createLifecycleRig();
  rig.pb.loadBattle(rig.battle, false);
  const reserveEv = rig.battle.events.find((e) => e.type === "reserve_enter");
  assert(Boolean(reserveEv));
  rig.bf.setActorMotion(reserveEv.defeatedUnitId, { x: 150, y: 10, scaleX: 1.05, scaleY: 1.05, rotation: 3, active: true });
  rig.bf.applyEvent(reserveEv, 1);
  assertEqual(rig.bf.getMotionDebugState().activeDashCount, 0);
  const newFrame = rig.stage.querySelector(`[data-unit-id="${reserveEv.unit.id}"] .hero-portrait-frame`);
  assertEqual(newFrame?.style.transform || "", "");
  rig.vfx.destroy(); rig.sfx.destroy();
});

test("MVP-1.6 生命周期[C组]", "[LIFE-12] 连续重播 10 次后旧会话彻底失效、零泄漏且仅有单定时器", () => {
  if (typeof document === "undefined") return;
  const rig = createLifecycleRig();
  rig.pb.loadBattle(rig.battle, true);
  for (let i = 0; i < 10; i += 1) {
    rig.timers.advance(250);
    rig.pb.replay();
  }
  assertEqual(rig.timers.activeCount, 1, "连续重播 10 次后仅允许存在 1 个活跃播放定时器");
  assertEqual(rig.bf.getMotionDebugState().activeDashCount, 0);
  assertEqual(rig.sfx.getState().activeVoices, 0);
  rig.pb.stop(); rig.vfx.destroy(); rig.sfx.destroy();
});

test("MVP-1.6 生命周期[C组]", "[LIFE-13] 战斗结束后无任何残余位移、受击与震屏状态", () => {
  if (typeof document === "undefined") return;
  const rig = createLifecycleRig();
  rig.pb.loadBattle(rig.battle, true);
  rig.pb.setSpeed(4);
  rig.timers.advance(200000);
  assertEqual(rig.pb.getState().status, "finished");
  assertEqual(rig.bf.getMotionDebugState().activeDashCount, 0);
  assertEqual(rig.bf.getMotionDebugState().stageShaking, false);
  rig.vfx.destroy(); rig.sfx.destroy();
});

test("MVP-1.6 生命周期[C组]", "[LIFE-14] 运行中动态开启减动效立即归零位移并压低粒子数", () => {
  if (typeof document === "undefined") return;
  const rig = createLifecycleRig();
  rig.pb.loadBattle(rig.battle, true);
  rig.bf.setActorMotion("player-starter-0", { x: 210, y: 0, scaleX: 1.04, scaleY: 1.04, rotation: 2, active: true });
  rig.vfx.playSkill("huo_ji", { from: { x: 100, y: 200 }, targets: [{ x: 600, y: 100 }, { x: 600, y: 300 }] });
  rig.coord.setReducedMotion(true);
  assertEqual(rig.bf.getMotionDebugState().activeDashCount, 0);
  assert(rig.vfx.getDebugState().activeParticles <= 16);
  rig.pb.stop(); rig.vfx.destroy(); rig.sfx.destroy();
});

test("MVP-1.6 生命周期[C组]", "[LIFE-15] 连续快速暂停恢复绝不产生重复播放循环", () => {
  if (typeof document === "undefined") return;
  const rig = createLifecycleRig();
  rig.pb.loadBattle(rig.battle, true);
  for (let i = 0; i < 6; i += 1) {
    rig.pb.pause("manual");
    rig.pb.resume("manual");
  }
  assertEqual(rig.timers.activeCount, 1);
  rig.pb.stop(); rig.vfx.destroy(); rig.sfx.destroy();
});

// =========================================================================
// D. 多拍同步 Web Audio 测试（SFX-01 .. SFX-16）
// =========================================================================

test("MVP-1.6 音频[D组]", "[SFX-01] 无 AudioContext 或初始静音绝不播音", () => {
  const sfx = createSfxEngine({ AudioContextCtor: null, storage: null });
  assertEqual(sfx.playSkill("wu_sheng"), false);
  assertEqual(sfx.getState().activeVoices, 0);
  sfx.destroy();
});

test("MVP-1.6 音频[D组]", "[SFX-02] 静音时严格拒绝所有新声部创建", () => {
  const fake = createRichFakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  sfx.setMuted(true);
  assertEqual(sfx.playSkill("long_dan"), false);
  assertEqual(fake.stats.oscillators, 0);
  assertEqual(fake.stats.bufferSources, 0);
  sfx.destroy();
});

test("MVP-1.6 音频[D组]", "[SFX-03] 武圣多拍调度严格按冲锋→召刀→挥砍→重击→青龙顺序递增", () => {
  const fake = createRichFakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  sfx.playSkill("wu_sheng", { durationMs: 960 });
  const cues = sfx.getState().recentCues;
  const idxDash = cues.findIndex((c) => c.cue === "dash-whoosh");
  const idxSummon = cues.findIndex((c) => c.cue === "blade-summon");
  const idxSwing = cues.findIndex((c) => c.cue === "blade-swing");
  const idxImpact = cues.findIndex((c) => c.cue === "heavy-impact");
  assert(idxDash >= 0 && idxSummon > idxDash && idxSwing > idxSummon && idxImpact > idxSwing);
  assert(cues[idxDash].startAt < cues[idxSummon].startAt && cues[idxSummon].startAt < cues[idxImpact].startAt);
  sfx.destroy();
});

test("MVP-1.6 音频[D组]", "[SFX-04] 龙胆双龙升腾与护盾晶鸣声部时间有序对齐", () => {
  const fake = createRichFakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  sfx.playSkill("long_dan", { durationMs: 1040 });
  const cues = sfx.getState().recentCues;
  const a = cues.find((c) => c.cue === "azure-dragon-rise");
  const b = cues.find((c) => c.cue === "gold-dragon-rise");
  const sh = cues.find((c) => c.cue === "dragon-scale-shield");
  assert(Boolean(a && b && sh) && a.startAt < b.startAt && b.startAt < sh.startAt);
  sfx.destroy();
});

test("MVP-1.6 音频[D组]", "[SFX-05] 12 技能主拍点音效延迟与时间轴误差 <= 1ms", () => {
  const fake = createRichFakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  for (const id of SKILL_IDS_12) {
    sfx.stopAll();
    const dur = getScaledDurationMs(id, 1);
    sfx.playSkill(id, { durationMs: dur });
    const preset = SKILL_SFX_PRESETS[id];
    const maxP = Math.max(...preset.layers.map((l) => l.priority || 1));
    const mainLayer = preset.layers.find((l) => (l.priority || 1) === maxP);
    const logged = sfx.getState().recentCues.find((c) => c.cue === mainLayer.cue);
    assert(Boolean(logged) && Math.abs(logged.delayMs - Math.round(mainLayer.phase * dur)) <= 1, `${id} 主音拍点同步偏差超标`);
  }
  sfx.destroy();
});

test("MVP-1.6 音频[D组]", "[SFX-06] 暂停立即取消全部当前与未来已调度声部", () => {
  const fake = createRichFakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  sfx.playSkill("wu_sheng");
  assert(sfx.getState().activeVoices > 0);
  sfx.pause();
  assertEqual(sfx.getState().activeVoices, 0);
  assert(fake.stats.immediateStops > 0);
  sfx.destroy();
});

test("MVP-1.6 音频[D组]", "[SFX-07] 静音立即取消未来声部并清空清理定时器", () => {
  const fake = createRichFakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  sfx.playSkill("huo_ji");
  sfx.setMuted(true);
  assertEqual(sfx.getState().activeVoices, 0);
  assertEqual(sfx.getState().pendingTimers, 0);
  sfx.destroy();
});

test("MVP-1.6 音频[D组]", "[SFX-08] 返回停止全部声部且销毁后拒绝新播音", () => {
  const fake = createRichFakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  sfx.playSkill("qiang_xi");
  sfx.destroy();
  assertEqual(sfx.getState().activeVoices, 0);
  assertEqual(sfx.playSkill("wu_sheng"), false);
});

test("MVP-1.6 音频[D组]", "[SFX-09] 重播调用 stopAll 后无旧声音残留", () => {
  const fake = createRichFakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  sfx.playSkill("pao_xiao");
  sfx.stopAll();
  assertEqual(sfx.getState().activeVoices, 0);
  assertEqual(sfx.getState().pendingTimers, 0);
  sfx.destroy();
});

test("MVP-1.6 音频[D组]", "[SFX-10] 移动端声部池严格不超过 8 个真实声部", () => {
  const fake = createRichFakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
  sfx.playSkill("wu_sheng");
  sfx.playSkill("huo_ji");
  sfx.playSkill("long_dan");
  assert(sfx.getState().activeVoices <= 8 && sfx.getState().peakVoices <= 8);
  sfx.destroy();
});

test("MVP-1.6 音频[D组]", "[SFX-11] 桌面端声部池严格不超过 12 个真实声部", () => {
  const fake = createRichFakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 12 });
  sfx.playSkill("wu_sheng");
  sfx.playSkill("pao_xiao");
  sfx.playSkill("huo_ji");
  assert(sfx.getState().activeVoices <= 12 && sfx.getState().peakVoices <= 12);
  sfx.destroy();
});

test("MVP-1.6 音频[D组]", "[SFX-12] 声部满载时优先淘汰低优先级装饰音、保留高优先级重击", () => {
  const fake = createRichFakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 4 });
  sfx.playCommon("normal_attack");
  sfx.playCommon("normal_attack");
  sfx.playCommon("normal_attack");
  const ok = sfx.playSkill("wu_sheng");
  assertEqual(ok, true);
  assert(sfx.getState().activeVoices <= 4);
  assert(fake.stats.immediateStops > 0, "满载时应主动淘汰低优先级旧声部以腾出重击配额");
  sfx.destroy();
});

test("MVP-1.6 音频[D组]", "[SFX-13] stopAll() 连续重复调用安全幂等不抛错", () => {
  const fake = createRichFakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  for (let i = 0; i < 5; i += 1) sfx.stopAll();
  assertEqual(sfx.getState().activeVoices, 0);
  sfx.destroy();
});

test("MVP-1.6 音频[D组]", "[SFX-14] 音量与静音设置持久化不回退", () => {
  const map = new Map();
  const mem = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
  const s1 = createSfxEngine({ AudioContextCtor: null, storage: mem });
  s1.setVolume(0.75);
  s1.setMuted(true);
  s1.destroy();
  const s2 = createSfxEngine({ AudioContextCtor: null, storage: mem });
  assertEqual(s2.getState().volume, 0.75);
  assertEqual(s2.getState().muted, true);
  s2.destroy();
});

test("MVP-1.6 音频[D组]", "[SFX-15] 无 Web Audio 环境整场自动战斗正常完结", () => {
  const sfx = createSfxEngine({ AudioContextCtor: null, storage: null });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
  const r = runBattle({ playerFormation: DEFAULT_PLAYER_FORMATION, enemyFormation: PRESET_ENEMY_FORMATION, seed: 20261212, heroMap: HERO_MAP });
  coord.prepareBattle(r.events);
  r.events.forEach((ev, idx) => coord.handleEvent(ev, 4, { eventIndex: idx }));
  assertEqual(r.events.length, 431);
  sfx.destroy();
});

test("MVP-1.6 音频[D组]", "[SFX-16] 恢复播放指定 startPhase 时绝不补播已过去的历史拍点", () => {
  const fake = createRichFakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  sfx.playSkill("wu_sheng", { durationMs: 960, startPhase: 0.62 });
  const past = sfx.getState().recentCues.filter((c) => typeof c.phase === "number" && c.phase < 0.62);
  assertEqual(past.length, 0, "startPhase=0.62 后严禁补播 dash/summon/impact 等已过拍点");
  sfx.destroy();
});

// =========================================================================
// E. Canvas 12 技能多阶段具象渲染测试（CANVAS-01 .. CANVAS-05）
// =========================================================================

test("MVP-1.6 Canvas[E组]", "[CANVAS-01] 12 技能在 6 个关键阶段全量绘制无异常、坐标有限、save/restore 严格平衡", () => {
  const fakeCtx = createInstrumentCanvasContext();
  const vfx = createVfxEngine({
    stageEl: { getBoundingClientRect: () => ({ width: 800, height: 400 }) },
    canvas: { width: 800, height: 400, getContext: () => fakeCtx },
    reducedMotion: false,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {}
  });
  vfx.init();

  for (const id of SKILL_IDS_12) {
    const tl = getSkillTimeline(id);
    const phases = [0.10, 0.30, 0.50, tl.phases.impact ?? 0.58, 0.85, 1.0];
    const sigs = new Set();
    let totalFills = 0;

    for (const p of phases) {
      fakeCtx.reset();
      vfx.renderSkillAtPhase(id, p, {
        from: { x: 140, y: 200, width: 120, height: 112 },
        targets: [{ x: 640, y: 200 }, { x: 640, y: 110 }],
        extra: { bonusActive: true, isDeathTrigger: true, triggerIndex: 3, actualHits: 3 }
      });
      const st = fakeCtx.getStats();
      assertEqual(st.saveDepth, 0, `${id}@${p} save/restore 必须严格平衡`);
      assertEqual(st.nonFinite, 0, `${id}@${p} 坐标不得出现 NaN/Infinity`);
      if (p >= 0.3 && p <= 0.85) {
        assert(st.totalCalls > 4, `${id}@${p} 必须具备真实绘制输出`);
      }
      totalFills += st.fillCount;
      sigs.add(`${fakeCtx.calls.length}:${fakeCtx.calls.slice(0, 12).join("|")}:${fakeCtx.calls.slice(-12).join("|")}`);
    }
    assert(totalFills > 0, `${id} 主体轮廓必须包含封闭填充图形（禁止退化为单线圆环）`);
    assert(sigs.size >= 3, `${id} 不同阶段绘制指令必须具备实质演进变化`);
  }
  vfx.destroy();
});

test("MVP-1.6 Canvas[E组]", "[CANVAS-02] 关羽武圣上举(0.44)与下劈命中(0.58)姿态旋转实质不同且左右镜像有效", () => {
  const fakeCtx = createInstrumentCanvasContext();
  const vfx = createVfxEngine({
    stageEl: { getBoundingClientRect: () => ({ width: 800, height: 400 }) },
    canvas: { width: 800, height: 400, getContext: () => fakeCtx },
    reducedMotion: false,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {}
  });
  vfx.init();

  fakeCtx.reset();
  vfx.renderSkillAtPhase("wu_sheng", 0.44, { from: { x: 140, y: 200 }, targets: [{ x: 640, y: 200 }], extra: { bonusActive: true } });
  const raiseCalls = fakeCtx.calls.join("|");
  const raiseFills = fakeCtx.getStats().fillCount;

  fakeCtx.reset();
  vfx.renderSkillAtPhase("wu_sheng", 0.58, { from: { x: 140, y: 200 }, targets: [{ x: 640, y: 200 }], extra: { bonusActive: true } });
  const impactCalls = fakeCtx.calls.join("|");
  const impactFills = fakeCtx.getStats().fillCount;

  assert(raiseFills >= 4 && impactFills >= 6, "武圣刀身与青龙/爆裂必须具备多层封闭实体填充");
  assert(raiseCalls !== impactCalls, "武圣上举与下劈命中旋转角度与图层必须有实质区别");
  vfx.destroy();
});

test("MVP-1.6 Canvas[E组]", "[CANVAS-03] 赵云龙胆双龙具备前后分层裁剪遮挡与明显升腾变化", () => {
  const fakeCtx = createInstrumentCanvasContext();
  const vfx = createVfxEngine({
    stageEl: { getBoundingClientRect: () => ({ width: 800, height: 400 }) },
    canvas: { width: 800, height: 400, getContext: () => fakeCtx },
    reducedMotion: false,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {}
  });
  vfx.init();

  fakeCtx.reset();
  vfx.renderSkillAtPhase("long_dan", 0.35, { from: { x: 140, y: 200, width: 132, height: 122 }, targets: [{ x: 140, y: 200 }] });
  const hasClip = fakeCtx.calls.includes("clip");
  const p35 = fakeCtx.calls.join("|");

  fakeCtx.reset();
  vfx.renderSkillAtPhase("long_dan", 0.76, { from: { x: 140, y: 200, width: 132, height: 122 }, targets: [{ x: 140, y: 200 }] });
  const p76 = fakeCtx.calls.join("|");

  assert(hasClip, "赵云双龙后层必须通过 clip 执行立绘前后遮挡关系");
  assert(p35 !== p76 && fakeCtx.getStats().fillCount >= 6, "双龙盘旋与昂首护盾阶段必须具备丰富实体绘制");
  vfx.destroy();
});

test("MVP-1.6 Canvas[E组]", "[CANVAS-04] 减动效模式仍保留 12 技能独立具象识别且粒子 <= 16", () => {
  const fakeCtx = createInstrumentCanvasContext();
  const vfx = createVfxEngine({
    stageEl: { getBoundingClientRect: () => ({ width: 800, height: 400 }) },
    canvas: { width: 800, height: 400, getContext: () => fakeCtx },
    reducedMotion: true,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {}
  });
  vfx.init();
  for (const id of SKILL_IDS_12) {
    fakeCtx.reset();
    vfx.renderSkillAtPhase(id, 0.55, { from: { x: 140, y: 200 }, targets: [{ x: 640, y: 200 }] });
    assert(fakeCtx.getStats().totalCalls > 3 && fakeCtx.getStats().saveDepth === 0, `减动效模式下 ${id} 须安全渲染具象轮廓`);
  }
  for (const id of SKILL_IDS_12) {
    vfx.playSkill(id, { from: { x: 140, y: 200 }, targets: [{ x: 640, y: 200 }] });
  }
  assert(vfx.getDebugState().activeParticles <= 16);
  vfx.destroy();
});

test("MVP-1.6 Canvas[E组]", "[CANVAS-05] 1×/2×/4× 整场黄金战斗合并调度总时长符合加速比例约束", () => {
  const r = runBattle({ playerFormation: DEFAULT_PLAYER_FORMATION, enemyFormation: PRESET_ENEMY_FORMATION, seed: 20261212, heroMap: HERO_MAP });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx: null });
  coord.prepareBattle(r.events);
  const sumFor = (spd) => r.events.reduce((acc, ev, idx) => acc + coord.getStepDelay(ev, spd, { eventIndex: idx }), 0);
  const t1 = sumFor(1);
  const t2 = sumFor(2);
  const t4 = sumFor(4);
  assert(t2 <= t1 * 0.65, `2× 总时长(${t2}ms) 应 <= 1×(${t1}ms) × 0.65`);
  assert(t4 <= t1 * 0.40, `4× 总时长(${t4}ms) 应 <= 1×(${t1}ms) × 0.40`);
});

test("五星技能", "十二种题字仅在常规速度及完整动效下显示", () => {
  const ctx = createInstrumentCanvasContext();
  const titles = [];
  ctx.fillText = text => titles.push(text);
  const vfx = createVfxEngine({
    stageEl: { getBoundingClientRect: () => ({ width: 390, height: 844 }) },
    canvas: { width: 390, height: 844, getContext: () => ctx },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {}
  });
  vfx.init();
  const render = id => vfx.renderSkillAtPhase(id, 0.32, {
    from: { x: 80, y: 420 }, targets: [{ x: 310, y: 420 }]
  });
  for (const speed of [1, 2]) {
    vfx.setSpeed(speed);
    SKILL_IDS_12.forEach(render);
    assert(new Set(titles).size === 12);
    titles.length = 0;
  }
  ["po_zhen", "jing_lue"].forEach(render);
  vfx.setSpeed(4);
  SKILL_IDS_12.forEach(render);
  vfx.setSpeed(1);
  vfx.setReducedMotion(true);
  SKILL_IDS_12.forEach(render);
  assert(titles.length === 0 && ctx.getStats().saveDepth === 0);
  vfx.destroy();
});

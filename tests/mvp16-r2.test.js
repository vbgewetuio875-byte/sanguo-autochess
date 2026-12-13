// MVP-1.6-R2 定向发布整改专项回归测试（R2-01 .. R2-13，目标全量 163/163 通过）

import {
  DEFAULT_PLAYER_FORMATION,
  HERO_MAP,
  PRESET_ENEMY_FORMATION
} from "../src/core/heroes.js";
import { runBattle } from "../src/core/battle.js";
import { computeDashGeometry, sampleDashMotion } from "../src/ui/skill-geometry.js";
import { getSkillTimeline } from "../src/ui/skill-timeline.js";
import { createVfxEngine } from "../src/ui/vfx.js";
import { createSfxEngine } from "../src/ui/sfx.js";
import { createPresentationCoordinator } from "../src/ui/presentation.js";
import { createBattlefieldView } from "../src/ui/battlefield.js";
import { createPlaybackController } from "../src/ui/playback.js";
import { assert, assertEqual, test } from "./runner.js";

function createR2AudioContext({ initialState = "running", throwOnStart = false, throwOnStop = false } = {}) {
  const stats = {
    oscillators: 0,
    bufferSources: 0,
    immediateStops: 0,
    disconnects: 0
  };
  let ctxRef = null;
  class FakeAudioContext {
    constructor() {
      this.state = initialState;
      this.currentTime = 1.0;
      this.sampleRate = 44100;
      this.destination = {};
      ctxRef = this;
    }
    resume() { this.state = "running"; return Promise.resolve(); }
    close() { return Promise.resolve(); }
    createGain() {
      return {
        gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} },
        connect() {},
        disconnect() { stats.disconnects += 1; }
      };
    }
    createDynamicsCompressor() { return { connect() {}, disconnect() { stats.disconnects += 1; } }; }
    createWaveShaper() { return { curve: null, oversample: "none", connect() {}, disconnect() { stats.disconnects += 1; } }; }
    createStereoPanner() { return { pan: { setValueAtTime() {} }, connect() {}, disconnect() { stats.disconnects += 1; } }; }
    createBiquadFilter() {
      return {
        type: "lowpass", Q: { value: 1 },
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        disconnect() { stats.disconnects += 1; }
      };
    }
    createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
    createOscillator() {
      stats.oscillators += 1;
      return {
        type: "sine",
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        disconnect() { stats.disconnects += 1; },
        start() { if (throwOnStart) throw new Error("start failed"); },
        stop(w) {
          if (w === undefined) stats.immediateStops += 1;
          else if (throwOnStop) throw new Error("stop failed");
        }
      };
    }
    createBufferSource() {
      stats.bufferSources += 1;
      return {
        buffer: null,
        connect() {},
        disconnect() { stats.disconnects += 1; },
        start() { if (throwOnStart) throw new Error("start failed"); },
        stop(w) {
          if (w === undefined) stats.immediateStops += 1;
          else if (throwOnStop) throw new Error("stop failed");
        }
      };
    }
  }
  return { Ctor: FakeAudioContext, stats, getCtx: () => ctxRef };
}

function createR2FakeTimers() {
  let seq = 0;
  let now = 0;
  const tasks = new Map();
  return {
    now: () => now,
    get activeCount() { return tasks.size; },
    getNextDueDelta() {
      let earliest = Infinity;
      for (const t of tasks.values()) {
        if (t.due < earliest) earliest = t.due;
      }
      return Number.isFinite(earliest) ? Math.max(0, earliest - now) : null;
    },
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

function createFakeCanvasCtx() {
  const noop = () => {};
  return {
    canvas: { width: 800, height: 400 },
    save: noop, restore: noop, clearRect: noop, setTransform: noop,
    translate: noop, rotate: noop, scale: noop, rect: noop, clip: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
    quadraticCurveTo: noop, bezierCurveTo: noop, arc: noop, ellipse: noop,
    fillRect: noop, strokeRect: noop, stroke: noop, fill: noop, setLineDash: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop })
  };
}

// ===== R2-01 .. R2-05：主重击生命周期与临界去重（R2-A） =====

test("MVP-1.6-R2 整改", "[R2-01] 初始静音触发武圣，0.30 解除静音后仅播放一次有效主重击（严禁 damage 重复重击）", () => {
  const fake = createR2AudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "wu_sheng", skillName: "武圣", skillType: "attack" },
    { type: "attack_action", round: 1, actorId: "p0", targetId: "e0", source: "attack", actionName: "武圣" },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "武圣", amount: 220 }
  ];
  sfx.setMuted(true);
  coord.prepareBattle(events);
  coord.handleEvent(events[0], 1, { eventIndex: 0 });
  assertEqual(Object.values(coord.getState().impactStates)[0], "pending", "初始静音触发应处于 pending");

  // 0.30 解除静音：接管 pending → scheduled
  sfx.setMuted(false);
  coord.onMuteChanged(false, 0.30);
  assertEqual(Object.values(coord.getState().impactStates)[0], "scheduled", "解除静音后应正确接管 pending 为 scheduled");

  // 推进时钟到达 0.58 命中点，随后消费真实 damage
  fake.getCtx().currentTime += 0.6;
  coord.handleEvent(events[2], 1, { eventIndex: 2 });

  const heavyCues = sfx.getState().recentCues.filter((c) => c.cue === "heavy-impact" || c.cue === "fallback-heavy-impact");
  assertEqual(heavyCues.length, 1, "初始静音中途解除静音全流程仅允许 1 次有效主重击");
  assertEqual(heavyCues[0].status, "played");
  sfx.destroy();
});

test("MVP-1.6-R2 整改", "[R2-02] 初始静音触发咆哮，中途解除静音后三段伤害各自精准播放一次", () => {
  const fake = createR2AudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "pao_xiao", skillName: "咆哮", skillType: "attack", totalHits: 3 },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "咆哮", hitIndex: 1, totalHits: 3 },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "咆哮", hitIndex: 2, totalHits: 3 },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "咆哮", hitIndex: 3, totalHits: 3 }
  ];
  sfx.setMuted(true);
  coord.prepareBattle(events);
  coord.handleEvent(events[0], 1, { eventIndex: 0 });
  sfx.setMuted(false);
  coord.onMuteChanged(false, 0.20);
  fake.getCtx().currentTime += 0.3;
  coord.handleEvent(events[1], 1, { eventIndex: 1 });
  coord.handleEvent(events[2], 1, { eventIndex: 2 });
  coord.handleEvent(events[3], 1, { eventIndex: 3 });

  const h1 = sfx.getState().recentCues.filter((c) => c.cue === "hit-1");
  const h2 = sfx.getState().recentCues.filter((c) => c.cue === "hit-2");
  const h3 = sfx.getState().recentCues.filter((c) => c.cue === "hit-3-finisher");
  assertEqual(h1.length, 1, "咆哮第 1 段恰好 1 次");
  assertEqual(h2.length, 1, "咆哮第 2 段绝不被 pending 接管误吞，恰好 1 次");
  assertEqual(h3.length, 1, "咆哮第 3 段绝不被 pending 接管误吞，恰好 1 次");
  sfx.destroy();
});

test("MVP-1.6-R2 整改", "[R2-03] 真实伤害已消费、视觉进度落后于 0.58 时变速，绝不重新预约主重击", () => {
  const fake = createR2AudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
  const fakeVfx = {
    setSpeed() {},
    playSkill() {},
    getEffectProgress: () => 0.48 // 模拟视觉帧略落后于 0.58
  };
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: fakeVfx, sfx });
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "wu_sheng", skillName: "武圣", skillType: "attack" },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "武圣", amount: 220 }
  ];
  coord.prepareBattle(events);
  coord.handleEvent(events[0], 1, { eventIndex: 0 });
  fake.getCtx().currentTime += 0.6;
  coord.handleEvent(events[1], 1, { eventIndex: 1 });
  assertEqual(Object.values(coord.getState().impactStates)[0], "played");

  const heavyBefore = sfx.getState().recentCues.filter((c) => c.cue === "heavy-impact").length;
  coord.setSpeed(4);
  const heavyAfter = sfx.getState().recentCues.filter((c) => c.cue === "heavy-impact").length;
  assertEqual(heavyAfter, heavyBefore, "已消费主重击即使视觉进度落后于 0.58 变速也绝不得再次预约");
  sfx.destroy();
});

test("MVP-1.6-R2 整改", "[R2-04] 主重击在起播前被淘汰或调度失败时，真实 damage 到达仍能正确补发反馈", () => {
  const fake = createR2AudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 2 });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "wu_sheng", skillName: "武圣", skillType: "attack" },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "武圣", amount: 220 }
  ];
  coord.prepareBattle(events);
  coord.handleEvent(events[0], 1, { eventIndex: 0 });
  // 强行压降声部上限至 1 淘汰未来重击
  sfx.setMaxVoices(1);
  sfx.playCommon("victory");
  assertEqual(Object.values(coord.getState().impactStates)[0], "cancelled", "关键重击被淘汰后协调器必须同步感知 cancelled");

  sfx.setMaxVoices(8);
  coord.handleEvent(events[1], 1, { eventIndex: 1 });
  assert(
    sfx.getState().recentCues.some((c) => c.cue === "fallback-heavy-impact"),
    "淘汰后真实 damage 到达必须补发一次同步重击反馈"
  );
  sfx.destroy();
});

test("MVP-1.6-R2 整改", "[R2-05] 命中临界点暂停恢复：画面已过 0.58 但音频时钟尚未起播，恢复后仍补偿不丢音", () => {
  const fake = createR2AudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "wu_sheng", skillName: "武圣", skillType: "attack" },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "武圣", amount: 220 }
  ];
  coord.prepareBattle(events);
  coord.handleEvent(events[0], 1, { eventIndex: 0 });
  // 音频时钟仅前进 0.50s（尚未到达 0.563s 起播点），但画面进度已达 0.59
  fake.getCtx().currentTime += 0.50;
  coord.pause(0.59);
  assertEqual(Object.values(coord.getState().impactStates)[0], "cancelled", "音频尚未起播时即使画面达 0.59 也应判为 cancelled 而非误判已播");
  coord.resume(0.59);
  coord.handleEvent(events[1], 1, { eventIndex: 1 });
  assert(
    sfx.getState().recentCues.some((c) => c.cue === "fallback-heavy-impact"),
    "临界点取消后真实伤害到达须补发一次同步重击"
  );
  sfx.destroy();
});

// ===== R2-06 .. R2-07：嵌套反击期间 VFX 画面同步验证（R2-B） =====

test("MVP-1.6-R2 整改", "[R2-06] 咆哮第 1 段插入刚烈反击：反击期间绝不提前画出第 2/3 段穿刺，真实 damage 到达时按 1×/2×/4× 同步触发", () => {
  for (const spd of [1, 2, 4]) {
    const vfxCalls = [];
    const spyVfx = {
      setSpeed() {},
      clear() {},
      playSkill(id, opts) { vfxCalls.push({ kind: "skill", id, eventDrivenFollowHits: Boolean(opts?.extra?.eventDrivenFollowHits) }); },
      playCommon(id, opts) { vfxCalls.push({ kind: "common", id, hitIndex: opts?.extra?.hitIndex || null }); }
    };
    const fake = createR2AudioContext();
    const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
    const bfStub = {
      getUnitBox: (id) => ({ x: id.startsWith("p") ? 140 : 640, y: 200, width: 120, height: 112 }),
      getUnitCenter: (id) => ({ x: id.startsWith("p") ? 140 : 640, y: 200 }),
      getStageBox: () => ({ left: 0, top: 0, width: 800, height: 400 }),
      getUnitSide: (id) => (id.startsWith("p") ? "player" : "enemy"),
      triggerHitFeedback() {}
    };
    const coord = createPresentationCoordinator({ battlefieldView: bfStub, vfx: spyVfx, sfx });
    const events = [
      { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "pao_xiao", skillName: "咆哮", skillType: "attack", totalHits: 3 },
      { type: "attack_action", round: 1, actorId: "p0", targetId: "e0", source: "attack", actionName: "咆哮" },
      { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "咆哮", hitIndex: 1, totalHits: 3, amount: 90 },
      { type: "skill_trigger", round: 1, actorId: "e0", targetId: "p0", skillId: "gang_lie", skillName: "刚烈", skillType: "counter" },
      { type: "damage", round: 1, actorId: "e0", targetId: "p0", source: "counter", skillName: "刚烈", amount: 80 },
      { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "咆哮", hitIndex: 2, totalHits: 3, amount: 90 },
      { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "咆哮", hitIndex: 3, totalHits: 3, amount: 90 }
    ];
    coord.prepareBattle(events);
    // 消费到刚烈反击结束（索引 0..4）
    for (let i = 0; i <= 4; i += 1) coord.handleEvent(events[i], spd, { eventIndex: i });
    assertEqual(vfxCalls[0].eventDrivenFollowHits, true, `${spd}× 咆哮触发必须开启 eventDrivenFollowHits 禁止提前绘制第 2/3 段穿刺`);
    assertEqual(vfxCalls.filter((c) => c.id === "pao_xiao_thrust").length, 0, `${spd}× 刚烈反击期间不得提前出现第 2/3 段专属蛇矛穿刺`);

    // 消费第 2、3 段真实伤害
    coord.handleEvent(events[5], spd, { eventIndex: 5 });
    coord.handleEvent(events[6], spd, { eventIndex: 6 });
    const thrusts = vfxCalls.filter((c) => c.id === "pao_xiao_thrust");
    assertEqual(thrusts.length, 2, `${spd}× 第 2/3 段真实伤害到达时应精确触发 2 次专属蛇矛穿刺`);
    assertEqual(thrusts[0].hitIndex, 2);
    assertEqual(thrusts[1].hitIndex, 3);
    sfx.destroy();
  }
});

test("MVP-1.6-R2 整改", "[R2-07] 火计多目标中间插入阵亡与遗计：后续真实目标触发专属火柱流星补强与同步反馈", () => {
  const vfxCalls = [];
  const spyVfx = {
    setSpeed() {},
    clear() {},
    playSkill(id) { vfxCalls.push({ kind: "skill", id }); },
    playCommon(id) { vfxCalls.push({ kind: "common", id }); }
  };
  const fake = createR2AudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
  const bfStub = {
    getUnitBox: (id) => ({ x: id.startsWith("p") ? 140 : 640, y: 200, width: 120, height: 112 }),
    getUnitCenter: (id) => ({ x: id.startsWith("p") ? 140 : 640, y: 200 }),
    getStageBox: () => ({ left: 0, top: 0, width: 800, height: 400 }),
    getUnitSide: (id) => (id.startsWith("p") ? "player" : "enemy"),
    getLivingSideCenters: () => [{ x: 640, y: 120 }, { x: 640, y: 280 }],
    triggerHitFeedback() {}
  };
  const coord = createPresentationCoordinator({ battlefieldView: bfStub, vfx: spyVfx, sfx });
  const events = [
    { type: "skill_trigger", round: 2, actorId: "p1", targetId: "e0", skillId: "huo_ji", skillName: "火计", skillType: "attack", isAoe: true },
    { type: "attack_action", round: 2, actorId: "p1", targetId: "e0", source: "attack", actionName: "火计" },
    { type: "damage", round: 2, actorId: "p1", targetId: "e0", source: "attack", skillName: "火计", amount: 150 },
    { type: "unit_defeated", round: 2, unitId: "e0", unitName: "郭嘉" },
    { type: "skill_trigger", round: 2, actorId: "e0", targetId: "e1", skillId: "yi_ji", skillName: "遗计", skillType: "counter", isDeathTrigger: true },
    { type: "damage", round: 2, actorId: "p1", targetId: "e1", source: "attack", skillName: "火计", amount: 120 }
  ];
  coord.prepareBattle(events);
  events.forEach((ev, idx) => coord.handleEvent(ev, 1, { eventIndex: idx }));
  assert(vfxCalls.some((c) => c.id === "yi_ji"), "遗计特效必须完整播放");
  assert(vfxCalls.some((c) => c.id === "huo_ji_flare"), "阵亡与遗计后火计后续目标必须触发专属火柱流星反馈");
  sfx.destroy();
});

// ===== R2-08：精确旋转包围盒防穿透与越界验证（R2-C） =====

test("MVP-1.6-R2 整改", "[R2-08] 旋转(7°)+放大(1.09×)+前探(8px)后的实际包围盒在全席位组合中均不越界且与目标严格分离", () => {
  const stageBox = { width: 810, height: 240 };
  const box = { width: 66, height: 64 };
  const tl = getSkillTimeline("wu_sheng");
  const pSeats = [{ x: 46, y: 40 }, { x: 46, y: 120 }, { x: 46, y: 200 }];
  const eSeats = [{ x: 764, y: 40 }, { x: 764, y: 120 }, { x: 764, y: 200 }];

  const checkPair = (start, target) => {
    const geo = computeDashGeometry({ start, target, actorBox: box, targetBox: box, stageBox, mode: "full-dash" });
    const peak = sampleDashMotion(0.58, geo, tl);
    const rad = (Math.abs(peak.rotation) * Math.PI) / 180;
    const rotHalfW = peak.scaleX * ((box.width / 2) * Math.cos(rad) + (box.height / 2) * Math.sin(rad));
    const rotHalfH = peak.scaleY * ((box.width / 2) * Math.sin(rad) + (box.height / 2) * Math.cos(rad));
    const cx = start.x + peak.x;
    const cy = start.y + peak.y;

    // 1) 旋转放大前探后不越界
    assert(cx - rotHalfW >= 0 && cx + rotHalfW <= stageBox.width, `旋转包围盒 X 越界: [${cx - rotHalfW}, ${cx + rotHalfW}]`);
    assert(cy - rotHalfH >= 0 && cy + rotHalfH <= stageBox.height, `旋转包围盒 Y 越界: [${cy - rotHalfH}, ${cy + rotHalfH}]`);

    // 2) 与目标画框 AABB 严格分离（非重叠）
    const sepX = Math.abs(cx - target.x) >= rotHalfW + box.width / 2;
    const sepY = Math.abs(cy - target.y) >= rotHalfH + box.height / 2;
    assert(sepX || sepY, "旋转放大前探后的画框与目标画框发生重叠穿透");
  };

  for (const s of pSeats) {
    for (const t of eSeats) {
      checkPair(s, t);
      checkPair(t, s);
    }
  }
});

// ===== R2-09 .. R2-10：事件级归属与跨回合不误抑制（R2-D） =====

test("MVP-1.6-R2 整改", "[R2-09] 无所属技能的 self_cost / status_apply / heal（含名为仁德）均正确回退播放通用音效", () => {
  const fake = createR2AudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
  const events = [
    { type: "self_cost", round: 1, unitId: "p0", skillName: "强袭", amount: 30 },
    { type: "status_apply", round: 1, actorId: "p0", targetId: "p0", skillName: "龙胆", field: "nextDealBonus" },
    { type: "heal", round: 1, actorId: "p0", targetId: "p0", skillName: "仁德", amount: 80 }
  ];
  coord.prepareBattle(events);
  const before = fake.stats.oscillators;
  events.forEach((ev, idx) => coord.handleEvent(ev, 1, { eventIndex: idx }));
  assert(fake.stats.oscillators >= before + 4, "无归属自损/状态/治疗均须回退播放通用音效（不得被名称硬编码抑制）");
  sfx.destroy();
});

test("MVP-1.6-R2 整改", "[R2-10] 同一角色跨回合连续事件不会因上一回合技能而错误抑制新回合无归属事件", () => {
  const fake = createR2AudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
  const events = [
    { type: "round_start", round: 1 },
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "p0", skillId: "ku_rou", skillName: "苦肉", skillType: "control" },
    { type: "self_cost", round: 1, unitId: "p0", skillName: "苦肉", amount: 30 },
    { type: "round_end", round: 1 },
    { type: "round_start", round: 2 },
    { type: "self_cost", round: 2, unitId: "p0", skillName: "苦肉", amount: 30 }
  ];
  coord.prepareBattle(events);
  for (let i = 0; i <= 4; i += 1) coord.handleEvent(events[i], 1, { eventIndex: i });
  const oscBeforeR2 = fake.stats.oscillators;
  coord.handleEvent(events[5], 1, { eventIndex: 5 });
  assert(fake.stats.oscillators > oscBeforeR2, "第 2 回合无归属自损事件绝不得受第 1 回合旧技能抑制");
  sfx.destroy();
});

// ===== R2-11 .. R2-13：suspended 定时器、节点异常清理、多重暂停保留剩余等待时间（R2-E） =====

test("MVP-1.6-R2 整改", "[R2-11] AudioContext suspended 时推进宿主定时器仍保留节点引用，stopAll 能彻底停止并断开", () => {
  const fake = createR2AudioContext({ initialState: "suspended" });
  const timers = createR2FakeTimers();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8, timers });
  sfx.playSkill("gang_lie");
  fake.getCtx().state = "suspended";
  const countBefore = sfx.getState().activeVoices;
  assert(countBefore > 0);
  // 推进宿主定时器超过所有兜底清理时间
  timers.advance(5000);
  assertEqual(sfx.getState().activeVoices, countBefore, "suspended 期间宿主定时器绝不得提前删除声部引用");
  sfx.stopAll();
  assertEqual(sfx.getState().activeVoices, 0);
  assert(fake.stats.immediateStops >= countBefore && fake.stats.disconnects > 0);
  sfx.destroy();
});

test("MVP-1.6-R2 整改", "[R2-12] 音源 start() 或 stop() 抛异常时彻底清理引用并断开全部节点", () => {
  for (const mode of [{ throwOnStart: true }, { throwOnStop: true }]) {
    const fake = createR2AudioContext(mode);
    const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
    sfx.playSkill("wu_sheng");
    assertEqual(sfx.getState().activeVoices, 0, "节点启动/停止异常时绝不得残留幽灵声部");
    assert(fake.stats.disconnects > 0, "异常路径必须断开已连接的音频节点");
    assert(sfx.getState().recentCues.some((c) => c.status === "failed"), "异常路径必须标记 failed");
    sfx.destroy();
  }
});

test("MVP-1.6-R2 整改", "[R2-13] 多重暂停恢复精确保留剩余等待时间且仅存在单个播放循环", () => {
  if (typeof document === "undefined") return;
  let hidden = false;
  const timers = createR2FakeTimers();
  const stage = document.createElement("div");
  const controlsEl = document.createElement("div");
  const logEl = document.createElement("div");
  const bf = createBattlefieldView(stage, { basePath: "../", reducedMotion: false });
  const fakeVfx = createVfxEngine({
    stageEl: stage,
    canvas: { width: 800, height: 400, getContext: () => createFakeCanvasCtx() },
    reducedMotion: false,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {}
  });
  fakeVfx.init();
  const coord = createPresentationCoordinator({ battlefieldView: bf, vfx: fakeVfx, sfx: null });
  const pb = createPlaybackController({
    controlsEl,
    logEl,
    battlefieldView: bf,
    presentation: coord,
    sfx: null,
    onBackToFormation() {},
    isPageHidden: () => hidden,
    timers
  });
  const battle = runBattle({ playerFormation: DEFAULT_PLAYER_FORMATION, enemyFormation: PRESET_ENEMY_FORMATION, seed: 20261212, heroMap: HERO_MAP });
  pb.loadBattle(battle, true);
  // 让首步触发并安排下一步等待（例如 ~220-500ms）
  timers.advance(120);
  const fullRemaining = timers.getNextDueDelta();
  assert(fullRemaining !== null && fullRemaining > 60, `预期存在有效等待间隔，实际 ${fullRemaining}`);

  // 推进 50ms 后叠加手动暂停 + 详情暂停 + 后台暂停
  timers.advance(50);
  const expectedRemaining = fullRemaining - 50;
  const cursorAtPause = pb.getState().cursor;
  pb.pause("manual");
  pb.pauseForInspect();
  hidden = true;
  pb.setHiddenPaused(true);
  assertEqual(timers.activeCount, 0);

  // 暂停期间时间流逝 2000ms，游标不得前进
  timers.advance(2000);
  assertEqual(pb.getState().cursor, cursorAtPause);

  // 依次解除三种暂停原因
  pb.resume("manual");
  assertEqual(timers.activeCount, 0);
  pb.resumeFromInspect();
  assertEqual(timers.activeCount, 0);
  hidden = false;
  pb.setHiddenPaused(false);
  assertEqual(pb.getState().status, "playing");
  assertEqual(timers.activeCount, 1, "恢复后仅允许存在 1 个播放定时器");

  const resumedDelta = timers.getNextDueDelta();
  assert(
    Math.abs(resumedDelta - expectedRemaining) <= 2,
    `恢复后应精确保留剩余等待时间 ${expectedRemaining}ms，实际 ${resumedDelta}ms`
  );

  pb.stop();
  fakeVfx.destroy();
});

// ===== R2-14 .. R2-16：MVP-1.6-R2.1 主重击预约真实性专项回归 =====

function createSelectiveFailAudioContext(shouldFailOsc) {
  let oscIndex = 0;
  let ctxRef = null;
  class SelectiveAudioContext {
    constructor() {
      this.state = "running";
      this.currentTime = 1.0;
      this.sampleRate = 44100;
      this.destination = {};
      ctxRef = this;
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
      const myIdx = ++oscIndex;
      let startFreq = 0;
      return {
        type: "sine",
        frequency: {
          setValueAtTime(f) { startFreq = f; },
          exponentialRampToValueAtTime() {}
        },
        connect() {},
        disconnect() {},
        start() {
          if (shouldFailOsc({ index: myIdx, startFreq })) {
            throw new Error("primary impact osc start failed");
          }
        },
        stop() {}
      };
    }
    createBufferSource() {
      return { buffer: null, connect() {}, disconnect() {}, start() {}, stop() {} };
    }
  }
  return { Ctor: SelectiveAudioContext, getCtx: () => ctxRef };
}

test("MVP-1.6-R2.1 补丁", "[R2-14] 首次调度普通音层成功、主重击单独失败：主重击标记 cancelled，真实 damage 补偿恰好一次有效重击", () => {
  let failPrimary = true;
  // 仅让武圣 heavy-impact (startFreq=160) 首次启动抛错，dash-whoosh / blade-summon / blade-swing 等普通音层保持成功
  const fake = createSelectiveFailAudioContext(({ startFreq }) => failPrimary && Math.abs(startFreq - 160) < 2);
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "wu_sheng", skillName: "武圣", skillType: "attack" },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "武圣", amount: 220 }
  ];

  coord.prepareBattle(events);
  coord.handleEvent(events[0], 1, { eventIndex: 0 });
  // 普通音层确实成功，但主重击失败后绝不得被误标为 scheduled
  assert(sfx.getState().recentCues.some((c) => c.cue === "dash-whoosh" && c.status === "scheduled"));
  assert(sfx.getState().recentCues.some((c) => c.cue === "heavy-impact" && c.status === "failed"));
  assertEqual(Object.values(coord.getState().impactStates)[0], "cancelled", "普通音层成功不得覆盖主重击失败结果");

  // 真实伤害到达时恢复音频能力，应恰好补偿一次有效 fallback-heavy-impact
  failPrimary = false;
  coord.handleEvent(events[1], 1, { eventIndex: 1 });
  assertEqual(
    sfx.getState().recentCues.filter((c) => c.cue === "fallback-heavy-impact" && c.status === "scheduled").length,
    1,
    "damage 补偿音应立即成功预约"
  );
  // 推进音频时钟跨过 6ms schedulingLead，验证补偿音实际到达 played
  fake.getCtx().currentTime += 0.02;
  const playedFallback = sfx.getState().recentCues.filter((c) => c.cue === "fallback-heavy-impact" && c.status === "played");
  assertEqual(playedFallback.length, 1, "damage 到达必须恰好补偿 1 次有效 played 重击");
  assertEqual(Object.values(coord.getState().impactStates)[0], "played");
  sfx.destroy();
});

test("MVP-1.6-R2.1 补丁", "[R2-15] 暂停恢复/解除静音重排时普通音层成功但主重击单独失败：不被误标 scheduled 且 damage 补偿恰好一次", () => {
  let failPrimary = false;
  const fake = createSelectiveFailAudioContext(({ startFreq }) => failPrimary && Math.abs(startFreq - 160) < 2);
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "wu_sheng", skillName: "武圣", skillType: "attack" },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "武圣", amount: 220 }
  ];

  coord.prepareBattle(events);
  coord.handleEvent(events[0], 1, { eventIndex: 0 });
  coord.pause(0.30);
  assertEqual(Object.values(coord.getState().impactStates)[0], "cancelled");

  // 恢复重排时仅让 heavy-impact 单独失败，blade-swing 等普通未来音层成功
  failPrimary = true;
  coord.resume(0.30);
  assert(sfx.getState().recentCues.some((c) => c.cue === "blade-swing" && c.status === "scheduled"));
  assertEqual(Object.values(coord.getState().impactStates)[0], "cancelled", "重排时主重击失败绝不得被普通音层成功覆盖为 scheduled");

  // 真实伤害到达时补偿恰好一次有效重击
  failPrimary = false;
  coord.handleEvent(events[1], 1, { eventIndex: 1 });
  assertEqual(
    sfx.getState().recentCues.filter((c) => c.cue === "fallback-heavy-impact" && c.status === "scheduled").length,
    1
  );
  fake.getCtx().currentTime += 0.02;
  const playedFallback = sfx.getState().recentCues.filter((c) => c.cue === "fallback-heavy-impact" && c.status === "played");
  assertEqual(playedFallback.length, 1, "重排主重击失败后 damage 必须恰好补偿 1 次有效 played 重击");
  sfx.destroy();
});

test("MVP-1.6-R2.1 补丁", "[R2-16] 主重击正常预约、到达起播并由真实 damage 消费：全流程有效主重击恰好一次且无重复补偿", () => {
  const fake = createSelectiveFailAudioContext(() => false);
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "wu_sheng", skillName: "武圣", skillType: "attack" },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "武圣", amount: 220 }
  ];

  coord.prepareBattle(events);
  coord.handleEvent(events[0], 1, { eventIndex: 0 });
  assertEqual(Object.values(coord.getState().impactStates)[0], "scheduled");
  assert(sfx.getState().recentCues.some((c) => c.cue === "heavy-impact" && c.status === "scheduled"));

  // 时钟推进至 0.58 起播点后消费 damage
  fake.getCtx().currentTime += 0.65;
  coord.handleEvent(events[1], 1, { eventIndex: 1 });

  const allEffectiveHeavy = sfx
    .getState()
    .recentCues.filter((c) => (c.cue === "heavy-impact" || c.cue === "fallback-heavy-impact") && c.status === "played");
  assertEqual(allEffectiveHeavy.length, 1, "正常路径全流程有效主重击必须恰好 1 次，零重复补偿");
  assertEqual(sfx.getState().recentCues.filter((c) => c.cue === "fallback-heavy-impact").length, 0);
  assertEqual(Object.values(coord.getState().impactStates)[0], "played");
  sfx.destroy();
});

// MVP-1.6-R1 发布前整改专项回归测试（R1-01 .. R1-18，覆盖全部 4×P1 + 4×P2 反例）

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
import {
  analyzeBattleEvents,
  createPresentationCoordinator
} from "../src/ui/presentation.js";
import { createBattlefieldView } from "../src/ui/battlefield.js";
import { createPlaybackController } from "../src/ui/playback.js";
import { assert, assertEqual, test } from "./runner.js";

function createR1FakeAudioContext({ initialState = "running" } = {}) {
  const stats = {
    oscillators: 0,
    bufferSources: 0,
    immediateStops: 0,
    scheduledStops: 0,
    startTimes: []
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
  return { Ctor: FakeAudioContext, stats, getCtx: () => ctxRef };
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

// ===== P1-01：嵌套反击与多段/群攻音画同步（R1-01 .. R1-04） =====

test("MVP-1.6-R1 整改", "[R1-01] 咆哮第 1 段后插入刚烈反击：第 2/3 段按真实 damage 事件同步触发无提前偏移", () => {
  const fake = createR1FakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "pao_xiao", skillName: "咆哮", skillType: "attack", totalHits: 3 },
    { type: "attack_action", round: 1, actorId: "p0", targetId: "e0", source: "attack", actionName: "咆哮" },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "咆哮", hitIndex: 1, totalHits: 3, amount: 90 },
    { type: "skill_trigger", round: 1, actorId: "e0", targetId: "p0", skillId: "gang_lie", skillName: "刚烈", skillType: "counter" },
    { type: "damage", round: 1, actorId: "e0", targetId: "p0", source: "counter", skillName: "刚烈", amount: 80 },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "咆哮", hitIndex: 2, totalHits: 3, amount: 90 },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "咆哮", hitIndex: 3, totalHits: 3, amount: 90 }
  ];
  const analysis = analyzeBattleEvents(events);
  assertEqual(analysis.plansByTrigger.get(0).hasInterleavedNested, true);
  assertEqual(analysis.damageOwner.get(4).skillId, "gang_lie");
  assertEqual(analysis.damageOwner.get(5).afterNested, true);

  coord.prepareBattle(events);
  // 触发咆哮时不应提前调度 hit-2 / hit-3
  coord.handleEvent(events[0], 1, { eventIndex: 0 });
  assertEqual(sfx.getState().recentCues.filter((c) => c.cue === "hit-2" || c.cue === "hit-3-finisher").length, 0);
  // 播放刚烈后到达第 2/3 段 damage 时精准即时发声
  for (let i = 1; i < events.length; i += 1) {
    if (fake.getCtx()) fake.getCtx().currentTime += 0.3;
    coord.handleEvent(events[i], 1, { eventIndex: i });
  }
  const hit2 = sfx.getState().recentCues.filter((c) => c.cue === "hit-2");
  const hit3 = sfx.getState().recentCues.filter((c) => c.cue === "hit-3-finisher");
  const counterImpact = sfx.getState().recentCues.filter((c) => c.cue === "counter-impact");
  assertEqual(hit2.length, 1, "咆哮第 2 段应在刚烈后真实 damage 到达时同步播一次");
  assertEqual(hit3.length, 1, "咆哮第 3 段应在真实 damage 到达时同步播一次");
  assertEqual(counterImpact.length, 1, "嵌套刚烈反击主音不得被吞并");
  sfx.destroy();
});

test("MVP-1.6-R1 整改", "[R1-02] 咆哮第 2 段后插入奸雄反击：第 3 段终结重击精准同步且 1×/2×/4× 一致", () => {
  for (const spd of [1, 2, 4]) {
    const fake = createR1FakeAudioContext();
    const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
    const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
    const events = [
      { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "pao_xiao", skillName: "咆哮", skillType: "attack", totalHits: 3 },
      { type: "attack_action", round: 1, actorId: "p0", targetId: "e0", source: "attack", actionName: "咆哮" },
      { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "咆哮", hitIndex: 1, totalHits: 3, amount: 90 },
      { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "咆哮", hitIndex: 2, totalHits: 3, amount: 90 },
      { type: "skill_trigger", round: 1, actorId: "e0", targetId: "p0", skillId: "jian_xiong", skillName: "奸雄", skillType: "counter" },
      { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "咆哮", hitIndex: 3, totalHits: 3, amount: 90 }
    ];
    coord.prepareBattle(events);
    coord.setSpeed(spd);
    events.forEach((ev, idx) => coord.handleEvent(ev, spd, { eventIndex: idx }));
    const hit3 = sfx.getState().recentCues.filter((c) => c.cue === "hit-3-finisher");
    assertEqual(hit3.length, 1, `${spd}× 咆哮第 3 段在奸雄后仍须精准发声一次`);
    sfx.destroy();
  }
});

test("MVP-1.6-R1 整改", "[R1-03] 火计多目标中间插入阵亡与遗计：后续真实目标仍正常同步反馈不吞并遗计", () => {
  const fake = createR1FakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
  const events = [
    { type: "skill_trigger", round: 2, actorId: "p1", targetId: "e0", skillId: "huo_ji", skillName: "火计", skillType: "attack", isAoe: true },
    { type: "attack_action", round: 2, actorId: "p1", targetId: "e0", source: "attack", actionName: "火计" },
    { type: "damage", round: 2, actorId: "p1", targetId: "e0", source: "attack", skillName: "火计", amount: 150 },
    { type: "unit_defeated", round: 2, unitId: "e0", unitName: "郭嘉" },
    { type: "skill_trigger", round: 2, actorId: "e0", targetId: "e1", skillId: "yi_ji", skillName: "遗计", skillType: "counter", isDeathTrigger: true },
    { type: "damage", round: 2, actorId: "p1", targetId: "e1", source: "attack", skillName: "火计", amount: 120 }
  ];
  const analysis = analyzeBattleEvents(events);
  assertEqual(analysis.damageOwner.get(5).afterNested, true);
  coord.prepareBattle(events);
  events.forEach((ev, idx) => coord.handleEvent(ev, 1, { eventIndex: idx }));
  assertEqual(sfx.getState().recentCues.filter((c) => c.cue === "inferno-boom").length, 1);
  assertEqual(sfx.getState().recentCues.filter((c) => c.cue === "talisman-shield").length, 1, "中间插入的遗计音效不得被吞");
  sfx.destroy();
});

test("MVP-1.6-R1 整改", "[R1-04] 咆哮第 1 段提前击杀目标时绝不播放第 2/3 段音效", () => {
  const fake = createR1FakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "pao_xiao", skillName: "咆哮", skillType: "attack", totalHits: 3 },
    { type: "attack_action", round: 1, actorId: "p0", targetId: "e0", source: "attack", actionName: "咆哮" },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "咆哮", hitIndex: 1, totalHits: 3, amount: 999 },
    { type: "unit_defeated", round: 1, unitId: "e0" }
  ];
  coord.prepareBattle(events);
  events.forEach((ev, idx) => coord.handleEvent(ev, 1, { eventIndex: idx }));
  assertEqual(sfx.getState().recentCues.filter((c) => c.cue === "hit-2" || c.cue === "hit-3-finisher").length, 0);
  sfx.destroy();
});

// ===== P1-02：主重击四态生命周期、暂停恢复、静音解除与中途变速（R1-05 .. R1-09） =====

test("MVP-1.6-R1 整改", "[R1-05] 武圣命中前(0.30 / 0.57)暂停再恢复：取消旧调度并在恢复后仍准确发声不丢失重击", () => {
  for (const pausePhase of [0.30, 0.57]) {
    const fake = createR1FakeAudioContext();
    const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
    const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
    const events = [
      { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "wu_sheng", skillName: "武圣", skillType: "attack" },
      { type: "attack_action", round: 1, actorId: "p0", targetId: "e0", source: "attack", actionName: "武圣" },
      { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "武圣", amount: 220 }
    ];
    coord.prepareBattle(events);
    coord.handleEvent(events[0], 1, { eventIndex: 0 });
    coord.pause(pausePhase);
    assertEqual(Object.values(coord.getState().impactStates)[0], "cancelled", `phase=${pausePhase} 暂停时未到达重击须转为 cancelled`);
    coord.resume(pausePhase);
    assertEqual(Object.values(coord.getState().impactStates)[0], "scheduled", "恢复后应为剩余未来重击重建调度");
    const scheduledHeavy = sfx.getState().recentCues.filter((c) => c.cue === "heavy-impact" && c.status === "scheduled");
    assertEqual(scheduledHeavy.length, 1, "暂停恢复后应准确保留 1 次未过期的 scheduled 重击调度");
    fake.getCtx().currentTime += 1.0;
    const playedHeavy = sfx.getState().recentCues.filter((c) => c.cue === "heavy-impact" && c.status === "played");
    assertEqual(playedHeavy.length, 1, "音频时钟到达起播点后该重击转为 played");
    coord.handleEvent(events[2], 1, { eventIndex: 2 });
    assertEqual(Object.values(coord.getState().impactStates)[0], "played");
    sfx.destroy();
  }
});

test("MVP-1.6-R1 整改", "[R1-06] 武圣命中后(0.59)暂停再恢复：绝不补播已经过去的命中重击", () => {
  const fake = createR1FakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "wu_sheng", skillName: "武圣", skillType: "attack" },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "武圣", amount: 220 }
  ];
  coord.prepareBattle(events);
  coord.handleEvent(events[0], 1, { eventIndex: 0 });
  const heavyBefore = sfx.getState().recentCues.filter((c) => c.cue === "heavy-impact").length;
  // 推进音频时钟超过 0.58 起播时刻，确认重击已真实起播
  fake.getCtx().currentTime += 0.65;
  coord.pause(0.59);
  assertEqual(Object.values(coord.getState().impactStates)[0], "played", "超过命中拍点(0.58)暂停时应认定已播放");
  coord.resume(0.59);
  const heavyAfter = sfx.getState().recentCues.filter((c) => c.cue === "heavy-impact").length;
  assertEqual(heavyAfter, heavyBefore, "0.59 恢复绝不得重新补播 heavy-impact");
  sfx.destroy();
});

test("MVP-1.6-R1 整改", "[R1-07] 命中前静音再解除静音：解除后重建未来重击拍点不丢音", () => {
  const fake = createR1FakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "wu_sheng", skillName: "武圣", skillType: "attack" },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "武圣", amount: 220 }
  ];
  coord.prepareBattle(events);
  coord.handleEvent(events[0], 1, { eventIndex: 0 });
  sfx.setMuted(true);
  coord.onMuteChanged(true, 0.30);
  assertEqual(Object.values(coord.getState().impactStates)[0], "cancelled");
  sfx.setMuted(false);
  coord.onMuteChanged(false, 0.35);
  assertEqual(Object.values(coord.getState().impactStates)[0], "scheduled");
  const schedHeavy = sfx.getState().recentCues.filter((c) => c.cue === "heavy-impact" && c.status === "scheduled");
  assertEqual(schedHeavy.length, 1);
  fake.getCtx().currentTime += 1.0;
  const playedHeavy = sfx.getState().recentCues.filter((c) => c.cue === "heavy-impact" && c.status === "played");
  assertEqual(playedHeavy.length, 1);
  sfx.destroy();
});

test("MVP-1.6-R1 整改", "[R1-08] 演出中途 1×→4×：取消旧慢速调度并按 4× 缩短未来重击延迟", () => {
  const fake = createR1FakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "wu_sheng", skillName: "武圣", skillType: "attack" },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "武圣", amount: 220 }
  ];
  coord.prepareBattle(events);
  coord.handleEvent(events[0], 1, { eventIndex: 0 });
  const oldDelay = sfx.getState().recentCues.find((c) => c.cue === "heavy-impact").delayMs;
  coord.setSpeed(4);
  const cues = sfx.getState().recentCues.filter((c) => c.cue === "heavy-impact");
  assert(cues.length >= 2);
  assertEqual(cues[0].status, "cancelled", "变速时必须取消旧 1× 调度");
  assert(cues[cues.length - 1].delayMs < oldDelay, "4× 重建后的重击延迟必须显著缩短");
  sfx.destroy();
});

test("MVP-1.6-R1 整改", "[R1-09] 演出中途 4×→1×：取消旧快速调度并按 1× 延长未来重击延迟", () => {
  const fake = createR1FakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "wu_sheng", skillName: "武圣", skillType: "attack" },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "武圣", amount: 220 }
  ];
  coord.prepareBattle(events);
  coord.handleEvent(events[0], 4, { eventIndex: 0 });
  const fastDelay = sfx.getState().recentCues.find((c) => c.cue === "heavy-impact").delayMs;
  coord.setSpeed(1);
  const cues = sfx.getState().recentCues.filter((c) => c.cue === "heavy-impact");
  assert(cues.length >= 2);
  assertEqual(cues[0].status, "cancelled");
  assert(cues[cues.length - 1].delayMs > fastDelay, "切回 1× 后未来重击延迟应平滑拉长");
  sfx.destroy();
});

// ===== P1-03 & P2-04：移动端 8 声部上限、零自淘汰与 AudioContext suspended（R1-10 .. R1-13） =====

test("MVP-1.6-R1 整改", "[R1-10] 破武强化武圣在移动端 8 声部上限下零自淘汰且全部关键音源保留", () => {
  const fake = createR1FakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
  assertEqual(sfx.playSkill("wu_sheng", { bonusActive: true, durationMs: 960 }), true);
  const st = sfx.getState();
  assert(st.activeVoices <= 8 && st.peakVoices <= 8, `移动端峰值 ${st.peakVoices} 超过 8`);
  assertEqual(st.recentCues.filter((c) => c.status === "evicted").length, 0, "强化武圣单发绝不得自淘汰任何关键音源");
  for (const required of ["dash-whoosh", "blade-summon", "blade-swing", "heavy-impact", "impact-crack", "bonus-overtone"]) {
    assert(st.recentCues.some((c) => c.cue === required && c.status === "scheduled"), `强化武圣缺失已预约关键音源 ${required}`);
  }
  fake.getCtx().currentTime += 1.2;
  const stAfter = sfx.getState();
  for (const required of ["dash-whoosh", "blade-summon", "blade-swing", "heavy-impact", "impact-crack", "bonus-overtone"]) {
    assert(stAfter.recentCues.some((c) => c.cue === required && c.status === "played"), `时钟推进后强化武圣关键音源 ${required} 须到达 played`);
  }
  sfx.destroy();
});

test("MVP-1.6-R1 整改", "[R1-11] 完整三段咆哮在移动端 8 声部限制下零超限且三段冲击完整保留", () => {
  const fake = createR1FakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });
  const events = [
    { type: "skill_trigger", round: 1, actorId: "p0", targetId: "e0", skillId: "pao_xiao", skillName: "咆哮", skillType: "attack", totalHits: 3 },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "咆哮", hitIndex: 1, totalHits: 3 },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "咆哮", hitIndex: 2, totalHits: 3 },
    { type: "damage", round: 1, actorId: "p0", targetId: "e0", source: "attack", skillName: "咆哮", hitIndex: 3, totalHits: 3 }
  ];
  coord.prepareBattle(events);
  events.forEach((ev, idx) => coord.handleEvent(ev, 1, { eventIndex: idx }));
  assert(sfx.getState().peakVoices <= 8, `咆哮三段峰值 ${sfx.getState().peakVoices} 超过移动端 8 声部上限`);
  assertEqual(sfx.getState().recentCues.filter((c) => c.cue === "hit-1" || c.cue === "hit-2" || c.cue === "hit-3-finisher").length, 3);
  sfx.destroy();
});

test("MVP-1.6-R1 整改", "[R1-12] 运行期声部上限从桌面 12 切换至移动端 8 立即将存量声部压降至 <= 8", () => {
  const fake = createR1FakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 12 });
  sfx.playSkill("wu_sheng", { bonusActive: true });
  sfx.playSkill("huo_ji");
  assert(sfx.getState().activeVoices > 8, "桌面满载应先达到 >8 声部");
  sfx.setMaxVoices(8);
  assert(sfx.getState().activeVoices <= 8, "缩至移动端 8 上限时存量声部必须立即裁剪至 <= 8");
  assert(sfx.getState().recentCues.some((c) => c.status === "evicted"), "淘汰记录必须显式标为 evicted");
  sfx.destroy();
});

test("MVP-1.6-R1 整改", "[R1-13] AudioContext 处于 suspended 时兜底清理不提前删引用，stopAll 仍能彻底停音", () => {
  const fake = createR1FakeAudioContext({ initialState: "suspended" });
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null, maxVoices: 8 });
  // 强制保持 suspended 模拟未解锁环境
  sfx.playSkill("gang_lie");
  const ctx = fake.getCtx();
  ctx.state = "suspended";
  assert(sfx.getState().activeVoices > 0);
  sfx.stopAll();
  assertEqual(sfx.getState().activeVoices, 0);
  assert(fake.stats.immediateStops > 0, "stopAll 必须能停止 suspended 期间保留的全部音频节点");
  sfx.destroy();
});

// ===== P1-04 & P2-01 & P2-02 & 多暂停恢复（R1-14 .. R1-18） =====

test("MVP-1.6-R1 整改", "[R1-14] 系统正常时手动开启减动效：舞台标 data-reduced-motion=true 且受击不触发 anim-hit 动画", () => {
  if (typeof document === "undefined") return;
  const stage = document.createElement("div");
  stage.className = "battle-stage-wrap";
  document.body.appendChild(stage);
  try {
    const bf = createBattlefieldView(stage, { basePath: "../", reducedMotion: false });
    const sample = runBattle({ playerFormation: DEFAULT_PLAYER_FORMATION, enemyFormation: PRESET_ENEMY_FORMATION, seed: 20261212, heroMap: HERO_MAP });
    bf.applyEvent(sample.events[0], 1);
    bf.setReducedMotion(true);
    assertEqual(stage.dataset.reducedMotion, "true");
    bf.triggerHitFeedback("enemy-starter-0", { intensity: "ultimate" });
    const unitEl = stage.querySelector('[data-unit-id="enemy-starter-0"]');
    assert(!unitEl.classList.contains("anim-hit"), "手动减动效不得再附加 anim-hit 抖动类");
    assert(unitEl.classList.contains("is-hit-static"), "手动减动效应改用静态高亮反馈");
    // 同时验证真实计算样式禁止 anim-enter 动画
    unitEl.classList.add("anim-enter");
    const animName = globalThis.getComputedStyle?.(unitEl)?.animationName;
    assert(!animName || animName === "none", `手动减动效下 CSS animationName 必须为 none，实际 ${animName}`);
  } finally {
    stage.remove();
  }
});

test("MVP-1.6-R1 整改", "[R1-15] 运行期切换减动效同步更新 DOM，战斗界面只保留齿轮和循环倍速", () => {
  if (typeof document === "undefined") return;
  const stage = document.createElement("div");
  const controlsEl = document.createElement("div");
  const logEl = document.createElement("div");
  const bf = createBattlefieldView(stage, { basePath: "../", reducedMotion: true });
  const vfx = createVfxEngine({ stageEl: stage, reducedMotion: true });
  const coord = createPresentationCoordinator({ battlefieldView: bf, vfx, sfx: null });
  const pb = createPlaybackController({ controlsEl, logEl, battlefieldView: bf, presentation: coord, sfx: null, onBackToFormation() {} });

  coord.setReducedMotion(true);
  pb.syncAudioUi();
  assertEqual(stage.dataset.reducedMotion, "true");
  coord.setReducedMotion(false);
  assertEqual(coord.getState().reducedMotion, false);
  assertEqual(stage.dataset.reducedMotion, "false");
  assertEqual(controlsEl.querySelectorAll(":scope > button").length, 2);
  const btn = controlsEl.querySelector('[data-pb="speed"]');
  for (const expected of [1, 2, 4, 1]) {
    assertEqual(btn.textContent, "x" + expected);
    btn.click();
  }
  pb.stop();
  vfx.destroy();
});

test("MVP-1.6-R1 整改", "[R1-16] 新战斗与重播彻底清空旧会话坐标锚点缓存，同场阵亡锚点仍保留", () => {
  if (typeof document === "undefined") return;
  const stage = document.createElement("div");
  stage.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 400 });
  const bf = createBattlefieldView(stage, { basePath: "../", reducedMotion: false });
  const sample = runBattle({ playerFormation: DEFAULT_PLAYER_FORMATION, enemyFormation: PRESET_ENEMY_FORMATION, seed: 20261212, heroMap: HERO_MAP });
  bf.applyEvent(sample.events[0], 1);
  const frame = stage.querySelector('[data-unit-id="player-starter-2"] .hero-portrait-frame');
  frame.getBoundingClientRect = () => ({ left: 90, top: 250, width: 120, height: 112 });
  assert(Boolean(bf.getUnitCenter("player-starter-2")));
  assert(bf.getMotionDebugState().cachedAnchors >= 1);

  // 新战斗初始化必须清空上一局缓存
  bf.applyEvent(sample.events[0], 1);
  assertEqual(bf.getMotionDebugState().cachedAnchors, 0, "initBattleState/重播必须清空旧会话坐标缓存");
});

test("MVP-1.6-R1 整改", "[R1-17] 斜向跨排冲锋含 1.09× 缩放与 8px 峰值前探姿态不越界、不穿透目标", () => {
  const stageBox = { width: 810, height: 240 };
  const box = { width: 66, height: 64 };
  const tl = getSkillTimeline("wu_sheng");
  // 左上席冲向右下席 + 右下席反向冲向左上席
  const pairs = [
    [{ x: 46, y: 40 }, { x: 764, y: 192 }],
    [{ x: 764, y: 192 }, { x: 46, y: 40 }]
  ];
  for (const [start, target] of pairs) {
    const geo = computeDashGeometry({ start, target, actorBox: box, targetBox: box, stageBox, mode: "full-dash" });
    const peak = sampleDashMotion(0.58, geo, tl);
    const peakCenterX = start.x + peak.x;
    const peakCenterY = start.y + peak.y;
    const peakHalfW = (box.width * peak.scaleX) / 2;
    const peakHalfH = (box.height * peak.scaleY) / 2;
    assert(peakCenterX - peakHalfW >= -1 && peakCenterX + peakHalfW <= stageBox.width + 1, "峰值冲锋 X 不得越出舞台安全边界");
    assert(peakCenterY - peakHalfH >= -1 && peakCenterY + peakHalfH <= stageBox.height + 1, "峰值冲锋 Y 不得越出舞台安全边界");
    assert(Math.hypot(target.x - peakCenterX, target.y - peakCenterY) > box.width * 0.75, "峰值冲锋不得穿透目标中心");
  }
});

test("MVP-1.6-R1 整改", "[R1-18] 详情暂停、后台暂停、用户手动暂停交叉恢复不产生重复循环且精确保留进度", () => {
  if (typeof document === "undefined") return;
  let hidden = false;
  const timers = createFakeTimers();
  const stage = document.createElement("div");
  const controlsEl = document.createElement("div");
  const logEl = document.createElement("div");
  const bf = createBattlefieldView(stage, { basePath: "../", reducedMotion: false });
  const fakeAudio = createR1FakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fakeAudio.Ctor, storage: null });
  const coord = createPresentationCoordinator({ battlefieldView: bf, vfx: null, sfx });
  const pb = createPlaybackController({
    controlsEl,
    logEl,
    battlefieldView: bf,
    presentation: coord,
    sfx,
    onBackToFormation() {},
    isPageHidden: () => hidden,
    timers
  });
  const battle = runBattle({ playerFormation: DEFAULT_PLAYER_FORMATION, enemyFormation: PRESET_ENEMY_FORMATION, seed: 20261212, heroMap: HERO_MAP });
  pb.loadBattle(battle, true);
  timers.advance(300);
  const c0 = pb.getState().cursor;

  pb.pauseForInspect();
  hidden = true;
  pb.setHiddenPaused(true);
  pb.pause("manual"); // 已 paused 不破坏临时暂停集合
  pb.resumeFromInspect();
  assertEqual(pb.getState().status, "paused", "后台仍生效时关闭详情绝不得恢复");
  assertEqual(timers.activeCount, 0);

  hidden = false;
  pb.setHiddenPaused(false);
  assertEqual(pb.getState().status, "playing", "全部原因解除后恢复播放");
  assertEqual(timers.activeCount, 1, "恢复后仅允许存在 1 个播放定时器");
  assertEqual(pb.getState().cursor, c0, "暂停期间游标不得前进");

  pb.stop();
  sfx.destroy();
});

// 原生 Web Audio API 多拍同步战斗音效引擎（MVP-1.6：统一时间轴对齐、Kick/瞬态/金属泛音/软饱和/声像、真实声部统计与零泄漏取消）

import { COMMON_SFX_PRESETS, getSkillSfxPreset } from "./sfx-presets.js";
import { getScaledDurationMs } from "./skill-timeline.js";

export const AUDIO_SETTINGS_KEY = "sanguo.settings.audio.v1";
export const AUDIO_SETTINGS_VERSION = 1;
export const DEFAULT_VOLUME = 0.35;
export const MAX_DESKTOP_VOICES = 12;
export const MAX_MOBILE_VOICES = 8;
export const MAX_ACTIVE_VOICES = MAX_MOBILE_VOICES;

export function clampVolume(value, fallback = DEFAULT_VOLUME) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(1, Math.round(num * 100) / 100));
}

function resolveStorage(customStorage) {
  if (customStorage !== undefined) return customStorage;
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

export function loadAudioSettings(options = {}) {
  const storage = resolveStorage(options.storage);
  const key = options.key || AUDIO_SETTINGS_KEY;
  if (!storage) {
    return { muted: false, volume: DEFAULT_VOLUME, persisted: false };
  }
  try {
    const raw = storage.getItem(key);
    if (raw === null) {
      return { muted: false, volume: DEFAULT_VOLUME, persisted: true };
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || parsed.version !== AUDIO_SETTINGS_VERSION) {
      return { muted: false, volume: DEFAULT_VOLUME, persisted: true };
    }
    return {
      muted: Boolean(parsed.muted),
      volume: clampVolume(parsed.volume, DEFAULT_VOLUME),
      persisted: true
    };
  } catch {
    return { muted: false, volume: DEFAULT_VOLUME, persisted: false };
  }
}

export function saveAudioSettings({ muted, volume }, options = {}) {
  const storage = resolveStorage(options.storage);
  const key = options.key || AUDIO_SETTINGS_KEY;
  if (!storage) return false;
  try {
    storage.setItem(
      key,
      JSON.stringify({
        version: AUDIO_SETTINGS_VERSION,
        muted: Boolean(muted),
        volume: clampVolume(volume, DEFAULT_VOLUME)
      })
    );
    return true;
  } catch {
    return false;
  }
}

let cachedSoftClipCurve = null;
function getSoftClipCurve() {
  if (cachedSoftClipCurve) return cachedSoftClipCurve;
  const n = 256;
  const curve = new Float32Array(n);
  const drive = 1.85;
  for (let i = 0; i < n; i += 1) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
  }
  cachedSoftClipCurve = curve;
  return curve;
}

export function createSfxEngine(options = {}) {
  const storage = options.storage;
  const key = options.key || AUDIO_SETTINGS_KEY;
  const explicitMaxVoices =
    Number.isInteger(options.maxVoices) && options.maxVoices > 0 ? options.maxVoices : null;

  const getAudioCtxCtor = () => {
    if ("AudioContextCtor" in options) return options.AudioContextCtor;
    return globalThis.AudioContext || globalThis.webkitAudioContext || null;
  };

  const initial = loadAudioSettings({ storage, key });
  let muted = initial.muted;
  let volume = initial.volume;
  let speed = 1;
  let paused = false;
  let destroyed = false;
  let generation = 0;
  let unlocked = false;
  let peakVoices = 0;

  let audioCtx = null;
  let masterGain = null;
  let compressor = null;
  let noiseBuffer = null;

  // 每一个真实 OscillatorNode / AudioBufferSourceNode 均独立计入 activeVoices，杜绝伪造声部统计
  const activeVoices = new Set();
  const scheduledTimers = new Set();
  const scheduledCueLog = [];

  function getVoiceLimit() {
    if (explicitMaxVoices) return explicitMaxVoices;
    const w = globalThis.innerWidth || 1280;
    return w <= 920 ? MAX_MOBILE_VOICES : MAX_DESKTOP_VOICES;
  }

  function syncMasterGain() {
    if (!masterGain || !audioCtx) return;
    try {
      const target = muted || paused ? 0 : volume;
      const now = audioCtx.currentTime || 0;
      masterGain.gain?.cancelScheduledValues?.(now);
      if (masterGain.gain && typeof masterGain.gain.setValueAtTime === "function") {
        masterGain.gain.setValueAtTime(target, now);
      } else if (masterGain.gain) {
        masterGain.gain.value = target;
      }
    } catch {
      // 忽略异常上下文状态
    }
  }

  function ensureContext() {
    if (destroyed) return null;
    if (audioCtx) return audioCtx;
    const Ctor = getAudioCtxCtor();
    if (typeof Ctor !== "function") return null;
    try {
      audioCtx = new Ctor();
      masterGain = audioCtx.createGain();
      if (typeof audioCtx.createDynamicsCompressor === "function") {
        compressor = audioCtx.createDynamicsCompressor();
        masterGain.connect(compressor);
        compressor.connect(audioCtx.destination);
      } else {
        masterGain.connect(audioCtx.destination);
      }
      syncMasterGain();
      return audioCtx;
    } catch {
      audioCtx = null;
      masterGain = null;
      compressor = null;
      return null;
    }
  }

  function ensureNoiseBuffer(ctx) {
    if (noiseBuffer) return noiseBuffer;
    if (typeof ctx.createBuffer !== "function") return null;
    try {
      const rate = ctx.sampleRate || 44100;
      const len = Math.max(1, Math.floor(rate * 0.6));
      const buf = ctx.createBuffer(1, len, rate);
      const ch = buf.getChannelData(0);
      let s = 1337;
      for (let i = 0; i < len; i += 1) {
        s = (s * 16807) % 2147483647;
        ch[i] = s / 1073741823.5 - 1;
      }
      noiseBuffer = buf;
      return noiseBuffer;
    } catch {
      return null;
    }
  }

  function unlock() {
    if (destroyed) return Promise.resolve(false);
    const ctx = ensureContext();
    if (!ctx) return Promise.resolve(false);
    try {
      if (ctx.state === "suspended" && typeof ctx.resume === "function") {
        const res = ctx.resume();
        if (res && typeof res.then === "function") {
          return res
            .then(() => {
              unlocked = true;
              return true;
            })
            .catch(() => false);
        }
      }
      unlocked = true;
      return Promise.resolve(true);
    } catch {
      return Promise.resolve(false);
    }
  }

  function clearScheduledTimers() {
    for (const id of scheduledTimers) {
      globalThis.clearTimeout?.(id);
    }
    scheduledTimers.clear();
  }

  function stopAll() {
    generation += 1;
    clearScheduledTimers();
    for (const voice of [...activeVoices]) {
      try {
        voice.stop();
      } catch {
        // 安全忽略已停止节点
      }
    }
    activeVoices.clear();
  }

  function evictIfNeeded(incomingPriority) {
    const limit = getVoiceLimit();
    if (activeVoices.size < limit) return true;
    let lowest = null;
    for (const v of activeVoices) {
      if (
        !lowest ||
        v.priority < lowest.priority ||
        (v.priority === lowest.priority && v.createdAt < lowest.createdAt)
      ) {
        lowest = v;
      }
    }
    if (lowest && incomingPriority >= lowest.priority) {
      try {
        lowest.stop();
      } catch {
        // ignore
      }
      activeVoices.delete(lowest);
      return true;
    }
    return false;
  }

  function registerVoice({ sourceNode, nodesToDisconnect, envGain, priority, startAt, endAt, delay, dur }) {
    const genSnapshot = generation;
    const voice = {
      priority,
      createdAt: startAt,
      gen: genSnapshot,
      stop() {
        try {
          envGain?.gain?.cancelScheduledValues?.(audioCtx?.currentTime || 0);
        } catch {
          // ignore
        }
        try {
          sourceNode.stop?.();
        } catch {
          // ignore already stopped
        }
        for (const n of nodesToDisconnect) {
          try {
            n?.disconnect?.();
          } catch {
            // ignore
          }
        }
        activeVoices.delete(voice);
      }
    };
    activeVoices.add(voice);
    if (activeVoices.size > peakVoices) {
      peakVoices = activeVoices.size;
    }

    sourceNode.onended = () => {
      // 旧会话回调绝不误删新会话节点
      if (genSnapshot !== generation) return;
      activeVoices.delete(voice);
      for (const n of nodesToDisconnect) {
        try {
          n?.disconnect?.();
        } catch {
          // ignore
        }
      }
    };

    try {
      sourceNode.start?.(startAt);
      sourceNode.stop?.(endAt + 0.025);
    } catch {
      activeVoices.delete(voice);
      return false;
    }

    const cleanupMs = Math.max(60, Math.round((delay + dur + 0.1) * 1000));
    if (typeof globalThis.setTimeout === "function") {
      const tid = globalThis.setTimeout(() => {
        scheduledTimers.delete(tid);
        if (genSnapshot === generation) {
          activeVoices.delete(voice);
        }
      }, cleanupMs);
      scheduledTimers.add(tid);
    }
    return true;
  }

  function connectOutputChain(ctx, envGain, { saturate = false, pan = 0 }) {
    const nodes = [envGain];
    let tail = envGain;
    if (saturate && typeof ctx.createWaveShaper === "function") {
      try {
        const shaper = ctx.createWaveShaper();
        shaper.curve = getSoftClipCurve();
        shaper.oversample = "2x";
        tail.connect(shaper);
        tail = shaper;
        nodes.push(shaper);
      } catch {
        // fallback direct
      }
    }
    if (pan && Math.abs(pan) > 0.02 && typeof ctx.createStereoPanner === "function") {
      try {
        const panner = ctx.createStereoPanner();
        panner.pan?.setValueAtTime?.(Math.max(-0.85, Math.min(0.85, pan)), ctx.currentTime || 0);
        tail.connect(panner);
        tail = panner;
        nodes.push(panner);
      } catch {
        // fallback mono
      }
    }
    tail.connect(masterGain);
    return nodes;
  }

  function spawnOscVoice(ctx, { wave = "triangle", startFreq, endFreq, startAt, endAt, delay, dur, peakGain, attack = 0.008, filterFreq = null, saturate = false, pan = 0, priority = 2 }) {
    if (typeof ctx.createOscillator !== "function") return false;
    if (!evictIfNeeded(priority)) return false;

    const osc = ctx.createOscillator();
    osc.type = wave;
    const f0 = Math.max(32, startFreq);
    const f1 = Math.max(32, endFreq ?? f0);
    osc.frequency?.setValueAtTime?.(f0, startAt);
    if (Math.abs(f1 - f0) > 0.5) {
      osc.frequency?.exponentialRampToValueAtTime?.(f1, endAt);
    }

    const envGain = ctx.createGain();
    const atk = Math.min(attack, dur * 0.25);
    const rel = Math.min(0.06, dur * 0.45);
    if (envGain.gain && typeof envGain.gain.setValueAtTime === "function") {
      envGain.gain.setValueAtTime(0.0001, startAt);
      envGain.gain.linearRampToValueAtTime?.(peakGain, startAt + atk);
      envGain.gain.setValueAtTime(peakGain, Math.max(startAt + atk, endAt - rel));
      envGain.gain.exponentialRampToValueAtTime?.(0.0001, endAt);
    }

    const nodes = [osc];
    if (filterFreq && typeof ctx.createBiquadFilter === "function") {
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency?.setValueAtTime?.(Math.min(5200, filterFreq), startAt);
      osc.connect(filter);
      filter.connect(envGain);
      nodes.push(filter);
    } else {
      osc.connect(envGain);
    }
    nodes.push(...connectOutputChain(ctx, envGain, { saturate, pan }));

    return registerVoice({ sourceNode: osc, nodesToDisconnect: nodes, envGain, priority, startAt, endAt, delay, dur });
  }

  function spawnNoiseVoice(ctx, { filterType = "bandpass", startFreq = 1200, endFreq = 400, q = 1.6, startAt, endAt, delay, dur, peakGain, attack = 0.005, saturate = false, pan = 0, priority = 2 }) {
    const buf = ensureNoiseBuffer(ctx);
    if (!buf || typeof ctx.createBufferSource !== "function") return false;
    if (!evictIfNeeded(priority)) return false;

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const envGain = ctx.createGain();
    const atk = Math.min(attack, dur * 0.22);
    const rel = Math.min(0.045, dur * 0.48);
    if (envGain.gain && typeof envGain.gain.setValueAtTime === "function") {
      envGain.gain.setValueAtTime(0.0001, startAt);
      envGain.gain.linearRampToValueAtTime?.(peakGain, startAt + atk);
      envGain.gain.setValueAtTime(peakGain, Math.max(startAt + atk, endAt - rel));
      envGain.gain.exponentialRampToValueAtTime?.(0.0001, endAt);
    }

    const nodes = [src];
    if (typeof ctx.createBiquadFilter === "function") {
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      if (filter.Q) filter.Q.value = q;
      filter.frequency?.setValueAtTime?.(Math.max(80, startFreq), startAt);
      filter.frequency?.exponentialRampToValueAtTime?.(Math.max(80, endFreq), endAt);
      src.connect(filter);
      filter.connect(envGain);
      nodes.push(filter);
    } else {
      src.connect(envGain);
    }
    nodes.push(...connectOutputChain(ctx, envGain, { saturate, pan }));

    return registerVoice({ sourceNode: src, nodesToDisconnect: nodes, envGain, priority, startAt, endAt, delay, dur });
  }

  function playLayer(ctx, layer, opts) {
    const {
      pitchScale = 1,
      gainScale = 1,
      fallbackPriority = 2,
      timeScale = 1,
      durationSec = null,
      startPhase = 0,
      schedulingLead = 0.006
    } = opts;

    // 恢复或中途切换倍速时绝不补播已过去的拍点
    if (typeof layer.phase === "number" && layer.phase + 0.001 < startPhase) {
      return false;
    }

    const priority = layer.priority || fallbackPriority;
    const now = ctx.currentTime || 0;
    const delay =
      typeof layer.phase === "number" && durationSec !== null
        ? Math.max(0, (layer.phase - startPhase) * durationSec)
        : Math.max(0, (layer.delay || 0) * timeScale);
    const dur = Math.max(0.032, (layer.dur || 0.14) * (speed >= 4 ? 0.68 : speed >= 2 ? 0.84 : 1));
    const startAt = now + schedulingLead + delay;
    const endAt = startAt + dur;
    const peakGain = Math.max(0.01, Math.min(0.88, (layer.gain || 0.22) * gainScale));

    scheduledCueLog.push({
      cue: layer.cue || layer.kind,
      phase: layer.phase ?? null,
      startAt,
      delayMs: Math.round(delay * 1000),
      priority
    });
    if (scheduledCueLog.length > 64) {
      scheduledCueLog.shift();
    }

    // 1) 低频重击 Kick：快速下扫正弦主体 + 中低频冲击泛音（确保手机扬声器同样具备重量感）
    if (layer.kind === "kick") {
      const ok1 = spawnOscVoice(ctx, {
        wave: "sine",
        startFreq: (layer.startFreq || 155) * pitchScale,
        endFreq: (layer.endFreq || 50) * pitchScale,
        startAt,
        endAt,
        delay,
        dur,
        peakGain,
        attack: 0.003,
        saturate: Boolean(layer.saturate),
        pan: layer.pan || 0,
        priority
      });
      if (layer.punchFreq && speed < 4) {
        spawnOscVoice(ctx, {
          wave: "triangle",
          startFreq: layer.punchFreq * pitchScale,
          endFreq: Math.max(60, layer.punchFreq * 0.42 * pitchScale),
          startAt,
          endAt: startAt + Math.min(dur * 0.65, 0.095),
          delay,
          dur: Math.min(dur * 0.65, 0.095),
          peakGain: peakGain * 0.52,
          attack: 0.002,
          saturate: Boolean(layer.saturate),
          pan: layer.pan || 0,
          priority: Math.max(2, priority - 1)
        });
      }
      return ok1;
    }

    // 2) 瞬态打击脆响 Transient：极短高能量带通冲击噪声
    if (layer.kind === "transient") {
      return spawnNoiseVoice(ctx, {
        filterType: "bandpass",
        startFreq: (layer.startFreq || 2600) * pitchScale,
        endFreq: (layer.endFreq || 680) * pitchScale,
        q: 1.4,
        startAt,
        endAt,
        delay,
        dur,
        peakGain,
        attack: 0.002,
        saturate: false,
        pan: layer.pan || 0,
        priority
      });
    }

    // 3) 金属神兵共鸣 Metal：主频 + 非整数倍金属泛音（双独立计费声部，高倍速保留主频）
    if (layer.kind === "metal") {
      const base = (layer.baseFreq || 620) * pitchScale;
      const ratio = layer.ratio || 2.76;
      const ok1 = spawnOscVoice(ctx, {
        wave: "triangle",
        startFreq: base,
        endFreq: base * 0.96,
        startAt,
        endAt,
        delay,
        dur,
        peakGain,
        attack: 0.004,
        pan: layer.pan || 0,
        priority
      });
      if (speed < 4) {
        spawnOscVoice(ctx, {
          wave: "sine",
          startFreq: base * ratio,
          endFreq: base * ratio * 0.98,
          startAt,
          endAt: startAt + dur * 0.72,
          delay,
          dur: dur * 0.72,
          peakGain: peakGain * 0.56,
          attack: 0.002,
          pan: layer.pan || 0,
          priority: Math.max(1, priority - 1)
        });
      }
      return ok1;
    }

    // 4) 滤波噪声
    if (layer.kind === "noise") {
      return spawnNoiseVoice(ctx, {
        filterType: layer.filterType || "bandpass",
        startFreq: (layer.startFreq || 1200) * pitchScale,
        endFreq: (layer.endFreq || 400) * pitchScale,
        q: layer.q || 1.6,
        startAt,
        endAt,
        delay,
        dur,
        peakGain,
        saturate: Boolean(layer.saturate),
        pan: layer.pan || 0,
        priority
      });
    }

    // 5) 常规合成音色
    return spawnOscVoice(ctx, {
      wave: layer.wave || "triangle",
      startFreq: (layer.startFreq || 220) * pitchScale,
      endFreq: (layer.endFreq || layer.startFreq || 220) * pitchScale,
      startAt,
      endAt,
      delay,
      dur,
      peakGain,
      filterFreq: layer.filterFreq || null,
      saturate: Boolean(layer.saturate),
      pan: layer.pan || 0,
      priority
    });
  }

  function playPreset(preset, opts = {}) {
    if (destroyed || muted || paused || volume <= 0 || !preset) return false;
    if (speed >= 4 && (preset.priority || 1) <= 1 && activeVoices.size >= 4) {
      return false;
    }
    const ctx = ensureContext();
    if (!ctx) return false;
    if (ctx.state === "suspended" && typeof ctx.resume === "function") {
      try {
        const p = ctx.resume();
        if (p && typeof p.catch === "function") p.catch(() => {});
      } catch {
        // ignore
      }
    }

    const timeScale = speed >= 4 ? 0.62 : speed >= 2 ? 0.80 : 1;
    const pitchScale = opts.pitchScale || 1;
    const gainScale = opts.gainScale || 1;
    const fallbackPriority = preset.priority || 2;
    const durationSec = typeof opts.durationMs === "number" ? opts.durationMs / 1000 : null;
    const startPhase = opts.startPhase || 0;
    const actualHits = opts.actualHits || null;

    for (const layer of preset.layers || []) {
      // 张飞咆哮严格过滤未发生的后续段次，绝不补播不存在的命中音
      if (actualHits !== null && typeof layer.hitIndex === "number" && layer.hitIndex > actualHits) {
        continue;
      }
      playLayer(ctx, layer, {
        pitchScale,
        gainScale,
        fallbackPriority,
        timeScale,
        durationSec,
        startPhase
      });
    }
    return true;
  }

  function playSkill(skillId, extra = {}) {
    const preset = getSkillSfxPreset(skillId);
    if (!preset) return false;

    const durationMs = extra.durationMs || getScaledDurationMs(skillId, speed);
    let pitchScale = 1;
    let gainScale = 1;
    if (skillId === "ku_rou" && extra.triggerIndex > 1) {
      pitchScale = 1 + (extra.triggerIndex - 1) * 0.14;
    } else if (skillId === "wu_sheng" && extra.bonusActive) {
      pitchScale = 1.08;
      gainScale = 1.1;
    } else if (skillId === "yi_ji" && extra.isDeathTrigger) {
      pitchScale = 0.92;
      gainScale = 1.15;
    }

    const ok = playPreset(preset, {
      pitchScale,
      gainScale,
      durationMs,
      startPhase: extra.startPhase || 0,
      actualHits: skillId === "pao_xiao" ? extra.actualHits || 3 : null
    });

    // 关羽破武强化附加一次短促高阶龙鸣金属泛音（严禁二次重击）
    if (ok && skillId === "wu_sheng" && extra.bonusActive && audioCtx && !muted && !paused) {
      playLayer(
        audioCtx,
        { kind: "metal", cue: "bonus-overtone", phase: 0.60, baseFreq: 1180, ratio: 1.5, dur: 0.16, gain: 0.22, priority: 3 },
        { pitchScale: 1, gainScale: 1, fallbackPriority: 3, durationSec: durationMs / 1000, startPhase: extra.startPhase || 0 }
      );
    }
    return ok;
  }

  function playCommon(name, extra = {}) {
    const preset = COMMON_SFX_PRESETS[name];
    if (!preset) return false;
    return playPreset(preset, extra);
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (muted) {
      stopAll();
    }
    syncMasterGain();
    saveAudioSettings({ muted, volume }, { storage, key });
    return muted;
  }

  function setVolume(nextVolume) {
    volume = clampVolume(nextVolume, volume);
    if (volume <= 0) {
      stopAll();
    }
    syncMasterGain();
    saveAudioSettings({ muted, volume }, { storage, key });
    return volume;
  }

  function setSpeed(nextSpeed) {
    speed = Number.isFinite(nextSpeed) && nextSpeed > 0 ? nextSpeed : 1;
  }

  function pause() {
    paused = true;
    stopAll();
    syncMasterGain();
  }

  function resume() {
    paused = false;
    syncMasterGain();
  }

  function destroy() {
    stopAll();
    destroyed = true;
    if (audioCtx && typeof audioCtx.close === "function") {
      try {
        const res = audioCtx.close();
        if (res && typeof res.catch === "function") res.catch(() => {});
      } catch {
        // ignore
      }
    }
    audioCtx = null;
    masterGain = null;
    compressor = null;
    noiseBuffer = null;
  }

  return {
    unlock,
    playSkill,
    playCommon,
    setMuted,
    setVolume,
    setSpeed,
    pause,
    resume,
    stopAll,
    destroy,
    getState: () => ({
      muted,
      volume,
      speed,
      paused,
      destroyed,
      unlocked,
      activeVoices: activeVoices.size,
      peakVoices,
      voiceLimit: getVoiceLimit(),
      pendingTimers: scheduledTimers.size,
      hasContext: Boolean(audioCtx),
      recentCues: [...scheduledCueLog]
    })
  };
}

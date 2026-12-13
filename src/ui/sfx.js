// 原生 Web Audio API 程序化战斗音效引擎（零外部音频文件、首次手势解锁、静音/音量持久化、并发限流与严格生命周期清理）

import { COMMON_SFX_PRESETS, getSkillSfxPreset } from "./sfx-presets.js";

export const AUDIO_SETTINGS_KEY = "sanguo.settings.audio.v1";
export const AUDIO_SETTINGS_VERSION = 1;
export const DEFAULT_VOLUME = 0.35;
export const MAX_ACTIVE_VOICES = 8;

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

export function createSfxEngine(options = {}) {
  const storage = options.storage;
  const key = options.key || AUDIO_SETTINGS_KEY;
  const maxVoices = Number.isInteger(options.maxVoices) && options.maxVoices > 0
    ? options.maxVoices
    : MAX_ACTIVE_VOICES;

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

  let audioCtx = null;
  let masterGain = null;
  let compressor = null;
  let noiseBuffer = null;

  // 正在播放或已预约的音频实例集合：{ stop(), priority, createdAt }
  const activeVoices = new Set();
  const scheduledTimers = new Set();

  function syncMasterGain() {
    if (!masterGain || !audioCtx) return;
    try {
      const target = muted || paused ? 0 : volume;
      if (masterGain.gain && typeof masterGain.gain.setValueAtTime === "function") {
        masterGain.gain.setValueAtTime(target, audioCtx.currentTime || 0);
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
      const len = Math.max(1, Math.floor(rate * 0.5));
      const buf = ctx.createBuffer(1, len, rate);
      const ch = buf.getChannelData(0);
      // 确定性伪随机白噪声，无外部依赖
      let s = 1337;
      for (let i = 0; i < len; i += 1) {
        s = (s * 16807) % 2147483647;
        ch[i] = (s / 1073741823.5) - 1;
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
          return res.then(() => true).catch(() => false);
        }
      }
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
    if (activeVoices.size < maxVoices) return true;
    let lowest = null;
    for (const v of activeVoices) {
      if (!lowest || v.priority < lowest.priority || (v.priority === lowest.priority && v.createdAt < lowest.createdAt)) {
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

  function playLayer(ctx, layer, opts) {
    const { pitchScale = 1, gainScale = 1, priority = 2, timeScale = 1 } = opts;
    if (!evictIfNeeded(priority)) return;

    const now = ctx.currentTime || 0;
    const delay = Math.max(0, (layer.delay || 0) * timeScale);
    const dur = Math.max(0.04, (layer.dur || 0.14) * timeScale);
    const startAt = now + delay;
    const endAt = startAt + dur;
    const peakGain = Math.max(0.01, Math.min(0.85, (layer.gain || 0.2) * gainScale));

    const envGain = ctx.createGain();
    const attack = Math.min(0.018, dur * 0.2);
    const release = Math.min(0.05, dur * 0.35);

    if (envGain.gain && typeof envGain.gain.setValueAtTime === "function") {
      envGain.gain.setValueAtTime(0.0001, startAt);
      envGain.gain.linearRampToValueAtTime?.(peakGain, startAt + attack);
      envGain.gain.setValueAtTime(peakGain, Math.max(startAt + attack, endAt - release));
      envGain.gain.exponentialRampToValueAtTime?.(0.0001, endAt);
    }

    let sourceNode = null;
    let outputNode = envGain;

    if (layer.kind === "noise") {
      const buf = ensureNoiseBuffer(ctx);
      if (!buf || typeof ctx.createBufferSource !== "function") return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      sourceNode = src;
      if (typeof ctx.createBiquadFilter === "function") {
        const filter = ctx.createBiquadFilter();
        filter.type = layer.filterType || "bandpass";
        filter.Q && (filter.Q.value = layer.q || 1.5);
        filter.frequency?.setValueAtTime?.(Math.max(80, (layer.startFreq || 1200) * pitchScale), startAt);
        filter.frequency?.exponentialRampToValueAtTime?.(Math.max(80, (layer.endFreq || 400) * pitchScale), endAt);
        src.connect(filter);
        filter.connect(envGain);
      } else {
        src.connect(envGain);
      }
    } else {
      if (typeof ctx.createOscillator !== "function") return;
      const osc = ctx.createOscillator();
      osc.type = layer.wave || "triangle";
      const f0 = Math.max(32, (layer.startFreq || 220) * pitchScale);
      const f1 = Math.max(32, (layer.endFreq || f0) * pitchScale);
      osc.frequency?.setValueAtTime?.(f0, startAt);
      if (f1 !== f0) {
        osc.frequency?.exponentialRampToValueAtTime?.(f1, endAt);
      }
      sourceNode = osc;
      if (layer.filterFreq && typeof ctx.createBiquadFilter === "function") {
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency?.setValueAtTime?.(Math.min(4800, layer.filterFreq), startAt);
        osc.connect(filter);
        filter.connect(envGain);
      } else {
        osc.connect(envGain);
      }
    }

    outputNode.connect(masterGain);

    const voice = {
      priority,
      createdAt: startAt,
      stop() {
        try {
          sourceNode.stop?.();
        } catch {
          // ignore already stopped
        }
        try {
          sourceNode.disconnect?.();
          envGain.disconnect?.();
        } catch {
          // ignore
        }
        activeVoices.delete(voice);
      }
    };
    activeVoices.add(voice);

    sourceNode.onended = () => {
      activeVoices.delete(voice);
      try {
        sourceNode.disconnect?.();
        envGain.disconnect?.();
      } catch {
        // ignore
      }
    };

    try {
      sourceNode.start?.(startAt);
      sourceNode.stop?.(endAt + 0.02);
    } catch {
      activeVoices.delete(voice);
    }

    // 兜底自动回收（兼容不派发 onended 的轻量模拟上下文）
    const cleanupMs = Math.max(60, Math.round((delay + dur + 0.08) * 1000));
    const genSnapshot = generation;
    if (typeof globalThis.setTimeout === "function") {
      const tid = globalThis.setTimeout(() => {
        scheduledTimers.delete(tid);
        if (genSnapshot === generation) {
          activeVoices.delete(voice);
        }
      }, cleanupMs);
      scheduledTimers.add(tid);
    }
  }

  function playPreset(preset, opts = {}) {
    if (destroyed || muted || paused || volume <= 0 || !preset) return false;
    // 高倍速时适度抑制低优先级高频普攻/受击堆积
    if (speed >= 4 && (preset.priority || 1) <= 1 && activeVoices.size >= 3) {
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

    const timeScale = speed >= 4 ? 0.65 : speed >= 2 ? 0.82 : 1;
    const pitchScale = opts.pitchScale || 1;
    const gainScale = opts.gainScale || 1;
    const priority = preset.priority || 2;

    for (const layer of preset.layers || []) {
      playLayer(ctx, layer, { pitchScale, gainScale, priority, timeScale });
    }
    return true;
  }

  function playSkill(skillId, extra = {}) {
    const preset = getSkillSfxPreset(skillId);
    if (!preset) return false;
    // 黄盖连触递增音高 / 关羽破武强化 / 郭嘉阵亡遗计加重
    let pitchScale = 1;
    let gainScale = 1;
    if (skillId === "ku_rou" && extra.triggerIndex > 1) {
      pitchScale = 1 + (extra.triggerIndex - 1) * 0.14;
    } else if (skillId === "wu_sheng" && extra.bonusActive) {
      pitchScale = 1.12;
      gainScale = 1.12;
    } else if (skillId === "yi_ji" && extra.isDeathTrigger) {
      pitchScale = 0.92;
      gainScale = 1.18;
    }
    return playPreset(preset, { pitchScale, gainScale });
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
      activeVoices: activeVoices.size,
      pendingTimers: scheduledTimers.size,
      hasContext: Boolean(audioCtx)
    })
  };
}

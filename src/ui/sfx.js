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

// 将同一音色的泛音和颗粒预混为一个单声道声部，复用 PCM，避免多段技能挤占声部。
const scale = [146.83,164.81,185,220,246.94,293.66,329.63,370,440,493.88];
const tau = 2*Math.PI;
function makeNoise(rate) {
  const white = new Float32Array(rate), pink = white.slice(), brown = white.slice();
  let a=0,b=0,c=0,d=0;
  for(let i=0;i<rate;i++){
    const w=white[i]=Math.random()*2-1;
    a=.99765*a+w*.099046; b=.963*b+w*.2965164; c=.57*c+w*1.0526913;
    pink[i]=(a+b+c+w*.1848)*.25;
    d=.991*d+w*.065;
    brown[i]=d;
  }
  return {white,pink,brown};
}

function impulse(ctx,white) {
  const ir=ctx.createBuffer(2,Math.floor(ctx.sampleRate*.48),ctx.sampleRate);
  for(let side=0;side<2;side++){
    const ch=ir.getChannelData(side);
    let lp=0;
    for(let i=0;i<ch.length;i++){
      const t=i/ctx.sampleRate;
      lp+=.32*(white[i+side*ch.length]-lp);
      ch[i]=lp*Math.min(1,t*180)*Math.exp(-12*t);
    }
    for(const ms of [16,31,53]) ch[Math.floor(ctx.sampleRate*(ms+side*3)/1000)]+=.7;
  }
  return ir;
}

function timbre(ctx,noise,kind,value,dur) {
  const rate=ctx.sampleRate;
  const buf=ctx.createBuffer(1,Math.ceil(rate*dur*1.05),rate);
  const y=buf.getChannelData(0);
  const f=Number(value);
  // 每个颗粒有独立的短起音及自然衰减。
  function grain(offset,span,render){
    const first=Math.round(offset*rate), last=Math.min(y.length,first+Math.round(span*rate));
    for(let i=first;i<last;i++){
      const t=(i-first)/rate;
      y[i]+=render(t,i)*Math.min(1,t/.004,(last-i)/(.009*rate));
    }
  }
  const {white,pink,brown}=noise;
  if(kind==="qin" || kind==="chime"){
    [...value].forEach((note,j)=>{
      const hz=scale[+note]*(kind==="chime"?2:1);
      grain(j*Math.min(.071,dur/value.length*.74),dur,t=>{
        const x=t*tau*hz;
        return Math.exp(-t*7)*(Math.sin(x)+.44*Math.sin(x*2.003)*Math.exp(-t*9)
          +.25*Math.sin(x*(kind==="qin"?3.012:2.71))*Math.exp(-t*16)+.14*Math.sin(x*4.02));
      });
    });
  } else if(kind==="blade" || kind==="gong" || kind==="dark"){
    const ratio=kind==="blade"?2.76:Math.SQRT2;
    grain(0,dur*1.05,t=>{
      const x=t*tau*f;
      const fm=Math.sin(x+Math.sin(x*ratio)*3.6*Math.exp(-t*32));
      return (fm+.52*Math.sin(x*(kind==="dark"?1.064:1.498))+.28*Math.sin(x*2.12))*Math.exp(-t*(kind==="blade"?10:5));
    });
  } else if(kind==="arrows" || kind==="volley" || kind==="wood"){
    const count=kind==="wood"?1:f===1500?3:9;
    for(let j=0;j<count;j++){
      const offset=(j+(j%3)*.13)*dur*.83/count;
      grain(offset,kind==="volley"?dur*.39:.115,(t,i)=>{
        const x=t*tau*f*(1+.047*j);
        return kind==="volley"?pink[(i+1237*j)%rate]*Math.sin(Math.PI*t/(dur*.39)):
          (Math.sin(x)+.48*Math.sin(2.36*x)+white[i]*.8)*Math.exp(-t*42);
      });
    }
  } else {
    let spark=0;
    for(let i=0;i<y.length;i++){
      const t=i/rate, u=i/y.length;
      spark=Math.random()<80/rate?1:spark*.987;
      switch(kind){
        case "hammer": case "crack": y[i]=white[i]*Math.exp(-t*55);break;
        case "roar": y[i]=brown[i]+.29*Math.tanh(4*(2*((t*72)%1)-1))*(1+.4*Math.sin(173*t));break;
        case "rumble": y[i]=brown[i]*(.72+.25*Math.cos(62*t))+.2*Math.sin(t*tau*53);break;
        case "crunch": y[i]=(pink[i]+white[i]*spark)*Math.exp(-t*13);break;
        case "fire": y[i]=brown[i]+.32*pink[i]+.52*white[i]*spark;break;
        case "water": case "hiss": y[i]=pink[i]*(.42+spark)+.12*Math.sin(t*tau*f)*spark;break;
        default: y[i]=pink[i]*Math.sin(Math.PI*u);
      }
    }
  }
  let peak=.001;
  for(const v of y) peak=Math.max(peak,Math.abs(v));
  for(let i=0;i<y.length;i++) y[i]/=peak;
  return buf;
}

const filters = {
  blade:["bandpass",1.15,1,5], wind:["bandpass",2.25,.45,4.7], silk:["bandpass",.52,1.45,1.3],
  water:["bandpass",1.6,.62,2], hiss:["bandpass",.48,1.32,3], fire:["lowpass",2.6,.48,1.4],
  hammer:["lowpass",1,.35,.8], crack:["highpass",.85,.36,.7], roar:["bandpass",1.8,.55,3.6],
  rumble:["lowpass",1.8,.65,1], crunch:["lowpass",3,.66,1], volley:["bandpass",1.8,.66,3]
};


export function createSfxEngine(options = {}) {
  const storage = options.storage;
  const key = options.key || AUDIO_SETTINGS_KEY;
  const timers = options.timers || null;
  const scheduleHostTimeout = timers?.setTimeout || ((fn, ms) => globalThis.setTimeout?.(fn, ms));
  const clearHostTimeout = timers?.clearTimeout || ((id) => globalThis.clearTimeout?.(id));
  let explicitMaxVoices =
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
  let noiseBuffer = null, colors, room, send, shortSend;
  const samples=new Map();
  const wet=Math.min(.4,Math.max(0,Number.isFinite(options.wet)?options.wet:.105));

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
        if (masterGain.gain.setTargetAtTime) masterGain.gain.setTargetAtTime(target,now,.006);
        else masterGain.gain.setValueAtTime(target, now);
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
        for (const [key,value] of Object.entries({threshold:-13,knee:7,ratio:16,attack:.003,release:.145})) {
          if(compressor[key]) compressor[key].value=value;
        }
        masterGain.connect(compressor);
        // 压缩器存在前视与起控时间，末级软限幅兜住同帧叠加的极短瞬态。
        if (audioCtx.createWaveShaper) {
          const ceiling=audioCtx.createWaveShaper();
          ceiling.curve=Float32Array.from({length:2049},(_,i)=>.92*Math.tanh((i/1024-1)/.92));
          compressor.connect(ceiling);
          ceiling.connect(audioCtx.destination);
        } else compressor.connect(audioCtx.destination);
      } else {
        masterGain.connect(audioCtx.destination);
      }
      colors=makeNoise(audioCtx.sampleRate || 44100);
      if(wet && audioCtx.createConvolver) {
        try {
          room=audioCtx.createConvolver();
          room.buffer=impulse(audioCtx,colors.white);
          send=audioCtx.createGain();
          send.gain.value=wet;
          shortSend=audioCtx.createGain();
          shortSend.gain.value=.09;
          shortSend.connect(send);
          send.connect(room);
          room.connect(masterGain);
        } catch { send=null; room=null; }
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
      clearHostTimeout(id);
    }
    scheduledTimers.clear();
  }

  function stopAll() {
    generation += 1;
    clearScheduledTimers();
    for (const voice of [...activeVoices]) {
      try {
        voice.stop("cancelled");
      } catch {
        // 安全忽略已停止节点
      }
    }
    activeVoices.clear();
  }

  function recordCueEvent(entry) {
    scheduledCueLog.push(entry);
    if (scheduledCueLog.length > 96) {
      scheduledCueLog.shift();
    }
  }

  // [P1-03] 窗口从桌面(12)缩小至移动端(8)或满载时，循环按优先级淘汰多余声部直至满足当前上限
  function enforceVoiceLimit(targetMax = getVoiceLimit()) {
    let evicted = 0;
    while (activeVoices.size > targetMax) {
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
      if (!lowest) break;
      try {
        lowest.stop("evicted");
      } catch {
        // ignore
      }
      activeVoices.delete(lowest);
      evicted += 1;
    }
    return evicted;
  }

  function evictIfNeeded(incomingPriority) {
    const limit = getVoiceLimit();
    if (activeVoices.size > limit) {
      enforceVoiceLimit(limit);
    }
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
        lowest.stop("evicted");
      } catch {
        // ignore
      }
      activeVoices.delete(lowest);
      return true;
    }
    return false;
  }

  function registerVoice({
    sourceNode,
    nodesToDisconnect,
    envGain,
    priority,
    startAt,
    endAt,
    delay,
    dur,
    cueName = "voice",
    phase = null,
    onCueStatus = null
  }) {
    const genSnapshot = generation;
    const nowCtx = audioCtx?.currentTime || 0;
    const initialStatus = delay > 0.005 || startAt > nowCtx + 0.005 ? "scheduled" : "played";
    const cueRecord = {
      cue: cueName,
      phase,
      startAt,
      endAt,
      delayMs: Math.round(delay * 1000),
      priority,
      status: initialStatus
    };
    recordCueEvent(cueRecord);

    const cleanupNodes = () => {
      for (const n of nodesToDisconnect) {
        try {
          n?.disconnect?.();
        } catch {
          // ignore
        }
      }
    };

    const voice = {
      cue: cueName,
      priority,
      createdAt: startAt,
      endAt,
      gen: genSnapshot,
      stop(reason = "cancelled") {
        const curAudio = audioCtx?.currentTime || 0;
        const alreadyStarted = audioCtx?.state === "running" && curAudio >= startAt && cueRecord.status !== "failed";
        if (reason === "evicted" || reason === "cancelled") {
          cueRecord.status = alreadyStarted ? "played" : reason;
          if (!alreadyStarted && typeof onCueStatus === "function") {
            try {
              onCueStatus({ cue: cueName, phase, priority, status: reason });
            } catch {
              // ignore
            }
          }
        }
        if (alreadyStarted && envGain?.gain?.cancelAndHoldAtTime && curAudio < endAt) {
          try {
            envGain.gain.cancelAndHoldAtTime(curAudio);
            envGain.gain.linearRampToValueAtTime(0,curAudio+.006);
            sourceNode.onended=cleanupNodes;
            sourceNode.stop(curAudio+.007);
            activeVoices.delete(voice);
            return;
          } catch { /* 旧版浏览器回退 */ }
        }
        try {
          envGain?.gain?.cancelScheduledValues?.(curAudio);
        } catch {
          // ignore
        }
        try {
          sourceNode.stop?.();
        } catch {
          // ignore already stopped
        }
        cleanupNodes();
        activeVoices.delete(voice);
      }
    };
    activeVoices.add(voice);
    if (activeVoices.size > peakVoices) {
      peakVoices = activeVoices.size;
    }

    sourceNode.onended = () => {
      if (genSnapshot !== generation) return;
      if (cueRecord.status === "scheduled") cueRecord.status = "played";
      activeVoices.delete(voice);
      cleanupNodes();
    };

    try {
      sourceNode.start?.(startAt);
      sourceNode.stop?.(endAt + 0.025);
    } catch {
      // [P2-04 / R2-E] start/stop 异常路径彻底释放已连接节点、停止已启动节点并通知失败
      cueRecord.status = "failed";
      try {
        sourceNode.stop?.();
      } catch {
        // ignore
      }
      cleanupNodes();
      activeVoices.delete(voice);
      if (typeof onCueStatus === "function") {
        try {
          onCueStatus({ cue: cueName, phase, priority, status: "failed" });
        } catch {
          // ignore
        }
      }
      return false;
    }

    // [R2.1] 真实 start/stop 成功后再回调通知预约/起播状态，确保主重击成功与普通音层完全解耦
    if (typeof onCueStatus === "function") {
      try {
        onCueStatus({ cue: cueName, phase, priority, status: initialStatus });
      } catch {
        // ignore
      }
    }

    // [P2-04 / R2-E] 兜底清理检查 AudioContext 状态与真实音频时钟，suspended 期间绝不提前摘除管理记录
    const cleanupMs = Math.max(60, Math.round((delay + dur + 0.1) * 1000));
    const tid = scheduleHostTimeout(() => {
      scheduledTimers.delete(tid);
      if (genSnapshot !== generation || !activeVoices.has(voice)) return;
      const ctxNow = audioCtx?.currentTime;
      const isSuspended = audioCtx?.state === "suspended";
      if (isSuspended) {
        return;
      }
      if (typeof ctxNow === "number" && ctxNow >= endAt + 0.02) {
        if (cueRecord.status === "scheduled") cueRecord.status = "played";
        try {
          sourceNode.stop?.();
        } catch {
          // ignore
        }
        cleanupNodes();
        activeVoices.delete(voice);
      }
    }, cleanupMs);
    if (tid !== undefined && tid !== null) {
      scheduledTimers.add(tid);
    }
    return true;
  }

  function connectOutputChain(ctx, envGain, { saturate = false, pan = 0, distant = false }) {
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
    if(send) tail.connect(distant ? send : shortSend);
    return nodes;
  }

  function spawnOscVoice(ctx, { wave = "triangle", distant=false, startFreq, endFreq, startAt, endAt, delay, dur, peakGain, attack = 0.008, filterFreq = null, saturate = false, pan = 0, priority = 2, cueName = "tone", phase = null, onCueStatus = null }) {
    if (typeof ctx.createOscillator !== "function") return false;
    if (!evictIfNeeded(priority)) {
      recordCueEvent({ cue: cueName, phase, startAt, delayMs: Math.round(delay * 1000), priority, status: "failed" });
      onCueStatus?.({ cue: cueName, phase, priority, status: "failed" });
      return false;
    }

    const osc = ctx.createOscillator();
    osc.type = wave;
    const f0 = Math.max(32, startFreq);
    const f1 = Math.max(32, wave === "sine" && f0<200 ? endFreq ?? f0 : f0);
    osc.frequency?.setValueAtTime?.(f0, startAt);
    if (Math.abs(f1 - f0) > 0.5) {
      osc.frequency?.exponentialRampToValueAtTime?.(f1, startAt+Math.min(.14,dur*.83));
    }

    const envGain = ctx.createGain();
    const atk = Math.min(Math.max(.004, attack), dur * 0.25);
    const rel = dur*.85;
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
    nodes.push(...connectOutputChain(ctx, envGain, { saturate, pan, distant }));

    return registerVoice({ sourceNode: osc, nodesToDisconnect: nodes, envGain, priority, startAt, endAt, delay, dur, cueName, phase, onCueStatus });
  }

  function spawnNoiseVoice(ctx, { filterType = "bandpass", startFreq = 1200, endFreq = 400, q = 1.6, startAt, endAt, delay, dur, peakGain, attack = 0.005, saturate = false, pan = 0, priority = 2, cueName = "noise", phase = null, onCueStatus = null }) {
    const buf = ensureNoiseBuffer(ctx);
    if (!buf || typeof ctx.createBufferSource !== "function") return false;
    if (!evictIfNeeded(priority)) {
      recordCueEvent({ cue: cueName, phase, startAt, delayMs: Math.round(delay * 1000), priority, status: "failed" });
      onCueStatus?.({ cue: cueName, phase, priority, status: "failed" });
      return false;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const envGain = ctx.createGain();
    const atk = Math.min(Math.max(.004, attack), dur * 0.22);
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

    return registerVoice({ sourceNode: src, nodesToDisconnect: nodes, envGain, priority, startAt, endAt, delay, dur, cueName, phase, onCueStatus });
  }

  function playLayer(ctx, layer, opts) {
    const {
      pitchScale = 1,
      gainScale = 1,
      fallbackPriority = 2,
      timeScale = 1,
      durationSec = null,
      startPhase = 0,
      schedulingLead = 0.006,
      skipImpactCues = false,
      onCueStatus = null
    } = opts;

    // 恢复或中途切换倍速时绝不补播已过去的拍点
    if (typeof layer.phase === "number" && layer.phase + 0.001 < startPhase) {
      return false;
    }
    const priority = layer.priority || fallbackPriority;
    // [R2-A] 若主重击已由真实事件消费，视觉进度落后时重排绝不再次预约核心重击音层
    if (skipImpactCues && (priority >= 5 || layer.impact)) {
      return false;
    }

    const now = ctx.currentTime || 0;
    const delay =
      typeof layer.phase === "number" && durationSec !== null
        ? Math.max(0, (layer.phase - startPhase) * durationSec)
        : Math.max(0, (layer.delay || 0) * timeScale);
    const dur = Math.max(0.032, (layer.dur || 0.14) * (speed >= 4 ? 0.68 : speed >= 2 ? 0.84 : 1));
    // 让鼓膜/拨弦起音及压缩器前视落在命中帧；同一次施法共享时钟原点。
    const lead = layer.value && (priority===5 || layer.impact) ? -.012 : schedulingLead;
    const startAt = Math.max(now+.001, (opts.anchor ?? now)+lead+delay);
    const endAt = startAt + dur;
    const peakGain = Math.max(0.01, Math.min(0.88, (layer.gain || 0.22) * gainScale * (layer.value ? 1 : .64)));
    const cueName = layer.cue || layer.kind;
    if (layer.value) {
      if(layer.kind==="drum") {
        return spawnOscVoice(ctx,{wave:"sine",distant:opts.epic, startFreq:Number(layer.value),endFreq:43*pitchScale,
          startAt,endAt,delay,dur,peakGain,attack:.005,priority,cueName,phase:layer.phase,onCueStatus});
      }
      if(!evictIfNeeded(priority)) {
        onCueStatus?.({cue:cueName,phase:layer.phase,priority,status:"failed"});
        return false;
      }
      const key=[layer.kind,layer.value,layer.dur].join("/");
      if(!samples.has(key)) samples.set(key,timbre(ctx,colors,layer.kind,layer.value,layer.dur));
      const sourceNode=ctx.createBufferSource();
      sourceNode.buffer=samples.get(key);
      if(sourceNode.playbackRate) sourceNode.playbackRate.value=pitchScale;
      const envGain=ctx.createGain();
      const nodes=[sourceNode];
      const spec=filters[layer.kind];
      const boost=spec ? (layer.kind==="wind"||layer.kind==="volley"?4:2) : 1;
      const amp=peakGain*boost;
      const attack=["silk","wind","water","hiss"].includes(layer.kind)?dur*.24:.004;
      envGain.gain.setValueAtTime(.0001,startAt);
      envGain.gain.linearRampToValueAtTime?.(amp,startAt+attack);
      const sustain=priority===5 ? amp*.34 : amp;
      envGain.gain.exponentialRampToValueAtTime?.(sustain,startAt+Math.max(attack,dur*.27));
      envGain.gain.setValueAtTime(sustain,endAt-dur*.38);
      envGain.gain.exponentialRampToValueAtTime?.(.0001,endAt);
      if(spec && ctx.createBiquadFilter){
        const [type,from,to,q]=spec;
        const filter=ctx.createBiquadFilter();
        filter.type=type;
        const hz=Number(layer.value)*pitchScale;
        filter.frequency.setValueAtTime(hz*from,startAt);
        filter.frequency.exponentialRampToValueAtTime?.(hz*to,endAt);
        filter.Q?.setValueAtTime?.(q,startAt);
        filter.Q?.exponentialRampToValueAtTime?.(.75,endAt);
        sourceNode.connect(filter);
        filter.connect(envGain);
        nodes.push(filter);
      } else sourceNode.connect(envGain);
      nodes.push(...connectOutputChain(ctx,envGain,{pan:layer.pan,distant:opts.epic}));
      return registerVoice({sourceNode,nodesToDisconnect:nodes,envGain,priority,startAt,endAt,delay,dur,
        cueName,phase:layer.phase,onCueStatus});
    }
    const isTightBudget = getVoiceLimit() <= MAX_MOBILE_VOICES;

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
        attack: 0.004,
        saturate: Boolean(layer.saturate),
        pan: layer.pan || 0,
        priority,
        cueName,
        phase: layer.phase ?? null,
        onCueStatus
      });
      if (layer.punchFreq && speed < 4 && !isTightBudget) {
        spawnOscVoice(ctx, {
          wave: "triangle",
          startFreq: layer.punchFreq * pitchScale,
          endFreq: Math.max(60, layer.punchFreq * 0.42 * pitchScale),
          startAt,
          endAt: startAt + Math.min(dur * 0.65, 0.095),
          delay,
          dur: Math.min(dur * 0.65, 0.095),
          peakGain: peakGain * 0.52,
          attack: 0.004,
          saturate: Boolean(layer.saturate),
          pan: layer.pan || 0,
          priority: Math.max(2, priority - 1),
          cueName: `${cueName}-punch`,
          phase: layer.phase ?? null,
          onCueStatus: null
        });
      }
      return ok1;
    }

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
        attack: 0.004,
        saturate: false,
        pan: layer.pan || 0,
        priority,
        cueName,
        phase: layer.phase ?? null,
        onCueStatus
      });
    }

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
        priority,
        cueName,
        phase: layer.phase ?? null,
        onCueStatus
      });
    }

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
      priority,
      cueName,
      phase: layer.phase ?? null,
      onCueStatus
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

    const anchor = ctx.currentTime || 0;
    let anyScheduled = false;
    for (const layer of preset.layers.flatMap(l=>l.accent?[l,l.accent]:[l])) {
      if (actualHits !== null && typeof layer.hitIndex === "number" && layer.hitIndex > actualHits) {
        continue;
      }
      const ok = playLayer(ctx, layer, {
        anchor, epic:preset.stars===5,
        pitchScale,
        gainScale,
        fallbackPriority,
        timeScale,
        durationSec,
        startPhase,
        skipImpactCues: Boolean(opts.skipImpactCues),
        onCueStatus: opts.onCueStatus || null
      });
      if (ok) anyScheduled = true;
    }
    return anyScheduled;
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
      pitchScale:pitchScale*(.975+.05*Math.random()),
      gainScale,
      durationMs,
      startPhase: extra.startPhase || 0,
      actualHits: skillId === "pao_xiao" ? extra.actualHits || 3 : null,
      skipImpactCues: Boolean(extra.skipImpactCues),
      onCueStatus: extra.onCueStatus || null
    });

    // 关羽破武强化附加一次短促高阶龙鸣金属泛音（单声部，确保移动端总声部 ≤ 7 零自淘汰，严禁二次重击）
    if (ok && skillId === "wu_sheng" && extra.bonusActive && audioCtx && !muted && !paused) {
      playLayer(
        audioCtx,
        { kind:"chime", value:"5", cue: "bonus-overtone", phase: 0.60, dur: 0.16, gain: 0.09, priority: 3 },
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
    samples.clear();
    colors = room = send = shortSend = null;
  }

  function setMaxVoices(nextLimit) {
    explicitMaxVoices = Number.isInteger(nextLimit) && nextLimit > 0 ? nextLimit : null;
    enforceVoiceLimit(getVoiceLimit());
  }

  return {
    unlock,
    playSkill,
    playCommon,
    setMuted,
    setVolume,
    setSpeed,
    setMaxVoices,
    enforceVoiceLimit,
    pause,
    resume,
    stopAll,
    destroy,
    getCurrentTime: () => (audioCtx ? audioCtx.currentTime || 0 : 0),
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
      recentCues: scheduledCueLog.map((c) => {
        const curT = audioCtx?.currentTime || 0;
        const liveStatus =
          c.status === "scheduled" && audioCtx?.state === "running" && curT >= c.startAt
            ? "played"
            : c.status;
        return { ...c, status: liveStatus };
      })
    })
  };
}

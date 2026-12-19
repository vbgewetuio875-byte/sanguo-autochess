import { getSkillTimeline } from "../src/ui/skill-timeline.js";
// MVP-1.5 表现层自动化测试（A组 立绘与降级 6项 / B组 VFX 8项 / C组 SFX 8项 / D组 表现层与战斗隔离 4项 = 26项）

import {
  DEFAULT_PLAYER_FORMATION,
  HEROES,
  HERO_MAP,
  PRESET_ENEMY_FORMATION
} from "../src/core/heroes.js";
import { runBattle } from "../src/core/battle.js";
import { STORAGE_KEY } from "../src/storage/save.js";
import {
  PORTRAIT_HERO_IDS,
  PORTRAIT_MAP,
  bindPortraitFallbacks,
  getFactionTheme,
  getPortraitUrl,
  preloadPortraits,
  renderQualityFrameSvg,
  renderPortraitMarkup
} from "../src/ui/portraits.js";
import { SKILL_VFX_PRESETS, getSkillVfxPreset } from "../src/ui/vfx-presets.js";
import { createVfxEngine } from "../src/ui/vfx.js";
import { SKILL_SFX_PRESETS, getSkillSfxPreset } from "../src/ui/sfx-presets.js";
import {
  AUDIO_SETTINGS_KEY,
  clampVolume,
  createSfxEngine
} from "../src/ui/sfx.js";
import { createPresentationCoordinator } from "../src/ui/presentation.js";
import { createPlaybackController } from "../src/ui/playback.js";
import { createFormationView, campBondStrip, campBondDetail } from "../src/ui/formation.js";
import { assert, assertDeepEqual, assertEqual, test } from "./runner.js";

function createFakeCanvasContext() {
  const ops = [];
  const noop = () => {};
  return {
    ops,
    save: noop,
    restore: noop,
    clearRect: () => ops.push("clearRect"),
    setTransform: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    createRadialGradient: () => ({ addColorStop: noop }),
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    arc: noop,
    ellipse: noop,
    fillRect: noop,
    stroke: () => ops.push("stroke"),
    fill: () => ops.push("fill"),
    setLineDash: noop,
    createLinearGradient: () => ({ addColorStop: noop })
  };
}

function createFakeAudioContext({ rejectResume = false } = {}) {
  const stats = {
    oscillators: 0,
    bufferSources: 0,
    scheduledStops: 0,
    immediateStops: 0,
    resumed: 0,
    closed: 0
  };
  class FakeAudioContext {
    constructor() {
      this.state = "suspended";
      this.currentTime = 0;
      this.sampleRate = 44100;
      this.destination = {};
    }
    resume() {
      stats.resumed += 1;
      if (rejectResume) return Promise.reject(new Error("Autoplay blocked"));
      this.state = "running";
      return Promise.resolve();
    }
    close() {
      stats.closed += 1;
      return Promise.resolve();
    }
    createGain() {
      return {
        gain: {
          value: 1,
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          exponentialRampToValueAtTime() {}
        },
        connect() {},
        disconnect() {}
      };
    }
    createDynamicsCompressor() {
      return { connect() {}, disconnect() {} };
    }
    createBiquadFilter() {
      return {
        type: "lowpass",
        Q: { value: 1 },
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        disconnect() {}
      };
    }
    createBuffer(channels, length) {
      const arr = new Float32Array(length);
      return { getChannelData: () => arr };
    }
    createOscillator() {
      stats.oscillators += 1;
      return {
        type: "sine",
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        disconnect() {},
        start() {},
        stop(when) {
          if (when === undefined) stats.immediateStops += 1;
          else stats.scheduledStops += 1;
        }
      };
    }
    createBufferSource() {
      stats.bufferSources += 1;
      return {
        buffer: null,
        connect() {},
        disconnect() {},
        start() {},
        stop(when) {
          if (when === undefined) stats.immediateStops += 1;
          else stats.scheduledStops += 1;
        }
      };
    }
  }
  return { Ctor: FakeAudioContext, stats };
}

// ===== A 组：立绘与映射（A01–A06） =====

test("MVP-1.5 立绘[A组]", "[A01] 38 名现有武将全部拥有立绘映射且品质边框覆盖各阵营", () => {
  assertEqual(HEROES.length, 38);
  assertEqual(PORTRAIT_HERO_IDS.length, 38);
  for (const h of HEROES) {
    const url = getPortraitUrl(h.id);
    assert(Boolean(url) && url.endsWith(`assets/portraits/${h.id}.png`), `${h.name} 必须有本地立绘映射`);
    const theme = getFactionTheme(h.faction);
    assertEqual(theme.label, h.faction, `${h.name} 国籍映射必须准确`);
    assert(renderQualityFrameSvg(h.stars).includes("<svg"), `${h.faction} 华丽边框必须生成有效 SVG`);
  }
});

test("MVP-1.5 立绘[A组]", "[A02] 立绘路径为 GitHub Pages 兼容相对路径、正常渲染零隐藏文字节点且预加载安全", () => {
  const url = getPortraitUrl("guanyu", "../");
  assertEqual(url, "../assets/portraits/guanyu.png");
  const html = renderPortraitMarkup({ heroId: "guanyu", name: "关羽", emblem: "关", color: "#15803d" });
  assert(html.includes('src="./assets/portraits/guanyu.png"'), "应渲染相对路径立绘 img");
  assert(!html.includes("portrait-fallback-emblem"), "[P2-01] 正常渲染不应在画框 DOM 中预置隐藏文字纹章节点");
  assert(html.includes('data-fallback-emblem="关"'), "应通过 data 属性缓存降级纹章以供按需创建");

  // 预加载在无 Image 构造函数环境下安全返回不报错
  const noImg = preloadPortraits(PORTRAIT_HERO_IDS, { ImageCtor: null });
  assertEqual(noImg.scheduled, 0);
});

test("MVP-1.5 立绘[A组]", "[A03] 14 张立绘映射键值完整且与 HERO_MAP 一一对应（零遗漏/零孤立）", () => {
  const keys = Object.keys(PORTRAIT_MAP).sort();
  const heroIds = HEROES.map((h) => h.id).sort();
  assertDeepEqual(keys, heroIds, "PORTRAIT_MAP 必须与 14 名武将 ID 严格一一对应");
  for (const k of keys) {
    assert(PORTRAIT_MAP[k].startsWith("assets/portraits/") && PORTRAIT_MAP[k].endsWith(".png"));
  }
});

test("MVP-1.5 立绘[A组]", "[A04] 未知 heroId 与原型链属性安全降级为文字纹章不抛异常", () => {
  for (const badId of [null, undefined, "", "unknown_hero", "__proto__", "constructor", "toString"]) {
    assertEqual(getPortraitUrl(badId), null, `非法 heroId=${String(badId)} 必须返回 null`);
    const markup = renderPortraitMarkup({ heroId: badId, name: "未知", emblem: "测" });
    assert(markup.includes("is-fallback"), "非法 heroId 必须直接渲染降级类 is-fallback");
    assert(!markup.includes("<img"), "非法 heroId 不得渲染破图 img 标签");
  }
});

test("MVP-1.5 立绘[A组]", "[A05] 图片加载失败切换文字纹章且防 onerror 无限递归", () => {
  if (typeof document === "undefined") return;
  const host = document.createElement("div");
  host.innerHTML = renderPortraitMarkup({
    heroId: "guanyu",
    name: "关羽",
    emblem: "关",
    basePath: "../",
    slotToken: "player-starter-0"
  });
  const unbind = bindPortraitFallbacks(host);
  const box = host.querySelector(".portrait-box");
  const img = host.querySelector("img");
  assert(!box.classList.contains("is-fallback"));

  img.dispatchEvent(new Event("error", { bubbles: false }));
  assert(box.classList.contains("is-fallback"), "图片报错后应立即切换文字纹章降级");
  assertEqual(img.dataset.fallbackApplied, "1");
  assertEqual(img.getAttribute("src"), null, "降级后应移除坏 src 避免默认破图图标");
  assertEqual(box.querySelector(".portrait-fallback-emblem")?.textContent, "关", "[P2-01] 报错时应动态创建降级文字纹章");

  // 二次派发 error 绝不递归也不抛异常
  img.dispatchEvent(new Event("error", { bubbles: false }));
  assert(box.classList.contains("is-fallback"));
  unbind();
});

test("MVP-1.5 立绘[A组]", "[A06] 后备替换后旧图片过期异步回调不会覆盖新武将立绘", () => {
  if (typeof document === "undefined") return;
  const host = document.createElement("div");
  host.innerHTML = renderPortraitMarkup({
    heroId: "guojia",
    name: "郭嘉",
    emblem: "嘉",
    basePath: "../",
    slotToken: "player-starter-2"
  });
  const unbind = bindPortraitFallbacks(host);
  const box = host.querySelector(".portrait-box");
  const staleImg = host.querySelector("img");

  // 模拟席位已由后备张飞接替（box 的 hero 与 token 更新）
  box.dataset.portraitHero = "zhangfei";
  box.dataset.portraitToken = "player-reserve-0";

  // 过期郭嘉图片此时回调 error：必须被忽略，绝不污染新上阵的张飞
  staleImg.dispatchEvent(new Event("error", { bubbles: false }));
  assert(!box.classList.contains("is-fallback"), "过期旧武将的异步 error 回调绝不得污染新替补立绘");
  unbind();
});

// ===== B 组：专属特效 VFX（B01–B08） =====

test("MVP-1.5 特效[B组]", "[B01] 38 个真实技能全部拥有专属 VFX 预设映射", () => {
  for (const hero of HEROES) {
    const preset = getSkillVfxPreset(hero.skill.id);
    assert(Boolean(preset), `${hero.name}·${hero.skill.name}(${hero.skill.id}) 必须存在专属 VFX 预设`);
    assertEqual(preset.heroId, hero.id);
  }
});

test("MVP-1.5 特效[B组]", "[B02] 12 个专属 VFX 预设与粒子运动均具备真实多帧物理轨迹差异（非仅字符串区分）", () => {
  const presets = Object.values(SKILL_VFX_PRESETS);
  assertEqual(presets.length, 12);
  const renderers = new Set(presets.map((p) => p.renderer));
  const particleModes = new Set(presets.map((p) => p.particleMode));
  const primaries = new Set(presets.map((p) => p.primary));
  const targetings = new Set(presets.map((p) => p.targeting));
  assertEqual(renderers.size, 12, "12 个技能必须各有独立几何渲染器，严禁同圆环换色");
  assertEqual(particleModes.size, 12, "12 个技能粒子运动模式必须各有差异");
  assert(primaries.size >= 10, "主色应具备高度视觉区分度");
  assert(targetings.size >= 4, "应覆盖单体、全体、自身、队友等多种真实作用形态");

  // [P1-03] 实际多帧步进，验证 12 种 particleMode 产生真实不同的物理轨迹特征
  const fakeCtx = createFakeCanvasContext();
  const fakeStage = { getBoundingClientRect: () => ({ width: 800, height: 400 }) };
  const fakeCanvas = { width: 800, height: 400, getContext: () => fakeCtx };
  const vfx = createVfxEngine({
    stageEl: fakeStage,
    canvas: fakeCanvas,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {}
  });
  vfx.init();

  const signatures = new Set();
  for (const p of presets) {
    vfx.clear();
    vfx.playSkill(p.id, { from: { x: 140, y: 200 }, targets: [{ x: 640, y: 200 }] });
    const snap0 = vfx.getDebugState().particleSnapshot;
    assert(snap0.length > 0 && snap0[0].mode === p.particleMode, `${p.id} 必须实际按 ${p.particleMode} 生成粒子`);
    vfx.step(0.06);
    vfx.step(0.06);
    const snap2 = vfx.getDebugState().particleSnapshot;
    assert(snap2.length > 0);
    // 收集多帧轨迹运动特征（起点、位移、角速度、重力、延迟波次）
    const sig = `${snap0[0].x},${snap0[0].y}->${snap2[0].x},${snap2[0].y}|g=${snap0[0].gravity}|w=${snap0[0].omega}|d=${snap0[1]?.delay ?? 0}`;
    signatures.add(sig);
  }
  assert(signatures.size >= 10, `12 技能多帧粒子轨迹应高度差异化（实测独立特征 ${signatures.size}）`);

  // 专项验证重力抛物（典韦）vs 螺旋轨道（赵云）vs 旋涡扩张（孙权）
  vfx.clear();
  vfx.playSkill("qiang_xi", { from: { x: 140, y: 200 }, targets: [{ x: 640, y: 200 }] });
  const dw0 = vfx.getDebugState().particleSnapshot[0];
  vfx.step(0.1);
  const dw1 = vfx.getDebugState().particleSnapshot[0];
  assert(dw0.gravity > 0 && dw1.vy > dw0.vy, "典韦强袭碎屑必须受重力向下加速");

  vfx.clear();
  vfx.playSkill("long_dan", { from: { x: 140, y: 200 }, targets: [{ x: 140, y: 200 }] });
  const zy0 = vfx.getDebugState().particleSnapshot[0];
  assert(zy0.omega !== 0, "赵云龙胆必须具备角速度螺旋轨道");
  vfx.destroy();
});

test("MVP-1.5 特效[B组]", "[B03] 无 DOM 环境安全初始化与调用不抛异常", () => {
  const vfx = createVfxEngine({ stageEl: null });
  assertEqual(vfx.init(), false);
  assertEqual(vfx.playSkill("wu_sheng", {}), false);
  assertEqual(vfx.playCommon("hit", {}), false);
  vfx.pause();
  vfx.resume();
  vfx.clear();
  vfx.destroy();
  assertEqual(vfx.getDebugState().destroyed, true);
});

test("MVP-1.5 特效[B组]", "[B04] Canvas 上下文不可用（返回 null 或抛错）安全降级", () => {
  const fakeStage = {
    querySelector: () => null,
    appendChild: () => {},
    getBoundingClientRect: () => ({ width: 800, height: 400 })
  };
  const badCanvas = { getContext: () => null };
  const vfx1 = createVfxEngine({ stageEl: fakeStage, canvas: badCanvas });
  assertEqual(vfx1.init(), false);
  assertEqual(vfx1.playSkill("huo_ji", {}), false);

  const throwCanvas = {
    getContext() {
      throw new Error("Canvas disabled");
    }
  };
  const vfx2 = createVfxEngine({ stageEl: fakeStage, canvas: throwCanvas });
  assertEqual(vfx2.init(), false);
});

test("MVP-1.5 特效[B组]", "[B05] 未知事件与未知技能不抛异常且绝不修改源事件对象", () => {
  const fakeCtx = createFakeCanvasContext();
  const fakeStage = { getBoundingClientRect: () => ({ width: 800, height: 400 }) };
  const fakeCanvas = { width: 800, height: 400, getContext: () => fakeCtx };
  const vfx = createVfxEngine({
    stageEl: fakeStage,
    canvas: fakeCanvas,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {}
  });
  vfx.init();
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx, sfx: null });
  const frozenUnknown = Object.freeze({ type: "future_unknown_event", payload: Object.freeze({ a: 1 }) });
  coord.handleEvent(frozenUnknown, 1);
  assertEqual(vfx.playSkill("non_existent_skill", {}), false);
  vfx.destroy();
});

test("MVP-1.5 特效[B组]", "[B06] 缺少施法者或目标席位坐标时安全渲染不崩溃", () => {
  const fakeCtx = createFakeCanvasContext();
  const fakeStage = { getBoundingClientRect: () => ({ width: 800, height: 400 }) };
  const fakeCanvas = { width: 800, height: 400, getContext: () => fakeCtx };
  const vfx = createVfxEngine({
    stageEl: fakeStage,
    canvas: fakeCanvas,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {}
  });
  vfx.init();
  for (const hero of HEROES) {
    assertEqual(vfx.playSkill(hero.skill.id, { from: null, targets: [] }), true);
  }
  vfx.step(0.05);
  vfx.step(0.5);
  vfx.destroy();
});

test("MVP-1.5 特效[B组]", "[B07] 暂停冻结动画并取消 rAF，恢复不重复触发效果", () => {
  let rafCount = 0;
  let cancelCount = 0;
  const fakeCtx = createFakeCanvasContext();
  const fakeStage = { getBoundingClientRect: () => ({ width: 800, height: 400 }) };
  const fakeCanvas = { width: 800, height: 400, getContext: () => fakeCtx };
  const vfx = createVfxEngine({
    stageEl: fakeStage,
    canvas: fakeCanvas,
    requestAnimationFrame: () => ++rafCount,
    cancelAnimationFrame: () => {
      cancelCount += 1;
    }
  });
  vfx.init();
  vfx.playSkill("wu_sheng", { from: { x: 100, y: 100 }, targets: [{ x: 600, y: 100 }] });
  assertEqual(vfx.getDebugState().activeEffects, 1);
  vfx.pause();
  assertEqual(vfx.getDebugState().paused, true);
  assertEqual(cancelCount, 1, "暂停时必须取消活跃 rAF");
  vfx.resume();
  assertEqual(vfx.getDebugState().paused, false);
  assertEqual(vfx.getDebugState().activeEffects, 1, "恢复后不得重复生成或丢失已有特效");
  vfx.destroy();
});

test("MVP-1.5 特效[B组]", "[B08] 重播与返回调用 clear/destroy 后活跃特效与粒子彻底归零", () => {
  let canceled = 0;
  const fakeCtx = createFakeCanvasContext();
  const fakeStage = { getBoundingClientRect: () => ({ width: 800, height: 400 }) };
  const fakeCanvas = { width: 800, height: 400, getContext: () => fakeCtx };
  const vfx = createVfxEngine({
    stageEl: fakeStage,
    canvas: fakeCanvas,
    requestAnimationFrame: () => 42,
    cancelAnimationFrame: () => {
      canceled += 1;
    }
  });
  vfx.init();
  vfx.playSkill("huo_ji", { from: { x: 100, y: 100 }, targets: [{ x: 600, y: 100 }, { x: 600, y: 200 }] });
  assert(vfx.getDebugState().activeEffects > 0 && vfx.getDebugState().activeParticles > 0);
  const genBefore = vfx.getDebugState().generation;
  vfx.clear();
  assertEqual(vfx.getDebugState().activeEffects, 0, "clear 后活跃特效必须归零");
  assertEqual(vfx.getDebugState().activeParticles, 0, "clear 后活跃粒子必须归零");
  assert(vfx.getDebugState().generation > genBefore, "clear 必须递增 playbackGeneration 使旧回调失效");
  assert(canceled >= 1);
  vfx.destroy();
});

// ===== C 组：Web Audio 音效（C01–C08） =====

test("MVP-1.5 音效[C组]", "[C01] 38 个真实技能全部拥有独立多层次 SFX 预设", () => {
  const signatures = new Set();
  for (const hero of HEROES) {
    const preset = getSkillSfxPreset(hero.skill.id);
    assert(Boolean(preset) && Array.isArray(preset.layers) && preset.layers.length >= 3, `${hero.name} 须至少含 3 层合成音效`);
    assertEqual(preset.heroId, hero.id);
    signatures.add(JSON.stringify(preset.layers));
  }
  assertEqual(signatures.size, HEROES.length, "38 个技能音效参数必须全部独立区分，严禁复用同一段音效");
});

test("MVP-1.5 音效[C组]", "[C02] 无 AudioContext 环境安全降级不抛异常", () => {
  const sfx = createSfxEngine({ AudioContextCtor: null, storage: null });
  assertEqual(sfx.playSkill("wu_sheng"), false);
  assertEqual(sfx.playCommon("hit"), false);
  assertEqual(sfx.getState().hasContext, false);
  sfx.destroy();
});

test("MVP-1.5 音效[C组]", "[C03] 音频解锁 resume() 被浏览器拒绝时异步断言捕获 false 且不阻塞战斗", async () => {
  const fake = createFakeAudioContext({ rejectResume: true });
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  const ok = await sfx.unlock();
  assertEqual(ok, false, "[P2-03] 真实等待 Promise 结果，resume 被拒时 unlock 必须返回 false");
  sfx.playSkill("wu_sheng");
  assert(fake.stats.resumed >= 1);
  sfx.destroy();
});

test("MVP-1.5 音效[C组]", "[C04] 静音状态绝不创建新的音频源节点", () => {
  const fake = createFakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  sfx.setMuted(true);
  assertEqual(sfx.playSkill("huo_ji"), false);
  assertEqual(sfx.playCommon("victory"), false);
  assertEqual(fake.stats.oscillators, 0, "静音期间绝不得创建 Oscillator");
  assertEqual(fake.stats.bufferSources, 0, "静音期间绝不得创建 BufferSource");
  assertEqual(sfx.getState().activeVoices, 0);
  sfx.destroy();
});

test("MVP-1.5 音效[C组]", "[C05] 静音后主动立即停止正在播放的音源（区分预约停止与立即停止）并清空定时器", () => {
  const fake = createFakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  assertEqual(sfx.playSkill("wu_sheng"), true);
  assert(sfx.getState().activeVoices > 0);
  assertEqual(fake.stats.immediateStops, 0, "正常播音阶段仅预约未来结束，不应提前调用无参立即 stop()");
  assert(fake.stats.scheduledStops > 0, "正常播音应预约未来结束时间");
  sfx.setMuted(true);
  assertEqual(sfx.getState().activeVoices, 0, "静音后活跃音源必须立即归零");
  assertEqual(sfx.getState().pendingTimers, 0, "静音后挂起清理定时器必须归零");
  assert(fake.stats.immediateStops > 0, "[P2-03] 静音动作必须主动调用无参 stop() 立即停止旧音源");
  sfx.destroy();
});

test("MVP-1.5 音效[C组]", "[C06] 音量输入边界截断与非法值安全忽略", () => {
  assertEqual(clampVolume(-0.5), 0);
  assertEqual(clampVolume(2.8), 1);
  assertEqual(clampVolume(0.65), 0.65);
  assertEqual(clampVolume(NaN, 0.35), 0.35);
  assertEqual(clampVolume(Infinity, 0.35), 0.35);

  const sfx = createSfxEngine({ AudioContextCtor: null, storage: null });
  sfx.setVolume(0.7);
  assertEqual(sfx.getState().volume, 0.7);
  sfx.setVolume("not-a-number");
  assertEqual(sfx.getState().volume, 0.7, "非法音量值不得破坏已有合法音量");
  sfx.setVolume(99);
  assertEqual(sfx.getState().volume, 1);
  sfx.setVolume(-10);
  assertEqual(sfx.getState().volume, 0);
  sfx.destroy();
});

test("MVP-1.5 音效[C组]", "[C07] localStorage 不可用或抛错时安全回退内存设置，且绝不覆盖编队存档", () => {
  const brokenStorage = {
    getItem() {
      throw new Error("SecurityError");
    },
    setItem() {
      throw new Error("QuotaExceededError");
    }
  };
  const sfxBroken = createSfxEngine({ AudioContextCtor: null, storage: brokenStorage });
  sfxBroken.setMuted(true);
  sfxBroken.setVolume(0.5);
  assertEqual(sfxBroken.getState().muted, true);
  assertEqual(sfxBroken.getState().volume, 0.5);
  sfxBroken.destroy();

  // 验证使用独立 AUDIO_SETTINGS_KEY，不碰编队存档键 STORAGE_KEY
  const map = new Map([[STORAGE_KEY, '{"version":2,"keep":true}']]);
  const memStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v))
  };
  const sfxMem = createSfxEngine({ AudioContextCtor: null, storage: memStorage });
  sfxMem.setVolume(0.8);
  assert(map.has(AUDIO_SETTINGS_KEY), "应写入独立音频配置键");
  assertEqual(map.get(STORAGE_KEY), '{"version":2,"keep":true}', "绝不得覆盖已有编队存档键");
  sfxMem.destroy();
});

test("MVP-1.5 音效[C组]", "[C08] 重播与离场后 stopAll/destroy 不残留旧音频调度", () => {
  const fake = createFakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  sfx.playSkill("jian_xiong");
  sfx.playSkill("zhi_heng");
  assert(sfx.getState().activeVoices > 0);
  sfx.stopAll();
  assertEqual(sfx.getState().activeVoices, 0);
  assertEqual(sfx.getState().pendingTimers, 0);
  sfx.destroy();
  assertEqual(sfx.getState().destroyed, true);
  assertEqual(sfx.playSkill("wu_sheng"), false, "销毁后不得继续发声");
});

// ===== D 组：表现层与战斗隔离（D01–D04） =====

test("MVP-1.5 隔离[D组]", "[D01] 开关 VFX 前后固定种子 #20261212 完整战斗事件流逐字一致", () => {
  const fakeCtx = createFakeCanvasContext();
  const vfx = createVfxEngine({
    stageEl: { getBoundingClientRect: () => ({ width: 800, height: 400 }) },
    canvas: { width: 800, height: 400, getContext: () => fakeCtx },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {}
  });
  vfx.init();
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx, sfx: null });

  const runOn = runBattle({ playerFormation: DEFAULT_PLAYER_FORMATION, enemyFormation: PRESET_ENEMY_FORMATION, seed: 20261212, heroMap: HERO_MAP });
  coord.setEnabled({ vfx: true });
  for (const ev of runOn.events) coord.handleEvent(ev, 1);

  coord.setEnabled({ vfx: false });
  const runOff = runBattle({ playerFormation: DEFAULT_PLAYER_FORMATION, enemyFormation: PRESET_ENEMY_FORMATION, seed: 20261212, heroMap: HERO_MAP });
  for (const ev of runOff.events) coord.handleEvent(ev, 1);

  assertEqual(runOn.winner, "enemy");
  assertEqual(runOn.rounds, 13);
  assertEqual(runOn.events.length, 431);
  assertDeepEqual(runOff.events, runOn.events, "开关 VFX 绝不得改变任何战斗事件");
  vfx.destroy();
});

test("MVP-1.5 隔离[D组]", "[D02] 开关 SFX 与静音前后完整战斗事件流逐字一致", () => {
  const fake = createFakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx: null, sfx });

  const runUnmuted = runBattle({ playerFormation: DEFAULT_PLAYER_FORMATION, enemyFormation: PRESET_ENEMY_FORMATION, seed: 20261212, heroMap: HERO_MAP });
  sfx.setMuted(false);
  for (const ev of runUnmuted.events) coord.handleEvent(ev, 2);

  sfx.setMuted(true);
  const runMuted = runBattle({ playerFormation: DEFAULT_PLAYER_FORMATION, enemyFormation: PRESET_ENEMY_FORMATION, seed: 20261212, heroMap: HERO_MAP });
  for (const ev of runMuted.events) coord.handleEvent(ev, 2);

  assertDeepEqual(runMuted.events, runUnmuted.events, "开关音效绝不得改变任何战斗事件");
  sfx.destroy();
});

test("MVP-1.5 隔离[D组]", "[D03] 倍速切换、暂停恢复与重播均不修改冻结后的战斗事件对象与结果", () => {
  const fakeCtx = createFakeCanvasContext();
  const fake = createFakeAudioContext();
  const vfx = createVfxEngine({
    stageEl: { getBoundingClientRect: () => ({ width: 800, height: 400 }) },
    canvas: { width: 800, height: 400, getContext: () => fakeCtx },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {}
  });
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  vfx.init();
  const coord = createPresentationCoordinator({ battlefieldView: null, vfx, sfx });

  const battle = runBattle({ playerFormation: DEFAULT_PLAYER_FORMATION, enemyFormation: PRESET_ENEMY_FORMATION, seed: 20261212, heroMap: HERO_MAP });
  const beforeJson = JSON.stringify(battle.events);
  const frozenEvents = battle.events.map((e) => Object.freeze({ ...e }));

  for (const spd of [1, 2, 4]) {
    coord.clear();
    coord.setSpeed(spd);
    for (let i = 0; i < frozenEvents.length; i += 1) {
      if (i === 20) {
        coord.pause();
        coord.resume();
      }
      coord.handleEvent(frozenEvents[i], spd);
    }
  }
  assertEqual(JSON.stringify(battle.events), beforeJson, "表现层倍速/暂停/重播绝不得篡改原始战斗事件流");
  vfx.destroy();
  sfx.destroy();
});

test("MVP-1.5 隔离[D组]", "[D04] 减少动态效果模式（reducedMotion=true）完整渲染不抛错且不改变战斗结算", () => {
  const fakeCtx = createFakeCanvasContext();
  const vfx = createVfxEngine({
    stageEl: { getBoundingClientRect: () => ({ width: 800, height: 400 }) },
    canvas: { width: 800, height: 400, getContext: () => fakeCtx },
    reducedMotion: true,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {}
  });
  vfx.init();
  assertEqual(vfx.getDebugState().reducedMotion, true);
  for (const hero of HEROES) {
    vfx.playSkill(hero.skill.id, { from: { x: 120, y: 120 }, targets: [{ x: 640, y: 120 }] });
  }
  vfx.step(0.1);
  vfx.step(0.5);
  assert(fakeCtx.ops.includes("stroke"), "减少动态效果模式仍应绘制清晰的低干扰轮廓提示");
  assert(vfx.getDebugState().activeParticles <= 16, "减少动态效果模式粒子数必须严格受限");
  vfx.destroy();
});

// ===== MVP-1.5-R1 整改专项回归（P1-01 / P1-02 / P2-01 / P2-04） =====

test("MVP-1.5-R1 整改", "[P1-01] 后台切出统一暂停游标/VFX/SFX，且多暂停叠加（手动/浮层/后台）绝不误恢复", () => {
  if (typeof document === "undefined") return;
  const controlsEl = document.createElement("div");
  const logEl = document.createElement("div");
  const fakeCtx = createFakeCanvasContext();
  const fake = createFakeAudioContext();
  const vfx = createVfxEngine({
    stageEl: { getBoundingClientRect: () => ({ width: 800, height: 400 }) },
    canvas: { width: 800, height: 400, getContext: () => fakeCtx },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {}
  });
  vfx.init();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  const bfStub = { applyEvent() {}, clearEffects() {}, setPaused() {}, closeInspectModal() {} };
  const coord = createPresentationCoordinator({ battlefieldView: bfStub, vfx, sfx });
  const pb = createPlaybackController({
    controlsEl,
    logEl,
    battlefieldView: bfStub,
    presentation: coord,
    sfx,
    onBackToFormation() {}
  });

  const battle = runBattle({
    playerFormation: DEFAULT_PLAYER_FORMATION,
    enemyFormation: PRESET_ENEMY_FORMATION,
    seed: 20261212,
    heroMap: HERO_MAP
  });
  pb.loadBattle(battle, true);
  assertEqual(pb.getState().status, "playing");

  // 1) 播放中切入后台：立即暂停播放器、VFX 与 SFX；后台期间追加 VFX/SFX 必须被拒绝
  const cursorBefore = pb.getState().cursor;
  pb.setHiddenPaused(true);
  assertEqual(pb.getState().status, "paused");
  assertEqual(vfx.getDebugState().paused, true);
  assertEqual(sfx.getState().paused, true);
  assertEqual(vfx.playSkill("wu_sheng", {}), false, "后台暂停期间 VFX 队列不得继续追加积压");
  assertEqual(sfx.playSkill("wu_sheng"), false, "后台暂停期间不得创建新音源");
  assertEqual(pb.getState().cursor, cursorBefore, "后台期间事件游标不得推进");

  // 2) 返回前台恢复播放
  pb.setHiddenPaused(false);
  assertEqual(pb.getState().status, "playing", "无其他暂停原因时返回前台应恢复播放");

  // 3) 详情浮层打开期间切换前后台：关闭前后台仍不得误恢复
  pb.pauseForInspect();
  pb.setHiddenPaused(true);
  pb.setHiddenPaused(false);
  assertEqual(pb.getState().status, "paused", "详情浮层未关闭时切回前台绝不得自动恢复播放");
  pb.resumeFromInspect();
  assertEqual(pb.getState().status, "playing", "关闭详情浮层后恢复原播放状态");

  // 4) 用户手动暂停后切换前后台：必须保持手动暂停
  pb.pause("manual");
  pb.setHiddenPaused(true);
  pb.setHiddenPaused(false);
  assertEqual(pb.getState().status, "paused", "用户手动暂停后切回前台必须保持暂停");

  pb.stop();
  vfx.destroy();
  sfx.destroy();
});

test("MVP-1.5-R1 整改", "[P1-02] 编队页以「助战」替换「更多」，不再提供原更多入口", () => {
  if (typeof document === "undefined") return;
  const root = document.createElement("div");
  const view = createFormationView(
    root,
    {
      onAssign() {},
      onRemove() {},
      onSwapReserves() {},
      onSeedChange() {},
      onResetDefault() {},
      onClear() {},
      onStartBattle() {}
    },
    { basePath: "../" }
  );
  view.setState({ formation: DEFAULT_PLAYER_FORMATION, seed: 20261212 });
  assertEqual(root.querySelector("[data-cmd='more']"), null, "编队页不应再保留更多按钮");
  assertEqual(root.querySelector("[data-action='clear-formation']"), null, "原更多中的清空入口应移除");
  assertEqual(root.querySelector(".camp-tools"), null, "原更多弹层应移除");
  const assistBtn = root.querySelector("[data-cmd='assist']");
  assert(Boolean(assistBtn), "应存在助战按钮");
  assertEqual(assistBtn.textContent.trim(), "助战");
});

test("MVP-1.5-R1 整改", "[P2-04] 同国籍多武将华丽 SVG 边框渐变 ID 严格全局唯一不冲突", () => {
  const s1 = renderQualityFrameSvg(5);
  const s2 = renderQualityFrameSvg(5);
  const s3 = renderQualityFrameSvg(5);
  const ids = [...`${s1}${s2}${s3}`.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
  assertEqual(ids.length, 6, "3 个蜀国边框共应生成 6 个渐变 ID");
  assertEqual(new Set(ids).size, 6, "同国籍多武将同时渲染时 SVG 渐变 ID 不得重复");
});

// ===== MVP-1.5-R2 暂停生命周期专项回归（R2-01..R2-05，使用可控假定时器） =====

function createFakeTimers() {
  let seq = 0;
  let now = 0;
  const tasks = new Map();
  return {
    get activeCount() {
      return tasks.size;
    },
    setTimeout(fn, ms) {
      const id = ++seq;
      tasks.set(id, { fn, due: now + Math.max(0, ms) });
      return id;
    },
    clearTimeout(id) {
      tasks.delete(id);
    },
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

function createR2PlaybackRig({ initiallyHidden = false } = {}) {
  let pageHidden = initiallyHidden;
  const timers = createFakeTimers();
  const controlsEl = document.createElement("div");
  const logEl = document.createElement("div");
  const fakeCtx = createFakeCanvasContext();
  const fake = createFakeAudioContext();
  const vfx = createVfxEngine({
    stageEl: { getBoundingClientRect: () => ({ width: 800, height: 400 }) },
    canvas: { width: 800, height: 400, getContext: () => fakeCtx },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {}
  });
  vfx.init();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  const bfStub = { applyEvent() {}, clearEffects() {}, setPaused() {}, closeInspectModal() {} };
  const coord = createPresentationCoordinator({ battlefieldView: bfStub, vfx, sfx });
  const pb = createPlaybackController({
    controlsEl,
    logEl,
    battlefieldView: bfStub,
    presentation: coord,
    sfx,
    onBackToFormation() {},
    isPageHidden: () => pageHidden,
    timers
  });
  const sampleBattle = {
    seed: 20261212,
    winner: "player",
    events: [
      { type: "battle_start", round: 0, seed: 20261212, units: [], reserves: { player: [], enemy: [] } },
      { type: "skill_trigger", round: 1, actorId: "p0", actorName: "关羽", targetId: "e0", skillId: "wu_sheng", skillName: "武圣", skillType: "attack" },
      { type: "attack_action", round: 1, actorId: "p0", actorName: "关羽", targetId: "e0", targetName: "张飞", source: "normal", actionName: "普攻" },
      { type: "battle_end", round: 1, winner: "player" }
    ]
  };
  return {
    pb,
    vfx,
    sfx,
    fake,
    timers,
    sampleBattle,
    setHidden(val) {
      pageHidden = Boolean(val);
      pb.setHiddenPaused(pageHidden);
    },
    cleanup() {
      pb.stop();
      vfx.destroy();
      sfx.destroy();
    }
  };
}

test("MVP-1.5-R2 整改", "[R2-01] 后台期间调用 play() 保持暂停且零新增演出，回前台后仅启动一次", () => {
  if (typeof document === "undefined") return;
  const rig = createR2PlaybackRig();
  rig.pb.loadBattle(rig.sampleBattle, false);
  rig.setHidden(true);
  rig.pb.play();
  assertEqual(rig.pb.getState().status, "paused", "后台调用 play() 不得解除 hidden 保护");
  assertEqual(rig.timers.activeCount, 0, "后台期间严禁启动事件定时器");
  assertEqual(rig.vfx.getDebugState().activeEffects, 0, "后台期间不得新增 VFX");
  assertEqual(rig.fake.stats.oscillators, 0, "后台期间不得新增音源");

  rig.setHidden(false);
  assertEqual(rig.pb.getState().status, "playing", "回前台后按既有播放意图恢复播放");
  assertEqual(rig.timers.activeCount, 1, "回前台后仅启动单个事件定时器");
  rig.cleanup();
});

test("军帐", "三星及以上主将逐人加载对应全身立绘，头像保持原图，缺图回退", async () => {
  const root = document.createElement("div");
  const view = createFormationView(root, {}, { basePath: "../" });
  for (const hero of HEROES.filter(h => h.stars >= 3)) {
    view.setState({ formation: { starters: [{ mainId: hero.id, deputyIds: [] }], reserves: [] } });
    const art = root.querySelector(".commander img");
    await art.decode();
    assert(art.src.endsWith("/" + hero.id + "-full.png"), hero.name + "全身图缺失");
    assert(art.naturalHeight > art.naturalWidth, hero.name + "应使用竖幅全身图");
    assert(root.querySelector("[data-seat] img").src.endsWith("/portraits/" + hero.id + ".png"));
    art.dispatchEvent(new Event("error"));
    assert(art.src.endsWith("/portraits/" + hero.id + ".png"));
  }
});

test("MVP-1.5-R2 整改", "[R2-02] 详情浮层打开期间调用 play() 保持暂停，关闭浮层后才恢复", () => {
  if (typeof document === "undefined") return;
  const rig = createR2PlaybackRig();
  rig.pb.loadBattle(rig.sampleBattle, false);
  rig.pb.pauseForInspect();
  rig.pb.play();
  assertEqual(rig.pb.getState().status, "paused", "详情浮层打开期间调用 play() 不得解除 inspect 保护");
  assertEqual(rig.timers.activeCount, 0, "浮层期间不得启动事件定时器");

  rig.pb.resumeFromInspect();
  assertEqual(rig.pb.getState().status, "playing", "关闭详情浮层后应自动恢复播放");
  assertEqual(rig.timers.activeCount, 1);
  rig.cleanup();
});

test("MVP-1.5-R2 整改", "[R2-03] 后台期间调用 loadBattle 或 replay 必须保留后台保护，不启动定时器/VFX/SFX", () => {
  if (typeof document === "undefined") return;
  const rig = createR2PlaybackRig({ initiallyHidden: true });
  rig.pb.loadBattle(rig.sampleBattle, true);
  assertEqual(rig.pb.getState().status, "paused", "后台 loadBattle(autoStart=true) 必须保持暂停");
  assertEqual(rig.timers.activeCount, 0);
  assertEqual(rig.vfx.getDebugState().paused, true);
  assertEqual(rig.sfx.getState().paused, true);

  rig.pb.replay();
  assertEqual(rig.pb.getState().status, "paused", "后台 replay() 必须继续保留后台保护");
  assertEqual(rig.timers.activeCount, 0);
  assertEqual(rig.fake.stats.oscillators, 0);

  rig.setHidden(false);
  assertEqual(rig.pb.getState().status, "playing", "切回前台后正常开始播放");
  assertEqual(rig.timers.activeCount, 1);
  rig.cleanup();
});

test("MVP-1.5-R2 整改", "[R2-04] 后台暂停后跨越多个事件定时周期（6000ms），游标零推进、音源与特效零增长", () => {
  if (typeof document === "undefined") return;
  const rig = createR2PlaybackRig();
  rig.pb.loadBattle(rig.sampleBattle, true);
  assertEqual(rig.pb.getState().status, "playing");
  const cursorBefore = rig.pb.getState().cursor;
  rig.setHidden(true);
  const oscBefore = rig.fake.stats.oscillators;
  const bufBefore = rig.fake.stats.bufferSources;

  // 推进 10 个以上事件周期（6000ms）
  rig.timers.advance(6000);
  assertEqual(rig.pb.getState().cursor, cursorBefore, "跨越 6000ms 后台期间事件游标严禁推进");
  assertEqual(rig.fake.stats.oscillators, oscBefore, "后台期间新增 Oscillator 必须为 0");
  assertEqual(rig.fake.stats.bufferSources, bufBefore, "后台期间新增 BufferSource 必须为 0");
  assertEqual(rig.vfx.getDebugState().activeEffects, 0, "后台期间 VFX 队列不得增长");
  rig.cleanup();
});

test("MVP-1.5-R2 整改", "[R2-05] 战斗终局（finished）后反复切换前后台始终保持 finished 且零定时器重启", () => {
  if (typeof document === "undefined") return;
  const rig = createR2PlaybackRig();
  rig.pb.loadBattle(rig.sampleBattle, true);
  // 推进足够时间播完全部 4 条事件直至终局
  rig.timers.advance(5000);
  assertEqual(rig.pb.getState().status, "finished", "应正常播放至 finished 终局状态");
  assertEqual(rig.timers.activeCount, 0);

  rig.setHidden(true);
  assertEqual(rig.pb.getState().status, "finished", "终局切后台必须保持 finished");
  rig.setHidden(false);
  assertEqual(rig.pb.getState().status, "finished", "终局切回前台必须保持 finished");
  assertEqual(rig.timers.activeCount, 0, "终局切换前后台绝不得重启任何定时器");
  rig.cleanup();
});

test("分层音效", "每位四五星武将的独立编排与视觉命中拍一致", () => {
  const arrangements = new Set();
  for (const hero of HEROES.filter(h => h.stars >= 4)) {
    const id = hero.skill.id;
    const { heroId, layers } = getSkillSfxPreset(id);
    assertEqual(heroId, hero.id);
    assertEqual(layers.length, hero.stars - 1);
    const hit = getSkillTimeline(id).phases.impact;
    assertEqual(layers.filter(l => l.priority === 5 && l.phase === hit).length, 1);
    assert(layers[0].phase < hit && layers.at(-1).phase > hit);
    const key = JSON.stringify(layers.map(l => [l.kind, l.value]));
    assert(!arrangements.has(key), id);
    arrangements.add(key);
  }
});

test("编队缘分", "底部只显示缘分名称，空位与无缘分武将保持隐藏，并随席位与副将刷新激活高亮", () => {
  if (typeof document === "undefined") return;
  assert(campBondStrip(null).includes("is-empty"));
  assert(!campBondStrip(null).includes("上阵主将后显示缘分"));
  assert(campBondStrip({ name: "黄巾统领", bonds: [] }).includes("hidden"));
  assertEqual(campBondDetail(null), "");

  const root = document.createElement("div");
  const view = createFormationView(
    root,
    {
      onAssign() {},
      onRemove() {},
      onSwapReserves() {},
      onSeedChange() {},
      onResetDefault() {},
      onClear() {},
      onStartBattle() {}
    },
    { basePath: "../", getData: () => ({ playerXP: 1900 }) }
  );
  const strip = () => root.querySelector(".camp-bonds");
  const bond = (title) => strip().querySelector(`[data-bond="${title}"]`);

  view.setState({
    formation: {
      starters: [
        { mainId: null, deputyIds: [] },
        { mainId: "zhugeliang", deputyIds: [] },
        { mainId: null, deputyIds: [] }
      ],
      reserves: []
    }
  });
  assertEqual(strip().classList.contains("is-empty"), true, "空席应隐藏缘分区");
  assertEqual(strip().hidden, true);
  assertEqual(strip().textContent.trim(), "");
  assertEqual(root.querySelector(".camp-bond-detail"), null);

  view.setState({
    formation: {
      starters: [
        { mainId: "guanyu", deputyIds: [] },
        { mainId: "zhugeliang", deputyIds: [] },
        { mainId: "yellowchief", deputyIds: [] }
      ],
      reserves: []
    }
  });
  assert(!strip().textContent.includes("关羽 缘分"), "缘分区不应再显示武将名与计数");
  assert(!strip().textContent.includes("同阵"), "缘分区只显示名称，不展示条件");
  assertEqual(bond("桃园同心").textContent.trim(), "桃园同心");
  assertEqual(bond("桃园同心").dataset.active, "0", "刘备未上阵时桃园同心应未激活");
  assert(!bond("桃园同心").classList.contains("is-on"));
  assertEqual(bond("冷艳锯").dataset.active, "0", "未穿戴青龙偃月刀时装备缘分应未激活");

  view.setState({
    formation: {
      starters: [
        { mainId: "guanyu", deputyIds: ["liubei"] },
        { mainId: "zhugeliang", deputyIds: [] },
        { mainId: "yellowchief", deputyIds: [] }
      ],
      reserves: []
    }
  });
  assertEqual(bond("桃园同心").dataset.active, "1", "刘备作为副将上阵后桃园同心应激活");
  assert(bond("桃园同心").classList.contains("is-on"), "已激活缘分应带高亮样式");
  assert(!strip().textContent.includes("1/6"));

  root.querySelector('[data-seat="1"]').click();
  assertEqual(strip().getAttribute("aria-label"), "诸葛亮的缘分");
  assert(bond("隆中对"), "切换席位后应显示诸葛亮缘分");
  assertEqual(bond("隆中对").textContent.trim(), "隆中对");
  assertEqual(bond("隆中对").dataset.active, "1", "刘备仍在全队中时，诸葛亮的隆中对应保持激活");
  assert(bond("隆中对").classList.contains("is-on"));
  assertEqual(strip().querySelectorAll(".camp-bond").length, 6);
  assertEqual(strip().dataset.cols, "3");

  view.setState({
    formation: {
      starters: [
        { mainId: "guanyu", deputyIds: [] },
        { mainId: "zhugeliang", deputyIds: [] },
        { mainId: "yellowchief", deputyIds: [] }
      ],
      reserves: []
    }
  });
  assertEqual(bond("隆中对").dataset.active, "0", "卸下刘备后隆中对应立即变为未激活");
  assert(!bond("隆中对").classList.contains("is-on"));

  root.querySelector('[data-seat="2"]').click();
  assertEqual(strip().hidden, true, "无缘分武将应隐藏缘分区");
  assertEqual(strip().textContent.trim(), "");
  assertEqual(strip().querySelectorAll(".camp-bond").length, 0);
});

test("编队缘分", "长按缘分区显示完整条件与加成，松开后关闭", async () => {
  if (typeof document === "undefined") return;
  const root = document.createElement("div");
  document.body.append(root);
  const view = createFormationView(
    root,
    {
      onAssign() {},
      onRemove() {},
      onSwapReserves() {},
      onSeedChange() {},
      onResetDefault() {},
      onClear() {},
      onStartBattle() {}
    },
    { basePath: "../", getData: () => ({ playerXP: 1900 }) }
  );
  view.setState({
    formation: {
      starters: [
        { mainId: "zhugeliang", deputyIds: ["liubei"] },
        { mainId: null, deputyIds: [] },
        { mainId: null, deputyIds: [] }
      ],
      reserves: []
    }
  });
  const strip = root.querySelector(".camp-bonds");
  const detail = () => root.querySelector(".camp-bond-detail");
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const pointer = (type) => strip.dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, button: 0, pointerId: 7, pointerType: "touch"
  }));

  assertEqual(detail().hidden, true);
  const menu = new Event("contextmenu", { bubbles: true, cancelable: true });
  strip.dispatchEvent(menu);
  assertEqual(menu.defaultPrevented, true, "长按缘分区应阻止系统菜单");

  pointer("pointerdown");
  await wait(180);
  assertEqual(detail().hidden, true, "未达到长按时长时不应展开详情");
  pointer("pointerup");
  await wait(280);
  assertEqual(detail().hidden, true, "短按松开后不应展开详情");

  pointer("pointerdown");
  await wait(460);
  assertEqual(detail().hidden, false, "长按后应显示缘分详情");
  assert(detail().textContent.includes("隆中对"));
  assert(detail().textContent.includes("同阵 · 刘备"));
  assert(detail().textContent.includes("智力 +5%"));
  assert(detail().textContent.includes("已激活"));
  assert(detail().textContent.includes("子龙听令"));
  assert(detail().textContent.includes("未激活"));
  assert(detail().textContent.includes("兵力 +5%"));
  assertEqual((detail().textContent.match(/待实装/g) || []).length, 1, "待实装缘分只应标注一次状态");
  pointer("pointerup");
  assertEqual(detail().hidden, true, "松开后应关闭缘分详情");
  root.remove();
});

test("分层音效", "满音量叠放雷击时，双声道都有输出并保留峰值余量", async () => {
  if (!globalThis.OfflineAudioContext) return;
  const ctx = new OfflineAudioContext(2, 57600, 48000);
  const engine = createSfxEngine({ storage: null, AudioContextCtor: function () { return ctx; } });
  engine.setVolume(1);
  for (let i = 0; i < 8; i++) engine.playSkill("lei_ji");
  const buffer = await ctx.startRendering();
  for (let channel = 0; channel < 2; channel++) {
    let peak = 0;
    for (const sample of buffer.getChannelData(channel)) peak = Math.max(peak, Math.abs(sample));
    assert(peak > 0.01 && peak <= 0.93, String(peak));
  }
});

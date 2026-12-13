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
  renderFactionFrameSvg,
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
  const stats = { oscillators: 0, bufferSources: 0, stopped: 0, resumed: 0, closed: 0 };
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
        stop() {
          stats.stopped += 1;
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
        stop() {
          stats.stopped += 1;
        }
      };
    }
  }
  return { Ctor: FakeAudioContext, stats };
}

// ===== A 组：立绘与映射（A01–A06） =====

test("MVP-1.5 立绘[A组]", "[A01] 12 名现有武将全部拥有立绘映射且国别边框覆盖蜀魏吴", () => {
  assertEqual(HEROES.length, 12);
  assertEqual(PORTRAIT_HERO_IDS.length, 12);
  for (const h of HEROES) {
    const url = getPortraitUrl(h.id);
    assert(Boolean(url) && url.endsWith(`assets/portraits/${h.id}.png`), `${h.name} 必须有本地立绘映射`);
    const theme = getFactionTheme(h.faction);
    assertEqual(theme.label, h.faction, `${h.name} 国籍映射必须准确`);
    assert(renderFactionFrameSvg(h.faction).includes("<svg"), `${h.faction} 华丽边框必须生成有效 SVG`);
  }
});

test("MVP-1.5 立绘[A组]", "[A02] 立绘路径为 GitHub Pages 兼容相对路径且渲染含降级槽与预加载接口", () => {
  const url = getPortraitUrl("guanyu", "../");
  assertEqual(url, "../assets/portraits/guanyu.png");
  const html = renderPortraitMarkup({ heroId: "guanyu", name: "关羽", emblem: "关", color: "#15803d" });
  assert(html.includes('src="./assets/portraits/guanyu.png"'), "应渲染相对路径立绘 img");
  assert(html.includes("portrait-fallback-emblem"), "应附带隐藏降级文字纹章");

  // 预加载在无 Image 构造函数环境下安全返回不报错
  const noImg = preloadPortraits(PORTRAIT_HERO_IDS, { ImageCtor: null });
  assertEqual(noImg.scheduled, 0);
});

test("MVP-1.5 立绘[A组]", "[A03] 12 张立绘映射键值完整且与 HERO_MAP 一一对应（零遗漏/零孤立）", () => {
  const keys = Object.keys(PORTRAIT_MAP).sort();
  const heroIds = HEROES.map((h) => h.id).sort();
  assertDeepEqual(keys, heroIds, "PORTRAIT_MAP 必须与 12 名武将 ID 严格一一对应");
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

test("MVP-1.5 特效[B组]", "[B01] 12 个真实技能全部拥有专属 VFX 预设映射", () => {
  for (const hero of HEROES) {
    const preset = getSkillVfxPreset(hero.skill.id);
    assert(Boolean(preset), `${hero.name}·${hero.skill.name}(${hero.skill.id}) 必须存在专属 VFX 预设`);
    assertEqual(preset.heroId, hero.id);
  }
});

test("MVP-1.5 特效[B组]", "[B02] 12 个专属 VFX 预设具有显著差异化（独立渲染形态、轨迹、粒子与配色）", () => {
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

test("MVP-1.5 音效[C组]", "[C01] 12 个真实技能全部拥有独立多层次 SFX 预设", () => {
  const signatures = new Set();
  for (const hero of HEROES) {
    const preset = getSkillSfxPreset(hero.skill.id);
    assert(Boolean(preset) && Array.isArray(preset.layers) && preset.layers.length >= 3, `${hero.name} 须至少含 3 层合成音效`);
    assertEqual(preset.heroId, hero.id);
    signatures.add(JSON.stringify(preset.layers));
  }
  assertEqual(signatures.size, 12, "12 个技能音效参数必须全部独立区分，严禁复用同一段音效");
});

test("MVP-1.5 音效[C组]", "[C02] 无 AudioContext 环境安全降级不抛异常", () => {
  const sfx = createSfxEngine({ AudioContextCtor: null, storage: null });
  assertEqual(sfx.playSkill("wu_sheng"), false);
  assertEqual(sfx.playCommon("hit"), false);
  assertEqual(sfx.getState().hasContext, false);
  sfx.destroy();
});

test("MVP-1.5 音效[C组]", "[C03] 音频解锁 resume() 被浏览器拒绝时安全捕获不阻塞战斗", () => {
  const fake = createFakeAudioContext({ rejectResume: true });
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  const p = sfx.unlock();
  assert(p && typeof p.then === "function");
  p.then((ok) => assertEqual(ok, false));
  // 即使 resume 被拒，调用 playSkill 也不得抛同步异常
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

test("MVP-1.5 音效[C组]", "[C05] 静音后立即停止正在播放的音源并清空预约定时器", () => {
  const fake = createFakeAudioContext();
  const sfx = createSfxEngine({ AudioContextCtor: fake.Ctor, storage: null });
  assertEqual(sfx.playSkill("wu_sheng"), true);
  assert(sfx.getState().activeVoices > 0);
  sfx.setMuted(true);
  assertEqual(sfx.getState().activeVoices, 0, "静音后活跃音源必须立即归零");
  assertEqual(sfx.getState().pendingTimers, 0, "静音后挂起清理定时器必须归零");
  assert(fake.stats.stopped > 0, "必须实际调用旧音源的 stop()");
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
  assertEqual(runOn.rounds, 17);
  assertEqual(runOn.events.length, 519);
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

// 战斗舞台 Canvas 2D 特效引擎（单 rAF 主循环、动态坐标、DPR 适配、粒子上限、减少动态效果降级、无 DOM/Canvas 容错）

import { COMMON_VFX_PRESETS, getSkillVfxPreset } from "./vfx-presets.js";

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t) {
  const k = 1 - clamp01(t);
  return 1 - k * k * k;
}

function easeInOutQuad(t) {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function createVfxEngine(options = {}) {
  const stageEl = options.stageEl || null;
  const maxDesktopParticles = options.maxDesktopParticles || 160;
  const maxMobileParticles = options.maxMobileParticles || 80;
  let reducedMotion = Boolean(options.reducedMotion);

  let canvas = null;
  let ctx = null;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let speed = 1;
  let paused = false;
  let destroyed = false;
  let generation = 0;
  let rafId = null;
  let lastFrameTs = null;
  let resizeObserver = null;

  const activeEffects = [];
  const particles = [];

  // 可注入自定义 rAF/cAF（便于测试）
  const reqFrame = options.requestAnimationFrame || globalThis.requestAnimationFrame?.bind(globalThis);
  const cancelFrame = options.cancelAnimationFrame || globalThis.cancelAnimationFrame?.bind(globalThis);
  const nowFn = options.now || (() => (globalThis.performance?.now ? globalThis.performance.now() : Date.now()));

  function detectReducedMotion() {
    if (options.reducedMotion !== undefined) return Boolean(options.reducedMotion);
    try {
      return Boolean(globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
    } catch {
      return false;
    }
  }

  function getParticleCap() {
    const isCompact = (globalThis.innerWidth || width || 1280) <= 920;
    return reducedMotion ? 16 : isCompact ? maxMobileParticles : maxDesktopParticles;
  }

  function resize() {
    if (!canvas || !stageEl || typeof stageEl.getBoundingClientRect !== "function") return;
    const rect = stageEl.getBoundingClientRect();
    const nextW = Math.max(1, Math.round(rect.width));
    const nextH = Math.max(1, Math.round(rect.height));
    const rawDpr = globalThis.devicePixelRatio || 1;
    const isCompact = (globalThis.innerWidth || nextW) <= 920;
    const nextDpr = Math.min(isCompact ? 1.5 : 2, Math.max(1, rawDpr));

    if (nextW === width && nextH === height && nextDpr === dpr) return;
    width = nextW;
    height = nextH;
    dpr = nextDpr;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    if (ctx && typeof ctx.setTransform === "function") {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function init() {
    reducedMotion = detectReducedMotion();
    if (options.canvas) {
      canvas = options.canvas;
    } else {
      if (!stageEl || typeof stageEl.querySelector !== "function") return false;
      canvas = stageEl.querySelector(".vfx-canvas-overlay");
      if (!canvas && typeof globalThis.document?.createElement === "function") {
        canvas = globalThis.document.createElement("canvas");
        canvas.className = "vfx-canvas-overlay";
        canvas.setAttribute("aria-hidden", "true");
        stageEl.appendChild(canvas);
      }
    }
    if (!canvas || typeof canvas.getContext !== "function") {
      ctx = null;
      return false;
    }
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    if (!ctx) return false;
    resize();
    if (!resizeObserver && typeof globalThis.ResizeObserver === "function") {
      try {
        resizeObserver = new globalThis.ResizeObserver(() => resize());
        resizeObserver.observe(stageEl);
      } catch {
        resizeObserver = null;
      }
    }
    return true;
  }

  // [P1-03] 12 种专属粒子运动物理初始化，严禁全部退化为普通放射
  function spawnParticles({ from, targets, count, primary, secondary, mode }) {
    const origin = from || targets[0] || { x: width / 2, y: height / 2 };
    const tgt = targets[0] || from || origin;
    const cap = getParticleCap();
    const actualCount = reducedMotion ? Math.min(5, Math.ceil(count / 4)) : count;
    const dx = tgt.x - origin.x;
    const dy = tgt.y - origin.y;
    const baseAngle = Math.atan2(dy || 0.001, dx || 1);

    for (let i = 0; i < actualCount; i += 1) {
      if (particles.length >= cap) {
        particles.shift();
      }
      const frac = actualCount > 1 ? i / (actualCount - 1) : 0.5;
      const col = i % 2 === 0 ? secondary || primary : primary;
      const base = {
        mode: mode || "burst",
        x: origin.x,
        y: origin.y,
        ox: origin.x,
        oy: origin.y,
        tx: tgt.x,
        ty: tgt.y,
        vx: 0,
        vy: 0,
        angle: (Math.PI * 2 * i) / Math.max(1, actualCount),
        radius: 18 + (i % 4) * 7,
        omega: 0,
        gravity: 0,
        swayFreq: 0,
        swayAmp: 0,
        delay: 0,
        size: 2.2 + (i % 3) * 1.0,
        color: col,
        life: 0,
        maxLife: 0.38 + (i % 4) * 0.08
      };

      switch (mode) {
        case "arc_sparks": {
          // 关羽·武圣：沿月牙弧切线飞散
          const a = baseAngle + (frac - 0.5) * 2.1;
          const tangent = a + (dx >= 0 ? Math.PI / 2 : -Math.PI / 2);
          base.x = tgt.x + Math.cos(a) * 34;
          base.y = tgt.y + Math.sin(a) * 34;
          base.vx = Math.cos(tangent) * (95 + (i % 4) * 24);
          base.vy = Math.sin(tangent) * (95 + (i % 4) * 24);
          break;
        }
        case "radial_shock": {
          // 张飞·咆哮：分段 3 波径向冲击波粒子
          const wave = i % 3;
          base.delay = wave * 0.09;
          const spd = 115 + wave * 35;
          base.vx = Math.cos(base.angle) * spd;
          base.vy = Math.sin(base.angle) * spd;
          base.size = 3 + wave * 0.6;
          break;
        }
        case "rising_embers": {
          // 诸葛亮·火计：火星上升 + 横向热流正弦摆动
          const anchor = targets.length > 0 ? targets[i % targets.length] : tgt;
          base.x = anchor.x + (frac - 0.5) * 46;
          base.y = anchor.y + 18;
          base.vx = 0;
          base.vy = -(75 + (i % 5) * 18);
          base.swayFreq = 9 + (i % 3) * 3;
          base.swayAmp = 48;
          break;
        }
        case "heavy_debris": {
          // 典韦·强袭：强重力铁石碎屑抛物落体
          base.x = tgt.x + (frac - 0.5) * 26;
          base.y = tgt.y;
          base.vx = (frac - 0.5) * 180;
          base.vy = -(130 + (i % 4) * 32);
          base.gravity = 380;
          base.size = 3.8 + (i % 3) * 1.2;
          break;
        }
        case "spiral_orbit": {
          // 赵云·龙胆：环绕施法者自身螺旋升腾
          base.ox = origin.x;
          base.oy = origin.y;
          base.radius = 28 + (i % 3) * 9;
          base.omega = 9.5;
          base.vy = -42;
          base.x = origin.x + Math.cos(base.angle) * base.radius;
          base.y = origin.y + Math.sin(base.angle) * base.radius * 0.55;
          break;
        }
        case "curved_feathers": {
          // 周瑜·反间：沿二次贝塞尔高抛弧线飞射目标的火羽
          base.ox = origin.x;
          base.oy = origin.y;
          base.tx = tgt.x + (frac - 0.5) * 18;
          base.ty = tgt.y + (frac - 0.5) * 18;
          base.delay = (i % 5) * 0.035;
          base.maxLife = 0.44;
          break;
        }
        case "heartbeat_embers": {
          // 黄盖·苦肉：双段心跳脉冲扩散
          const beat = i % 2;
          base.delay = beat * 0.16;
          const spd = beat === 0 ? 78 : 128;
          base.vx = Math.cos(base.angle) * spd;
          base.vy = Math.sin(base.angle) * spd;
          break;
        }
        case "ascending_motes": {
          // 刘备·仁德：缓慢轻盈上升春晖光点
          const anchor = targets.length > 0 && i % 2 === 1 ? targets[0] : origin;
          base.x = anchor.x + (frac - 0.5) * 40;
          base.y = anchor.y + 20;
          base.vy = -(36 + (i % 4) * 9);
          base.swayFreq = 4.5;
          base.swayAmp = 18;
          base.maxLife = 0.58;
          break;
        }
        case "constellation_links": {
          // 郭嘉·遗计：星光沿直线从郭嘉汇聚至实际受惠队友
          const ally = targets.length > 0 ? targets[i % targets.length] : origin;
          base.ox = origin.x;
          base.oy = origin.y;
          base.tx = ally.x;
          base.ty = ally.y;
          base.delay = frac * 0.14;
          base.maxLife = 0.42;
          break;
        }
        case "steel_shards": {
          // 夏侯惇·刚烈：窄锥角高速寒铁碎芒定向射向伤害来源
          const spread = baseAngle + (frac - 0.5) * 0.42;
          const spd = 165 + (i % 4) * 32;
          base.x = origin.x;
          base.y = origin.y;
          base.vx = Math.cos(spread) * spd;
          base.vy = Math.sin(spread) * spd;
          break;
        }
        case "imperial_chains": {
          // 曹操·奸雄：沿施法者与目标连线依次推进的锁链光珠
          base.ox = origin.x;
          base.oy = origin.y;
          base.tx = tgt.x;
          base.ty = tgt.y;
          base.delay = frac * 0.18;
          base.maxLife = 0.36;
          base.size = 3.2;
          break;
        }
        case "tide_vortex": {
          // 孙权·制衡：双旋臂江潮旋涡由内向外旋转扩张并上扬
          base.ox = origin.x;
          base.oy = origin.y;
          base.radius = 14 + (i % 3) * 6;
          base.omega = (i % 2 === 0 ? 1 : -1) * 7.8;
          base.vy = -28;
          base.x = origin.x + Math.cos(base.angle) * base.radius;
          base.y = origin.y + Math.sin(base.angle) * base.radius;
          break;
        }
        default: {
          const spd = 65 + (i % 6) * 22;
          base.x = tgt.x;
          base.y = tgt.y;
          base.vx = Math.cos(base.angle) * spd;
          base.vy = Math.sin(base.angle) * spd;
          break;
        }
      }
      particles.push(base);
    }
  }

  function drawStar(c, x, y, r, color, alpha) {
    c.save();
    c.globalAlpha = clamp01(alpha);
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const ang = (i * Math.PI) / 4;
      const rad = i % 2 === 0 ? r : r * 0.35;
      const px = x + Math.cos(ang) * rad;
      const py = y + Math.sin(ang) * rad;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
    c.fill();
    c.restore();
  }

  function drawRing(c, x, y, r, color, lineWidth, alpha, dash = null) {
    if (r <= 0.5 || alpha <= 0.01) return;
    c.save();
    c.globalAlpha = clamp01(alpha);
    c.strokeStyle = color;
    c.lineWidth = lineWidth;
    if (dash) c.setLineDash(dash);
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }

  function renderReducedEffect(c, eff, p) {
    const fade = p < 0.2 ? p / 0.2 : 1 - (p - 0.2) / 0.8;
    const from = eff.from;
    const targets = eff.targets.length > 0 ? eff.targets : from ? [from] : [];
    if (from) {
      drawRing(c, from.x, from.y, 34, eff.preset.primary, 3, fade * 0.85);
    }
    for (const t of targets) {
      drawRing(c, t.x, t.y, 28 + p * 8, eff.preset.secondary || eff.preset.primary, 2.5, fade * 0.9);
      if (from && (t.x !== from.x || t.y !== from.y)) {
        c.save();
        c.globalAlpha = fade * 0.55;
        c.strokeStyle = eff.preset.primary;
        c.lineWidth = 2;
        c.setLineDash([6, 4]);
        c.beginPath();
        c.moveTo(from.x, from.y);
        c.lineTo(t.x, t.y);
        c.stroke();
        c.restore();
      }
    }
  }

  function renderEffect(c, eff, p) {
    if (reducedMotion) {
      renderReducedEffect(c, eff, p);
      return;
    }
    const { preset, from, targets, extra } = eff;
    const primary = preset.primary || "#FDE047";
    const secondary = preset.secondary || "#FFFFFF";
    const accent = preset.accent || "#FEF08A";
    const t0 = targets[0] || from;
    const fadeOut = clamp01(1 - (p - 0.72) / 0.28);

    switch (preset.renderer) {
      // 01. 关羽·武圣：碧金青龙月牙大弧光斩击（破武时双弧强化）
      case "crescent_slash": {
        if (from && p < 0.42) {
          drawRing(c, from.x, from.y, 44 * (1 - p / 0.42) + 12, primary, 3.5, 0.85 * (1 - p / 0.42));
        }
        if (from && t0 && p >= 0.22) {
          const sp = easeOutCubic((p - 0.22) / 0.58);
          const dir = t0.x >= from.x ? 1 : -1;
          const cx = lerp(from.x, t0.x, sp);
          const cy = lerp(from.y, t0.y, sp);
          c.save();
          c.translate(cx, cy);
          c.globalAlpha = fadeOut;
          const radius = extra?.bonusActive ? 68 : 54;
          c.strokeStyle = primary;
          c.lineWidth = extra?.bonusActive ? 14 : 10;
          c.lineCap = "round";
          c.beginPath();
          c.arc(0, 0, radius, dir > 0 ? -1.15 : Math.PI - 1.15, dir > 0 ? 1.15 : Math.PI + 1.15);
          c.stroke();
          c.strokeStyle = secondary;
          c.lineWidth = 4;
          c.beginPath();
          c.arc(0, 0, radius + 4, dir > 0 ? -0.95 : Math.PI - 0.95, dir > 0 ? 0.95 : Math.PI + 0.95);
          c.stroke();
          if (extra?.bonusActive) {
            c.strokeStyle = accent;
            c.lineWidth = 3;
            c.beginPath();
            c.arc(-dir * 12, 0, radius * 0.76, dir > 0 ? -1.0 : Math.PI - 1.0, dir > 0 ? 1.0 : Math.PI + 1.0);
            c.stroke();
          }
          c.restore();
        }
        break;
      }

      // 02. 张飞·咆哮：黑金声波震荡 + 锐利三连蛇矛穿刺光痕
      case "sonic_barrage": {
        if (from) {
          for (let i = 0; i < 3; i += 1) {
            const rp = clamp01((p - i * 0.14) / 0.55);
            if (rp > 0 && rp < 1) {
              drawRing(c, from.x, from.y, 18 + rp * 76, i % 2 === 0 ? primary : secondary, 4 - rp * 2, (1 - rp) * 0.9);
            }
          }
        }
        if (from && t0 && p >= 0.18) {
          const sp = easeOutCubic((p - 0.18) / 0.62);
          c.save();
          c.globalAlpha = fadeOut;
          for (let s = -1; s <= 1; s += 1) {
            const offY = s * 14;
            c.strokeStyle = s === 0 ? primary : secondary;
            c.lineWidth = s === 0 ? 5 : 3;
            c.beginPath();
            c.moveTo(from.x, from.y + offY * 0.4);
            c.lineTo(lerp(from.x, t0.x, sp), lerp(from.y, t0.y, sp) + offY);
            c.stroke();
          }
          drawRing(c, t0.x, t0.y, 16 + sp * 32, secondary, 3, (1 - sp) * 0.95, [8, 5]);
          c.restore();
        }
        break;
      }

      // 03. 诸葛亮·火计：青白旋转八卦阵 + 敌方全席烈焰火柱
      case "bagua_inferno": {
        const cx = targets.length > 0 ? targets.reduce((s, t) => s + t.x, 0) / targets.length : width / 2;
        const cy = targets.length > 0 ? targets.reduce((s, t) => s + t.y, 0) / targets.length : height / 2;
        const baguaR = 54 + easeOutCubic(Math.min(1, p / 0.45)) * 46;
        c.save();
        c.translate(cx, cy);
        c.rotate(p * Math.PI * 1.4);
        c.globalAlpha = fadeOut * 0.88;
        c.strokeStyle = primary;
        c.lineWidth = 2.5;
        c.beginPath();
        for (let i = 0; i < 8; i += 1) {
          const a = (i * Math.PI) / 4;
          const px = Math.cos(a) * baguaR;
          const py = Math.sin(a) * baguaR;
          if (i === 0) c.moveTo(px, py);
          else c.lineTo(px, py);
        }
        c.closePath();
        c.stroke();
        c.beginPath();
        c.arc(0, 0, baguaR * 0.65, 0, Math.PI * 2);
        c.stroke();
        c.restore();

        if (p >= 0.25) {
          const fp = easeOutCubic((p - 0.25) / 0.65);
          for (const tgt of targets) {
            c.save();
            c.globalAlpha = fadeOut * 0.92;
            const colH = 90 * Math.sin(fp * Math.PI);
            const grad = c.createLinearGradient(tgt.x, tgt.y - colH, tgt.x, tgt.y + 24);
            grad.addColorStop(0, "rgba(254, 243, 199, 0)");
            grad.addColorStop(0.45, secondary);
            grad.addColorStop(1, "rgba(220, 38, 38, 0.85)");
            c.fillStyle = grad;
            c.beginPath();
            c.ellipse(tgt.x, tgt.y - colH * 0.3, 24 + fp * 14, Math.max(12, colH * 0.6), 0, 0, Math.PI * 2);
            c.fill();
            drawRing(c, tgt.x, tgt.y, 18 + fp * 30, accent, 2.5, fadeOut);
            c.restore();
          }
        }
        break;
      }

      // 04. 典韦·强袭：暗红自损气浪 + 双铁戟黑金交叉 X 斩压下
      case "twin_halberd_slam": {
        if (from && p < 0.45) {
          drawRing(c, from.x, from.y, 20 + (p / 0.45) * 34, secondary, 4, 1 - p / 0.45);
        }
        if (t0 && p >= 0.24) {
          const sp = easeOutCubic((p - 0.24) / 0.56);
          const arm = 48 * sp;
          c.save();
          c.globalAlpha = fadeOut;
          c.strokeStyle = primary;
          c.lineWidth = 9;
          c.lineCap = "round";
          c.beginPath();
          c.moveTo(t0.x - arm, t0.y - arm);
          c.lineTo(t0.x + arm, t0.y + arm);
          c.moveTo(t0.x + arm, t0.y - arm);
          c.lineTo(t0.x - arm, t0.y + arm);
          c.stroke();
          c.strokeStyle = accent;
          c.lineWidth = 3;
          c.stroke();
          drawRing(c, t0.x, t0.y, 14 + sp * 42, secondary, 3, (1 - sp) * 0.9);
          c.restore();
        }
        break;
      }

      // 05. 赵云·龙胆（仅自身）：银蓝螺旋龙影 + 六角护盾结界
      case "silver_dragon_coil": {
        if (from) {
          c.save();
          c.globalAlpha = fadeOut;
          for (let k = 0; k < 2; k += 1) {
            const ang = p * Math.PI * 4 + k * Math.PI;
            const r = 36 * (1 - p * 0.25);
            const sx = from.x + Math.cos(ang) * r;
            const sy = from.y + Math.sin(ang) * r * 0.55 - p * 16;
            drawStar(c, sx, sy, 10, k === 0 ? primary : secondary, fadeOut);
          }
          // 六边形银金护盾
          const hr = 32 + easeOutCubic(p) * 14;
          c.strokeStyle = primary;
          c.lineWidth = 3;
          c.beginPath();
          for (let i = 0; i < 6; i += 1) {
            const a = (i * Math.PI) / 3 - Math.PI / 6;
            const hx = from.x + Math.cos(a) * hr;
            const hy = from.y + Math.sin(a) * hr;
            if (i === 0) c.moveTo(hx, hy);
            else c.lineTo(hx, hy);
          }
          c.closePath();
          c.stroke();
          drawRing(c, from.x, from.y, hr * 0.78, accent, 2, fadeOut * 0.85, [6, 4]);
          c.restore();
        }
        break;
      }

      // 06. 周瑜·反间：红金火羽曲线弹道 + 紫绯压制爆燃
      case "crimson_feather_fire": {
        if (from && t0) {
          const fly = easeInOutQuad(Math.min(1, p / 0.58));
          const ctrlX = (from.x + t0.x) / 2;
          const ctrlY = Math.min(from.y, t0.y) - 52;
          const bx = (1 - fly) * (1 - fly) * from.x + 2 * (1 - fly) * fly * ctrlX + fly * fly * t0.x;
          const by = (1 - fly) * (1 - fly) * from.y + 2 * (1 - fly) * fly * ctrlY + fly * fly * t0.y;
          c.save();
          c.globalAlpha = fadeOut;
          if (p < 0.7) {
            c.strokeStyle = secondary;
            c.lineWidth = 4;
            c.beginPath();
            c.moveTo(from.x, from.y);
            c.quadraticCurveTo(ctrlX, ctrlY, bx, by);
            c.stroke();
            drawStar(c, bx, by, 14, primary, 1);
          }
          if (p >= 0.48) {
            const bp = easeOutCubic((p - 0.48) / 0.52);
            drawRing(c, t0.x, t0.y, 12 + bp * 44, primary, 4, (1 - bp) * 0.95);
            drawRing(c, t0.x, t0.y, 28 - bp * 12, accent, 2.5, (1 - bp) * 0.9, [5, 5]);
          }
          c.restore();
        }
        break;
      }

      // 07. 黄盖·苦肉（仅自身）：双段心跳赤铜脉冲（连触升级）
      case "crimson_pulse_fury": {
        if (from) {
          const boost = 1 + Math.max(0, (extra?.triggerIndex || 1) - 1) * 0.25;
          const beat1 = clamp01(p / 0.48);
          const beat2 = clamp01((p - 0.35) / 0.65);
          drawRing(c, from.x, from.y, (16 + beat1 * 42) * boost, secondary, 5, (1 - beat1) * 0.95);
          if (beat2 > 0) {
            drawRing(c, from.x, from.y, (12 + beat2 * 52) * boost, primary, 4, (1 - beat2) * 0.95);
            drawStar(c, from.x, from.y - 12 * beat2, 12 * boost, accent, (1 - beat2) * 0.9);
          }
        }
        break;
      }

      // 08. 刘备·仁德：翠绿自愈光柱 + 暖金祥云弧线飞向实际受惠队友
      case "emerald_spring_blessing": {
        if (from) {
          c.save();
          c.globalAlpha = fadeOut * 0.85;
          const grad = c.createLinearGradient(from.x, from.y - 54, from.x, from.y + 26);
          grad.addColorStop(0, "rgba(16, 185, 129, 0)");
          grad.addColorStop(0.5, primary);
          grad.addColorStop(1, "rgba(16, 185, 129, 0.1)");
          c.fillStyle = grad;
          c.fillRect(from.x - 24, from.y - 54, 48, 80);
          drawRing(c, from.x, from.y, 20 + easeOutCubic(p) * 28, primary, 3, fadeOut);
          c.restore();
        }
        for (const ally of targets) {
          if (!from || (ally.x === from.x && ally.y === from.y)) continue;
          const ap = easeInOutQuad(clamp01((p - 0.18) / 0.62));
          const mx = (from.x + ally.x) / 2;
          const my = (from.y + ally.y) / 2 - 28;
          const lx = (1 - ap) * (1 - ap) * from.x + 2 * (1 - ap) * ap * mx + ap * ap * ally.x;
          const ly = (1 - ap) * (1 - ap) * from.y + 2 * (1 - ap) * ap * my + ap * ap * ally.y;
          c.save();
          c.globalAlpha = fadeOut;
          c.strokeStyle = secondary;
          c.lineWidth = 3.5;
          c.beginPath();
          c.moveTo(from.x, from.y);
          c.quadraticCurveTo(mx, my, lx, ly);
          c.stroke();
          drawStar(c, lx, ly, 11, accent, fadeOut);
          if (ap > 0.7) {
            drawRing(c, ally.x, ally.y, 26 + (ap - 0.7) * 45, secondary, 3, fadeOut);
          }
          c.restore();
        }
        break;
      }

      // 09. 郭嘉·遗计：靛蓝星轨连线 + 队友星辉护盾（阵亡必发时全舞台星芒）
      case "starfall_scheme": {
        if (from) {
          const radius = extra?.isDeathTrigger ? 64 : 38;
          drawRing(c, from.x, from.y, 14 + easeOutCubic(p) * radius, primary, 3, fadeOut, [6, 4]);
          drawStar(c, from.x, from.y, extra?.isDeathTrigger ? 18 : 12, accent, fadeOut);
        }
        for (const ally of targets) {
          if (!from || (ally.x === from.x && ally.y === from.y)) continue;
          const sp = easeOutCubic(clamp01((p - 0.12) / 0.6));
          const ex = lerp(from.x, ally.x, sp);
          const ey = lerp(from.y, ally.y, sp);
          c.save();
          c.globalAlpha = fadeOut;
          c.strokeStyle = secondary;
          c.lineWidth = 2.5;
          c.beginPath();
          c.moveTo(from.x, from.y);
          c.lineTo(ex, ey);
          c.stroke();
          drawStar(c, ex, ey, 10, accent, fadeOut);
          if (sp > 0.65) {
            drawRing(c, ally.x, ally.y, 32, primary, 3, fadeOut);
            drawRing(c, ally.x, ally.y, 24, secondary, 2, fadeOut * 0.85, [4, 4]);
          }
          c.restore();
        }
        break;
      }

      // 10. 夏侯惇·刚烈：深蓝玄铁护体反震 + 猩红寒刃直劈伤害来源
      case "iron_counter_blade": {
        if (from && p < 0.42) {
          drawRing(c, from.x, from.y, 30, primary, 4.5, 1 - p / 0.42);
        }
        if (from && t0) {
          const sp = easeOutCubic(clamp01((p - 0.14) / 0.56));
          c.save();
          c.globalAlpha = fadeOut;
          c.strokeStyle = secondary;
          c.lineWidth = 6;
          c.beginPath();
          c.moveTo(from.x, from.y);
          c.lineTo(lerp(from.x, t0.x, sp), lerp(from.y, t0.y, sp));
          c.stroke();
          c.strokeStyle = accent;
          c.lineWidth = 2;
          c.stroke();
          if (sp > 0.6) {
            const k = (sp - 0.6) / 0.4;
            c.strokeStyle = secondary;
            c.lineWidth = 5;
            c.beginPath();
            c.moveTo(t0.x - 28 * k, t0.y - 24 * k);
            c.lineTo(t0.x + 28 * k, t0.y + 24 * k);
            c.stroke();
          }
          c.restore();
        }
        break;
      }

      // 11. 曹操·奸雄：紫金魏武剑柱 + 暗紫压制链射向来源 + 蓝金霸气灌注自身
      case "imperial_command_wave": {
        if (from) {
          c.save();
          c.globalAlpha = fadeOut * 0.9;
          const beamH = 84 * easeOutCubic(Math.min(1, p / 0.5));
          c.fillStyle = "rgba(139, 92, 246, 0.35)";
          c.fillRect(from.x - 16, from.y - beamH, 32, beamH + 18);
          c.strokeStyle = secondary;
          c.lineWidth = 3;
          c.beginPath();
          c.moveTo(from.x, from.y - beamH);
          c.lineTo(from.x, from.y + 18);
          c.stroke();
          drawRing(c, from.x, from.y, 20 + easeOutCubic(p) * 34, secondary, 3, fadeOut);
          c.restore();
        }
        if (from && t0 && (t0.x !== from.x || t0.y !== from.y)) {
          const sp = easeOutCubic(clamp01((p - 0.16) / 0.56));
          c.save();
          c.globalAlpha = fadeOut;
          c.strokeStyle = primary;
          c.lineWidth = 4;
          c.setLineDash([10, 6]);
          c.beginPath();
          c.moveTo(from.x, from.y);
          c.lineTo(lerp(from.x, t0.x, sp), lerp(from.y, t0.y, sp));
          c.stroke();
          if (sp > 0.65) {
            drawRing(c, t0.x, t0.y, 34 * (1.2 - sp * 0.4), primary, 3.5, fadeOut);
          }
          c.restore();
        }
        break;
      }

      // 12. 孙权·制衡（仅自身）：江东蓝潮双旋转环 + 赤金凤羽升腾
      case "jiangdong_tide_aura": {
        if (from) {
          const r = 24 + easeOutCubic(p) * 30;
          c.save();
          c.translate(from.x, from.y);
          c.rotate(p * Math.PI * 2.5);
          c.globalAlpha = fadeOut;
          c.strokeStyle = secondary;
          c.lineWidth = 3.5;
          c.beginPath();
          c.arc(0, 0, r, 0, Math.PI * 1.35);
          c.stroke();
          c.strokeStyle = primary;
          c.lineWidth = 3.5;
          c.beginPath();
          c.arc(0, 0, r * 0.76, Math.PI, Math.PI * 2.35);
          c.stroke();
          drawStar(c, r, 0, 9, accent, fadeOut);
          drawStar(c, -r * 0.76, 0, 9, accent, fadeOut);
          c.restore();
        }
        break;
      }

      // 通用战斗特效
      case "normal_slash": {
        if (t0) {
          const sp = easeOutCubic(p);
          c.save();
          c.globalAlpha = 1 - sp * 0.85;
          c.strokeStyle = primary;
          c.lineWidth = 4.5;
          c.lineCap = "round";
          c.beginPath();
          c.moveTo(t0.x - 24 * sp, t0.y - 20 * sp);
          c.lineTo(t0.x + 24 * sp, t0.y + 20 * sp);
          c.stroke();
          drawStar(c, t0.x, t0.y, 12 * (1 - sp * 0.5), secondary, 1 - sp);
          c.restore();
        }
        break;
      }
      case "hit_spark": {
        if (t0) {
          drawRing(c, t0.x, t0.y, 10 + easeOutCubic(p) * 26, primary, 3, 1 - p);
        }
        break;
      }
      case "heal_motes": {
        if (t0) {
          drawRing(c, t0.x, t0.y, 18 + easeOutCubic(p) * 20, primary, 2.5, 1 - p);
          drawStar(c, t0.x, t0.y - p * 26, 9, secondary, 1 - p);
        }
        break;
      }
      case "buff_ring": {
        if (t0) {
          drawRing(c, t0.x, t0.y - p * 14, 24 + p * 12, primary, 2.5, 1 - p);
        }
        break;
      }
      case "debuff_sigil": {
        if (t0) {
          drawRing(c, t0.x, t0.y + p * 12, 30 - p * 10, primary, 2.5, 1 - p, [4, 4]);
        }
        break;
      }
      case "reserve_banner": {
        if (t0) {
          const sp = easeOutCubic(p);
          drawRing(c, t0.x, t0.y, 14 + sp * 46, primary, 4, 1 - sp);
          drawRing(c, t0.x, t0.y, 8 + sp * 32, secondary, 2.5, 1 - sp);
        }
        break;
      }
      case "defeat_dissolve": {
        if (t0) {
          drawRing(c, t0.x, t0.y, 16 + easeOutCubic(p) * 34, secondary, 3, (1 - p) * 0.85, [6, 6]);
        }
        break;
      }
      case "victory_fanfare":
      case "loss_ember":
      case "draw_ring": {
        const cx = width / 2;
        const cy = height / 2;
        const sp = easeOutCubic(p);
        drawRing(c, cx, cy, 30 + sp * Math.min(width, height) * 0.42, primary, 4, (1 - sp) * 0.9);
        drawRing(c, cx, cy, 18 + sp * Math.min(width, height) * 0.28, secondary, 2.5, (1 - sp) * 0.85);
        break;
      }
      default:
        break;
    }
  }

  function step(dtSec) {
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);

    const effDtMs = dtSec * 1000 * (speed >= 4 ? 1.85 : speed >= 2 ? 1.35 : 1);

    for (let i = activeEffects.length - 1; i >= 0; i -= 1) {
      const eff = activeEffects[i];
      eff.elapsed += effDtMs;
      const p = clamp01(eff.elapsed / eff.durationMs);
      renderEffect(ctx, eff, p);
      if (eff.elapsed >= eff.durationMs) {
        activeEffects.splice(i, 1);
      }
    }

    const ptDt = dtSec * (speed >= 4 ? 1.8 : speed >= 2 ? 1.3 : 1);
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const pt = particles[i];
      if (pt.delay > 0) {
        pt.delay -= ptDt;
        continue;
      }
      pt.life += ptDt;
      if (pt.life >= pt.maxLife) {
        particles.splice(i, 1);
        continue;
      }
      const prog = clamp01(pt.life / pt.maxLife);
      if (pt.mode === "spiral_orbit") {
        pt.angle += pt.omega * ptDt;
        pt.oy += pt.vy * ptDt;
        pt.x = pt.ox + Math.cos(pt.angle) * pt.radius;
        pt.y = pt.oy + Math.sin(pt.angle) * pt.radius * 0.55;
      } else if (pt.mode === "tide_vortex") {
        pt.angle += pt.omega * ptDt;
        pt.radius += 54 * ptDt;
        pt.oy += pt.vy * ptDt;
        pt.x = pt.ox + Math.cos(pt.angle) * pt.radius;
        pt.y = pt.oy + Math.sin(pt.angle) * pt.radius * 0.72;
      } else if (pt.mode === "curved_feathers") {
        const mx = (pt.ox + pt.tx) / 2;
        const my = Math.min(pt.oy, pt.ty) - 56;
        const t = easeInOutQuad(prog);
        pt.x = (1 - t) * (1 - t) * pt.ox + 2 * (1 - t) * t * mx + t * t * pt.tx;
        pt.y = (1 - t) * (1 - t) * pt.oy + 2 * (1 - t) * t * my + t * t * pt.ty;
      } else if (pt.mode === "constellation_links" || pt.mode === "imperial_chains") {
        const t = easeOutCubic(prog);
        pt.x = lerp(pt.ox, pt.tx, t);
        pt.y = lerp(pt.oy, pt.ty, t);
      } else {
        if (pt.gravity) pt.vy += pt.gravity * ptDt;
        const swayVx = pt.swayFreq ? Math.sin(pt.life * pt.swayFreq) * pt.swayAmp : 0;
        pt.x += (pt.vx + swayVx) * ptDt;
        pt.y += pt.vy * ptDt;
      }
      const alpha = clamp01(1 - prog);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function tick(ts) {
    rafId = null;
    if (destroyed || paused) return;
    if (activeEffects.length === 0 && particles.length === 0) {
      lastFrameTs = null;
      if (ctx) ctx.clearRect(0, 0, width, height);
      return;
    }
    const dtSec = lastFrameTs === null ? 0.016 : Math.min(0.05, Math.max(0.004, (ts - lastFrameTs) / 1000));
    lastFrameTs = ts;
    step(dtSec);
    if ((activeEffects.length > 0 || particles.length > 0) && !paused && !destroyed && typeof reqFrame === "function") {
      rafId = reqFrame(tick);
    } else if (activeEffects.length === 0 && particles.length === 0 && ctx) {
      ctx.clearRect(0, 0, width, height);
      lastFrameTs = null;
    }
  }

  function ensureLoop() {
    if (destroyed || paused || !ctx) return;
    if (rafId === null && typeof reqFrame === "function") {
      lastFrameTs = nowFn();
      rafId = reqFrame(tick);
    }
  }

  function enqueue(preset, { from = null, targets = [], extra = {} } = {}) {
    // [P1-01] 暂停/后台状态下禁止继续向 VFX 队列追加演出，避免回前台集中积压
    if (destroyed || paused || !preset) return false;
    if (!ctx) init();
    if (!ctx) return false;
    resize();

    const safeTargets = Array.isArray(targets) ? targets.filter(Boolean) : [];
    activeEffects.push({
      gen: generation,
      preset,
      from,
      targets: safeTargets,
      extra,
      elapsed: 0,
      durationMs: Math.max(160, preset.durationMs || 500)
    });

    spawnParticles({
      from,
      targets: safeTargets,
      count: preset.particleCount || 16,
      primary: preset.primary,
      secondary: preset.secondary || preset.primary,
      mode: preset.particleMode || "burst"
    });
    ensureLoop();
    return true;
  }

  function playSkill(skillId, coords = {}) {
    const preset = getSkillVfxPreset(skillId);
    if (!preset) return false;
    return enqueue(preset, coords);
  }

  function playCommon(name, coords = {}) {
    const preset = COMMON_VFX_PRESETS[name];
    if (!preset) return false;
    return enqueue(preset, coords);
  }

  function pause() {
    paused = true;
    if (rafId !== null && typeof cancelFrame === "function") {
      cancelFrame(rafId);
      rafId = null;
    }
    lastFrameTs = null;
  }

  function resume() {
    if (destroyed) return;
    paused = false;
    if (activeEffects.length > 0 || particles.length > 0) {
      ensureLoop();
    }
  }

  function setSpeed(nextSpeed) {
    speed = Number.isFinite(nextSpeed) && nextSpeed > 0 ? nextSpeed : 1;
  }

  function setReducedMotion(flag) {
    reducedMotion = Boolean(flag);
  }

  function clear() {
    generation += 1;
    activeEffects.length = 0;
    particles.length = 0;
    if (rafId !== null && typeof cancelFrame === "function") {
      cancelFrame(rafId);
      rafId = null;
    }
    lastFrameTs = null;
    if (ctx) {
      ctx.clearRect(0, 0, width, height);
    }
  }

  function destroy() {
    clear();
    destroyed = true;
    if (resizeObserver && typeof resizeObserver.disconnect === "function") {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    ctx = null;
    canvas = null;
  }

  return {
    init,
    resize,
    playSkill,
    playCommon,
    step,
    pause,
    resume,
    setSpeed,
    setReducedMotion,
    clear,
    destroy,
    getDebugState: () => ({
      activeEffects: activeEffects.length,
      activeParticles: particles.length,
      particleSnapshot: particles.slice(0, 6).map((p) => ({
        mode: p.mode,
        x: Math.round(p.x * 10) / 10,
        y: Math.round(p.y * 10) / 10,
        vx: Math.round(p.vx * 10) / 10,
        vy: Math.round(p.vy * 10) / 10,
        gravity: p.gravity,
        omega: p.omega,
        delay: Math.round(p.delay * 100) / 100
      })),
      paused,
      destroyed,
      reducedMotion,
      speed,
      hasContext: Boolean(ctx),
      generation
    })
  };
}

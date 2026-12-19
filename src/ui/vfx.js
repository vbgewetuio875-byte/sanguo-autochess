import { hasFinisher, drawFinisher, drawTigerEcho } from "./finisher.js";
// 战斗舞台 Canvas 2D 特效引擎（MVP-1.6：统一时间轴驱动具象 12 技能分镜、动态位移联动、局部打击反馈、关键帧定格与严格预算控制）

import { COMMON_VFX_PRESETS, getSkillVfxPreset } from "./vfx-presets.js";
import { getScaledDurationMs, getSkillHitPhases, getSkillTimeline } from "./skill-timeline.js";
import { easeInCubic, easeInOutCubic, easeOutCubic, sampleDashMotion } from "./skill-geometry.js";
import {
  drawAzureDragonBlade,
  drawBaguaFormation,
  drawBalanceScale,
  drawBambooScroll,
  drawBrokenChain,
  drawChineseDragon,
  drawFireCyclone,
  drawGroundCrack,
  drawImpactBurst,
  drawImperialFlag,
  drawImperialSword,
  drawLotus,
  drawMeteor,
  drawPhoenix,
  drawSerpentSpear,
  drawSpiritShield,
  drawTidalWings,
  drawTigerSpirit,
  drawTwinHalberds,
  drawWarMask
} from "./vfx-shapes.js";

function clamp01(v) {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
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
  let width = 800;
  let height = 400;
  let dpr = 1;
  let speed = 1;
  let paused = false;
  let destroyed = false;
  let generation = 0;
  let rafId = null;
  let lastFrameTs = null;
  let resizeObserver = null;
  let peakParticles = 0;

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

  function isCompactViewport() {
    return (globalThis.innerWidth || width || 1280) <= 920;
  }

  function getParticleCap() {
    return reducedMotion ? 16 : isCompactViewport() ? maxMobileParticles : maxDesktopParticles;
  }

  function resize() {
    if (!canvas || !stageEl || typeof stageEl.getBoundingClientRect !== "function") return;
    const rect = stageEl.getBoundingClientRect();
    const nextW = Math.max(1, Math.round(rect.width));
    const nextH = Math.max(1, Math.round(rect.height));
    const rawDpr = globalThis.devicePixelRatio || 1;
    const nextDpr = Math.min(isCompactViewport() ? 1.5 : 2, Math.max(1, rawDpr));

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
    if (!resizeObserver && typeof globalThis.ResizeObserver === "function" && stageEl) {
      try {
        resizeObserver = new globalThis.ResizeObserver(() => resize());
        resizeObserver.observe(stageEl);
      } catch {
        resizeObserver = null;
      }
    }
    return true;
  }

  // 12 种专属粒子物理初始化（保留全部独立轨迹物理特性，按倍速/移动/减动效严格控预算）
  function spawnParticles({ from, targets, count, primary, secondary, mode }) {
    const origin = from || targets[0] || { x: width / 2, y: height / 2 };
    const tgt = targets[0] || from || origin;
    const cap = getParticleCap();
    const speedBudget = speed >= 4 ? 0.55 : isCompactViewport() ? 0.72 : 1;
    const actualCount = reducedMotion
      ? Math.min(5, Math.max(2, Math.ceil(count / 5)))
      : Math.max(4, Math.round(count * speedBudget));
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
        radius: 20 + (i % 4) * 7,
        omega: 0,
        gravity: 0,
        swayFreq: 0,
        swayAmp: 0,
        delay: 0,
        size: 2.3 + (i % 3) * 1.1,
        color: col,
        life: 0,
        maxLife: 0.42 + (i % 4) * 0.09
      };

      switch (mode) {
        case "arc_sparks": {
          // 关羽·武圣：重劈瞬间沿刀弧切线迸射金青火星
          const a = baseAngle + (frac - 0.5) * 2.1;
          const tangent = a + (dx >= 0 ? Math.PI / 2 : -Math.PI / 2);
          base.delay = 0.06 + (i % 4) * 0.03;
          base.x = tgt.x + Math.cos(a) * 32;
          base.y = tgt.y + Math.sin(a) * 32;
          base.vx = Math.cos(tangent) * (105 + (i % 4) * 26);
          base.vy = Math.sin(tangent) * (105 + (i % 4) * 26);
          break;
        }
        case "radial_shock": {
          // 张飞·咆哮：分段 3 波径向震荡碎屑
          const wave = i % 3;
          base.delay = wave * 0.11;
          const spd = 120 + wave * 36;
          base.x = tgt.x;
          base.y = tgt.y;
          base.vx = Math.cos(base.angle) * spd;
          base.vy = Math.sin(base.angle) * spd;
          base.size = 3 + wave * 0.7;
          break;
        }
        case "rising_embers": {
          // 诸葛亮·火计：烈焰火星上升 + 横向热流正弦摆动
          const anchor = targets.length > 0 ? targets[i % targets.length] : tgt;
          base.x = anchor.x + (frac - 0.5) * 50;
          base.y = anchor.y + 18;
          base.vy = -(82 + (i % 5) * 18);
          base.swayFreq = 9 + (i % 3) * 3;
          base.swayAmp = 48;
          break;
        }
        case "heavy_debris": {
          // 典韦·强袭：强重力黑铁碎石抛物落体
          base.x = tgt.x + (frac - 0.5) * 28;
          base.y = tgt.y;
          base.vx = (frac - 0.5) * 190;
          base.vy = -(135 + (i % 4) * 34);
          base.gravity = 400;
          base.size = 3.8 + (i % 3) * 1.3;
          break;
        }
        case "spiral_orbit": {
          // 赵云·龙胆：围绕施法者自身双旋臂升腾星屑
          base.ox = origin.x;
          base.oy = origin.y + 22;
          base.radius = 30 + (i % 3) * 10;
          base.omega = 9.8;
          base.vy = -52;
          base.x = base.ox + Math.cos(base.angle) * base.radius;
          base.y = base.oy + Math.sin(base.angle) * base.radius * 0.45;
          base.maxLife = 0.62;
          break;
        }
        case "curved_feathers": {
          // 周瑜·反间：沿火凤高抛弧线飞射目标的赤金火羽
          base.ox = origin.x;
          base.oy = origin.y;
          base.tx = tgt.x + (frac - 0.5) * 20;
          base.ty = tgt.y + (frac - 0.5) * 20;
          base.delay = (i % 5) * 0.04;
          base.maxLife = 0.48;
          break;
        }
        case "heartbeat_embers": {
          // 黄盖·苦肉：双段心跳锁链火花扩散
          const beat = i % 2;
          base.delay = beat * 0.14;
          const spd = beat === 0 ? 84 : 138;
          base.vx = Math.cos(base.angle) * spd;
          base.vy = Math.sin(base.angle) * spd;
          break;
        }
        case "ascending_motes": {
          // 刘备·仁德：青金春晖露珠轻盈升腾
          const anchor = targets.length > 0 && i % 2 === 1 ? targets[0] : origin;
          base.x = anchor.x + (frac - 0.5) * 42;
          base.y = anchor.y + 20;
          base.vy = -(38 + (i % 4) * 10);
          base.swayFreq = 4.5;
          base.swayAmp = 18;
          base.maxLife = 0.6;
          break;
        }
        case "constellation_links": {
          // 郭嘉·遗计：星点沿星宿线汇聚至实际受惠队友
          const ally = targets.length > 0 ? targets[i % targets.length] : origin;
          base.ox = origin.x;
          base.oy = origin.y;
          base.tx = ally.x;
          base.ty = ally.y;
          base.delay = frac * 0.14;
          base.maxLife = 0.46;
          break;
        }
        case "steel_shards": {
          // 夏侯惇·刚烈：窄锥角高速寒铁碎芒定向射向伤害来源
          const spread = baseAngle + (frac - 0.5) * 0.42;
          const spd = 175 + (i % 4) * 32;
          base.vx = Math.cos(spread) * spd;
          base.vy = Math.sin(spread) * spd;
          break;
        }
        case "imperial_chains": {
          // 曹操·奸雄：沿施法者与目标双向流动的紫金能量珠
          base.ox = origin.x;
          base.oy = origin.y;
          base.tx = tgt.x;
          base.ty = tgt.y;
          base.delay = frac * 0.16;
          base.maxLife = 0.42;
          base.size = 3.2;
          break;
        }
        case "tide_vortex": {
          // 孙权·制衡：双旋臂江潮水珠旋转扩张上扬
          base.ox = origin.x;
          base.oy = origin.y;
          base.radius = 16 + (i % 3) * 6;
          base.omega = (i % 2 === 0 ? 1 : -1) * 7.8;
          base.vy = -30;
          base.x = origin.x + Math.cos(base.angle) * base.radius;
          base.y = origin.y + Math.sin(base.angle) * base.radius;
          break;
        }
        default: {
          const spd = 72 + (i % 6) * 22;
          base.x = tgt.x;
          base.y = tgt.y;
          base.vx = Math.cos(base.angle) * spd;
          base.vy = Math.sin(base.angle) * spd;
          break;
        }
      }
      particles.push(base);
    }
    if (particles.length > peakParticles) {
      peakParticles = particles.length;
    }
  }

  function drawStar(c, x, y, r, color, alpha) {
    if (r <= 0.5 || alpha <= 0.01) return;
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

  /**
   * 构造螺旋上升中国龙脊柱点列（用于赵云双龙盘旋与关羽青龙俯冲）
   */
  function buildHelixDragonSpine({ center, radiusX, radiusY, baseY, riseHeight, turns, headProgress, phaseOffset, segCount, scale }) {
    const pts = [];
    const span = 0.42; // 龙身覆盖约 0.42 个进度窗口（约 0.75 圈修长龙躯）
    for (let i = 0; i <= segCount; i += 1) {
      const frac = i / segCount; // 0=尾, 1=头
      const localP = Math.max(0, headProgress - (1 - frac) * span);
      const angle = turns * Math.PI * 2 * localP + phaseOffset;
      const radScale = 0.85 + 0.18 * Math.sin(localP * Math.PI);
      const x = center.x + Math.cos(angle) * radiusX * radScale;
      const y = baseY - riseHeight * localP + Math.sin(angle) * radiusY;
      const depth = Math.sin(angle); // <0 在立绘后方，>=0 在立绘前方
      // 龙身粗细曲线：尾部极细 → 中腹浑厚 → 颈部收紧
      const widthProfile = Math.sin(Math.pow(frac, 0.72) * Math.PI * 0.88);
      const bodyW = Math.max(1.8, (2.2 + widthProfile * 8.6) * scale);
      const alpha = clamp01(headProgress > 0.04 ? (0.35 + frac * 0.65) : 0);
      pts.push({ x, y, width: bodyW, depth, alpha });
    }
    return pts;
  }

  /**
   * 减动效模式：严禁高频旋转/剧烈闪烁/震屏，但必须保留 12 技能高辨识度具象轮廓！
   */
  function renderReducedEffect(c, eff, p) {
    const fade = p < 0.2 ? p / 0.2 : clamp01(1 - (p - 0.25) / 0.75);
    const from = eff.from || { x: width * 0.25, y: height * 0.5 };
    const targets = eff.targets.length > 0 ? eff.targets : [from];
    const t0 = targets[0];
    const scale = isCompactViewport() ? 0.62 : 0.88;
    const dir = t0.x >= from.x ? 1 : -1;

    switch (eff.preset.renderer) {
      case "exile_chain":
      case "broken_strings":
        for (const t of targets) drawRing(c,t.x,t.y,35*scale,eff.preset.primary,3,fade);
        break;
      case "crescent_slash":
        drawAzureDragonBlade(c, { x: t0.x - dir * 24, y: t0.y, angle: 0.45, scale: scale * 0.85, dir, alpha: fade, glow: 0.5, smearStrength: 0, bonusActive: Boolean(eff.extra?.bonusActive) }, eff.preset);
        drawRing(c, t0.x, t0.y, 32, eff.preset.secondary, 2.5, fade * 0.8);
        break;
      case "silver_dragon_coil":
        drawSpiritShield(c, { x: from.x, y: from.y, radius: 44 * scale, rot: 0, primary: "#38BDF8", secondary: "#FDE047", alpha: fade });
        for (const s of [-1, 1]) {
          drawChineseDragon(c, [
            { x: from.x + s * 36 * scale, y: from.y + 34 * scale, width: 3 * scale, depth: 1, alpha: fade },
            { x: from.x + s * 42 * scale, y: from.y, width: 7 * scale, depth: 1, alpha: fade },
            { x: from.x + s * 28 * scale, y: from.y - 34 * scale, width: 5 * scale, depth: 1, alpha: fade }
          ], { primary: s < 0 ? "#38BDF8" : "#FDE047", secondary: "#F8FAFC" }, { headScale: scale * 0.8, drawClaws: false });
        }
        break;
      case "bagua_inferno":
        drawBaguaFormation(c, { x: t0.x, y: t0.y, radius: 52 * scale, rot: 0, alpha: fade * 0.88 });
        for (const tgt of targets) drawRing(c, tgt.x, tgt.y, 26, "#F97316", 2.5, fade * 0.8);
        break;
      case "twin_halberd_slam":
        drawTwinHalberds(c, { x: t0.x, y: t0.y, spread: 0.4, slam: 1, scale: scale * 0.82, alpha: fade });
        break;
      case "crimson_feather_fire":
        drawPhoenix(c, { x: (from.x + t0.x) * 0.5, y: (from.y + t0.y) * 0.5 - 12, angle: Math.atan2(t0.y - from.y, t0.x - from.x), scale: scale * 0.85, wingFlap: 0, alpha: fade });
        drawRing(c, t0.x, t0.y, 28, eff.preset.accent, 2.5, fade * 0.8, [5, 4]);
        break;
      case "sonic_barrage":
        drawTigerSpirit(c, { x: t0.x - dir * 24, y: t0.y - 16, scale: scale * 0.8, alpha: fade, roar: 0.4, dir });
        drawRing(c, t0.x, t0.y, 30, eff.preset.primary, 2.5, fade);
        break;
      case "crimson_pulse_fury":
        drawBrokenChain(c, { x: from.x, y: from.y, radius: 36 * scale, snap: 0.45, tier: eff.extra?.triggerIndex || 1, alpha: fade });
        break;
      case "emerald_spring_blessing":
        drawLotus(c, { x: from.x, y: from.y + 8, radius: 36 * scale, bloom: 0.9, alpha: fade });
        for (const ally of targets) drawRing(c, ally.x, ally.y, 28, "#FBBF24", 2.5, fade);
        break;
      case "starfall_scheme":
        drawBambooScroll(c, { x: from.x, y: from.y - 10, unfold: 0.85, alpha: fade, isDeathTrigger: Boolean(eff.extra?.isDeathTrigger) });
        for (const ally of targets) drawSpiritShield(c, { x: ally.x, y: ally.y, radius: 32 * scale, rot: 0, primary: "#6366F1", secondary: "#38BDF8", alpha: fade });
        break;
      case "iron_counter_blade":
        drawWarMask(c, { x: from.x, y: from.y - 8, scale: scale * 0.82, alpha: fade, dir });
        drawRing(c, t0.x, t0.y, 28, "#EF4444", 2.5, fade);
        break;
      case "imperial_command_wave":
        drawImperialFlag(c, { x: from.x, y: from.y - 10, wave: 0, scale: scale * 0.8, alpha: fade });
        drawImperialSword(c, { x: t0.x, y: t0.y, scale: scale * 0.78, alpha: fade, angle: 0 });
        break;
      case "jiangdong_tide_aura":
        drawTidalWings(c, { x: from.x, y: from.y, spread: 0.85, scale: scale * 0.8, alpha: fade });
        drawBalanceScale(c, { x: from.x, y: from.y - 4, tilt: 0, scale: scale * 0.75, alpha: fade });
        break;
      default:
        drawRing(c, from.x, from.y, 32, eff.preset.primary, 2.5, fade * 0.8);
        for (const t of targets) {
          drawRing(c, t.x, t.y, 28, eff.preset.secondary || eff.preset.primary, 2.5, fade * 0.85);
        }
        break;
    }
  }

  function renderEffect(c, eff, p) {
    if (reducedMotion) {
      renderReducedEffect(c, eff, p);
      return;
    }
    if (eff.isSkill) drawFinisher(c, eff, p, width, height, speed);
    const { preset, from, targets, extra, geometry } = eff;
    const primary = preset.primary || "#FDE047";
    const secondary = preset.secondary || "#FFFFFF";
    const accent = preset.accent || "#FEF08A";
    const safeFrom = from || { x: width * 0.26, y: height * 0.5 };
    const t0 = targets[0] || safeFrom;
    const compact = isCompactViewport();
    const scale = compact ? 0.68 : 1;
    const dir = geometry?.facing || (t0.x >= safeFrom.x ? 1 : -1);
    const fadeOut = clamp01(1 - (p - 0.78) / 0.22);

    switch (preset.renderer) {
      case "exile_chain":
      case "broken_strings": {
        const exile = preset.renderer === "exile_chain";
        const impact = getSkillTimeline(preset.id).phases.impact;
        const flight = easeOutCubic(clamp01(p/impact));
        const burst = clamp01((p-impact)/(1-impact));
        c.save();
        c.globalAlpha = fadeOut * clamp01(p*10);
        c.shadowBlur = 9*scale;
        c.shadowColor = primary;
        for (const target of targets) {
          const x = lerp(safeFrom.x,target.x,flight);
          const y = lerp(safeFrom.y,target.y,flight);
          if (exile) {
            // 两条锁链向目标收紧，印章在命中拍落下。
            c.save();
            c.translate(x,y);
            c.scale(scale,scale);
            for (const sign of [-1,1]) {
              c.save();
              c.rotate(sign*Math.PI/4);
              for (let j=-5; j<=5; j++) {
                c.strokeStyle = j%2 ? secondary : primary;
                c.lineWidth = 3;
                c.strokeRect(j*11-7,sign*50*(1-flight)-(j%2?2:5),14,j%2?4:10);
              }
              c.restore();
            }
            if (p>=impact) {
              const size=22+18*(1-burst)**5;
              c.fillStyle="#35184e";
              c.fillRect(-size,-size,size*2,size*2);
              c.strokeStyle=secondary;
              c.strokeRect(-size,-size,size*2,size*2);
              c.fillStyle=secondary;
              c.font="bold "+Math.round(size*1.55)+"px KaiTi,serif";
              c.textAlign="center";
              c.textBaseline="middle";
              c.fillText("封",0,0);
            }
            c.restore();
          } else {
            // 七根琴弦沿施术者与目标的连线振动，命中后从中间断开。
            for (let j=-3;j<=3;j++) {
              const offset=j*7*scale;
              const gap=0.5*burst;
              c.strokeStyle=j%2 ? secondary : primary;
              c.lineWidth=1.8*scale;
              for (const side of [0,1]) {
                const end=0.5+(side?gap:-gap);
                c.beginPath();
                c.moveTo(side?x:safeFrom.x,(side?y:safeFrom.y)+offset);
                c.lineTo(lerp(safeFrom.x,x,end),lerp(safeFrom.y,y,end)+offset*(1+burst*3)+Math.sin(j+p*52)*6);
                c.stroke();
              }
            }
          }
          if (p>=impact) {
            drawRing(c,target.x,target.y,(22+burst*64)*scale,primary,4,fadeOut);
            drawRing(c,target.x,target.y,(15+burst*45)*scale,secondary,2,fadeOut);
          }
        }
        c.restore();
        break;
      }
      // ============================================================
      // 01. 关羽·武圣（P0 样板）：动态冲锋 + 雕花青龙偃月刀召唤/上举/重劈 + 青龙俯冲 + 裂地
      // ============================================================
      case "crescent_slash": {
        const tl = getSkillTimeline("wu_sheng");
        const ph = tl.phases;
        const stopPt = geometry?.end || { x: lerp(safeFrom.x, t0.x, 0.76), y: lerp(safeFrom.y, t0.y, 0.76) };
        const strikePt = geometry?.strikePoint || t0;
        const bonusActive = Boolean(extra?.bonusActive);

        // 0..0.14 蓄势：脚下青色云气收拢
        if (p < 0.20) {
          const gp = clamp01(p / 0.18);
          drawRing(c, safeFrom.x, safeFrom.y, (56 - gp * 30) * scale, primary, 3.2, (1 - gp * 0.35) * 0.9);
          drawRing(c, safeFrom.x, safeFrom.y, (38 - gp * 18) * scale, secondary, 2, (1 - gp * 0.2) * 0.85, [6, 4]);
        }

        // 0.09..0.34 冲锋拖尾青金气流带
        if (p >= ph.windupEnd && p < 0.42) {
          const dp = easeOutCubic(clamp01((p - ph.windupEnd) / (ph.dashEnd - ph.windupEnd)));
          const curX = lerp(safeFrom.x, stopPt.x, dp);
          const curY = lerp(safeFrom.y, stopPt.y, dp);
          const trailAlpha = clamp01(1 - (p - ph.dashEnd) / 0.16) * 0.78;
          c.save();
          c.globalAlpha = trailAlpha;
          for (let s = -1; s <= 1; s += 1) {
            c.strokeStyle = s === 0 ? secondary : primary;
            c.lineWidth = s === 0 ? 5 * scale : 2.8 * scale;
            c.lineCap = "round";
            c.beginPath();
            c.moveTo(safeFrom.x, safeFrom.y + s * 14 * scale);
            c.lineTo(curX, curY + s * 9 * scale);
            c.stroke();
          }
          c.restore();
        }

        // 0.22..0.92 实体雕花青龙偃月刀：召唤凝聚 → 高举蓄势 → 加速自上而下重劈 → 命中停顿 → 消散
        if (p >= 0.22 && p <= 0.94) {
          let bladeAngle = -1.65; // 上举起势角
          let bladeScale = scale * 0.96;
          let bladeAlpha = 1;
          let smear = 0;
          let glow = 0.5;

          // 握柄旋转支点定位在驻停点与命中点之间，并在顶行/横屏时安全限位，防止高举刀尖裁切
          const pivotX = lerp(stopPt.x, strikePt.x, 0.36);
          const rawPivotY = lerp(stopPt.y, strikePt.y, 0.4) + 12 * scale;
          const pivotY = Math.max(82 * scale, Math.min(height - 34 * scale, rawPivotY));

          if (p < ph.summon + 0.05) {
            // 凝聚召唤
            const sp = easeOutCubic((p - 0.22) / (ph.summon + 0.05 - 0.22));
            bladeAngle = -1.45 - 0.35 * sp;
            bladeScale = scale * (0.48 + 0.52 * sp);
            bladeAlpha = sp;
            glow = sp;
            drawRing(c, pivotX, pivotY - 40 * scale, 24 * (1 - sp) + 14, secondary, 2.5, sp * 0.9);
          } else if (p < ph.raiseEnd) {
            // 举刀蓄势：刀身昂扬高举，金色云鳞纹点亮
            const up = easeInOutCubic((p - (ph.summon + 0.05)) / Math.max(0.01, ph.raiseEnd - (ph.summon + 0.05)));
            bladeAngle = -1.80 - 0.38 * up; // 最高点约 -125°（明显头顶高举）
            bladeScale = scale * (1.0 + 0.08 * up);
            glow = 0.7 + 0.3 * up;
          } else if (p < ph.impact) {
            // 自上而下加速重劈（ease-in cubic 营造沉重下砸重量感 + 2~3 层刀光残影）
            const ch = easeInCubic((p - ph.raiseEnd) / Math.max(0.01, ph.impact - ph.raiseEnd));
            bladeAngle = lerp(-2.18, 1.08, ch);
            bladeScale = scale * (1.08 + (bonusActive ? 0.14 : 0.06) * ch);
            smear = 0.25 + 0.75 * ch;
            glow = 1;
          } else if (p < ph.hitStopEnd) {
            // 命中停顿（Hit Stop）：锁定刀刃嵌入目标瞬间
            bladeAngle = 1.08;
            bladeScale = scale * (bonusActive ? 1.22 : 1.14);
            smear = 0.85;
            glow = 1;
          } else {
            // 劈完收势并随关羽回位淡散
            const rec = clamp01((p - ph.hitStopEnd) / (0.94 - ph.hitStopEnd));
            bladeAngle = 1.08 + 0.16 * easeOutCubic(rec);
            bladeScale = scale * (1.14 - 0.2 * rec);
            bladeAlpha = clamp01(1 - rec * 1.15);
            smear = Math.max(0, 0.5 * (1 - rec * 2.5));
          }

          drawAzureDragonBlade(
            c,
            {
              x: pivotX,
              y: pivotY,
              angle: bladeAngle,
              scale: bladeScale,
              dir,
              alpha: bladeAlpha,
              glow,
              smearStrength: smear,
              bonusActive
            },
            { primary, secondary, accent }
          );
        }

        // 0.56..0.84 命中瞬间白金爆裂冲击 + 地面斩裂纹
        if (p >= ph.impact - 0.02 && p <= 0.90) {
          const bp = clamp01((p - (ph.impact - 0.02)) / 0.26);
          if (bp < 1) {
            drawImpactBurst(c, {
              x: strikePt.x,
              y: strikePt.y,
              radius: (bonusActive ? 68 : 54) * scale,
              progress: bp,
              primary: bonusActive ? "#FDE047" : primary,
              secondary: "#FFFFFF",
              alpha: 0.95
            });
          }
          const cp = easeOutCubic(clamp01((p - ph.impact) / 0.18));
          const cFade = clamp01(1 - (p - 0.74) / 0.18);
          drawGroundCrack(c, {
            x: strikePt.x,
            y: strikePt.y + 22 * scale,
            radius: (bonusActive ? 74 : 56) * scale,
            progress: cp,
            primary: bonusActive ? "#FACC15" : primary,
            secondary: "#FEF9C3",
            alpha: cFade
          });
        }

        // 0.42..0.82 青龙虚影沿刀芒俯冲穿过命中点
        if (p >= 0.42 && p <= 0.84) {
          const dp = clamp01((p - 0.42) / 0.40);
          const dFade = dp < 0.2 ? dp / 0.2 : clamp01(1 - (dp - 0.65) / 0.35);
          const segCount = compact ? 12 : 18;
          const spine = [];
          for (let i = 0; i <= segCount; i += 1) {
            const frac = i / segCount;
            const t = clamp01(dp - (1 - frac) * 0.36);
            const arcA = lerp(-2.0, 0.95, easeOutCubic(t));
            const r = (92 + Math.sin(frac * Math.PI) * 14) * scale;
            const px = strikePt.x - dir * 24 * scale + Math.cos(arcA) * r * dir;
            const py = strikePt.y + Math.sin(arcA) * r * 0.82;
            const w = Math.max(2, Math.sin(Math.pow(frac, 0.75) * Math.PI * 0.88) * (bonusActive ? 10.5 : 8.5) * scale);
            spine.push({ x: px, y: py, width: w, depth: 1, alpha: dFade * (0.4 + frac * 0.6) });
          }
          drawChineseDragon(
            c,
            spine,
            {
              primary: bonusActive ? "#10B981" : "#22C55E",
              secondary: bonusActive ? "#FEF08A" : "#A7F3D0",
              belly: "#ECFDF5",
              eyeColor: bonusActive ? "#FFFFFF" : "#FDE047",
              hornColor: "#FACC15"
            },
            { pass: "all", whiskerWave: p * 18, headScale: scale * (bonusActive ? 1.05 : 0.9), drawClaws: false }
          );
        }
        break;
      }

      // ============================================================
      // 05. 赵云·龙胆（P0 样板，仅自身）：双条具象中国龙前后穿行盘旋上升 + 昂首 + 龙鳞护体
      // ============================================================
      case "silver_dragon_coil": {
        const boxW = geometry?.actorBox?.width || (compact ? 66 : 132);
        const boxH = geometry?.actorBox?.height || (compact ? 64 : 122);
        const rx = boxW * 0.72;
        const ry = boxH * 0.16;
        const baseY = safeFrom.y + boxH * 0.44;
        const riseH = boxH * 1.08;
        const segCount = compact ? 16 : 26;

        // 0..0.18 脚下银蓝云雾聚气
        if (p < 0.28) {
          const gp = clamp01(p / 0.18);
          const gFade = p < 0.16 ? gp : clamp01(1 - (p - 0.16) / 0.12);
          c.save();
          c.globalAlpha = gFade * 0.8;
          c.strokeStyle = "#38BDF8";
          c.lineWidth = 3 * scale;
          c.beginPath();
          c.ellipse(safeFrom.x, baseY, rx * (1.15 - gp * 0.35), ry * 1.4, 0, 0, Math.PI * 2);
          c.stroke();
          c.strokeStyle = "#F8FAFC";
          c.lineWidth = 1.8 * scale;
          c.beginPath();
          c.ellipse(safeFrom.x, baseY, rx * (0.78 - gp * 0.2), ry, 0, 0, Math.PI * 2);
          c.stroke();
          c.restore();
        }

        // 0.10..0.92 两条具象中国龙（银蓝龙 + 银金龙，相差 π 相位）围绕赵云前后盘旋上升！
        if (p >= 0.10 && p <= 0.94) {
          const coilP = easeInOutQuad(clamp01((p - 0.10) / 0.72));
          const dragonAlpha = p < 0.18 ? (p - 0.10) / 0.08 : p > 0.80 ? clamp01(1 - (p - 0.80) / 0.14) : 1;

          // 遮挡矩形（略内缩于赵云立绘画框），让后侧龙身真实穿行于立绘之后！
          const occludeRect = {
            x: safeFrom.x - boxW * 0.38,
            y: safeFrom.y - boxH * 0.42,
            width: boxW * 0.76,
            height: boxH * 0.84
          };

          const dragonStyles = [
            {
              phaseOffset: 0, // 银蓝龙（体现受击减免）
              style: { primary: "#38BDF8", secondary: "#E0F2FE", belly: "#FFFFFF", eyeColor: "#FDE047", hornColor: "#BAE6FD" }
            },
            {
              phaseOffset: Math.PI, // 银金龙（体现下次增伤）
              style: { primary: "#F59E0B", secondary: "#FEF08A", belly: "#FFFBEB", eyeColor: "#38BDF8", hornColor: "#FFFFFF" }
            }
          ];

          const spines = dragonStyles.map((d) =>
            buildHelixDragonSpine({
              center: safeFrom,
              radiusX: rx,
              radiusY: ry,
              baseY,
              riseHeight: riseH,
              turns: 1.75,
              headProgress: coilP,
              phaseOffset: d.phaseOffset,
              segCount,
              scale: scale * 0.92
            }).map((pt) => ({ ...pt, alpha: pt.alpha * dragonAlpha }))
          );

          // 第一遍：后侧龙身（depth < 0，绕至赵云立绘背后被遮挡裁剪）
          for (let d = 0; d < 2; d += 1) {
            drawChineseDragon(c, spines[d], dragonStyles[d].style, {
              pass: "back",
              occludeRect,
              whiskerWave: p * 20 + d * Math.PI,
              headScale: scale * 0.92,
              drawClaws: !compact
            });
          }

          // 第二遍：前侧龙身（depth >= 0，昂扬环绕于赵云身前）
          for (let d = 0; d < 2; d += 1) {
            drawChineseDragon(c, spines[d], dragonStyles[d].style, {
              pass: "front",
              whiskerWave: p * 20 + d * Math.PI,
              headScale: scale * 0.96,
              drawClaws: !compact
            });
          }

          // 0.72..0.85 双龙昂首能量汇聚光环
          if (p >= 0.70 && p <= 0.88) {
            const rp = clamp01((p - 0.70) / 0.16);
            drawRing(c, safeFrom.x, safeFrom.y - boxH * 0.25, (20 + rp * 38) * scale, "#FEF08A", 2.8, (1 - rp) * 0.9);
          }
        }

        // 0.78..1.00 双龙化为交叠龙鳞护体屏障
        if (p >= 0.76) {
          const sp = easeOutCubic(clamp01((p - 0.76) / 0.16));
          const sFade = p > 0.90 ? clamp01(1 - (p - 0.90) / 0.10) : 1;
          drawSpiritShield(c, {
            x: safeFrom.x,
            y: safeFrom.y,
            radius: Math.max(boxW, boxH) * (0.44 + 0.12 * sp),
            rot: (p - 0.76) * 0.8,
            primary: "#38BDF8",
            secondary: "#FDE047",
            alpha: sp * sFade * 0.94
          });
        }
        break;
      }

      // ============================================================
      // 02. 张飞·咆哮：一次冲锋 + 黑金虎首战魂 + 丈八蛇矛 1~3 段真实连刺
      // ============================================================
      case "sonic_barrage": {
        const stopPt = geometry?.end || { x: lerp(safeFrom.x, t0.x, 0.72), y: lerp(safeFrom.y, t0.y, 0.72) };
        const strikePt = geometry?.strikePoint || t0;
        // [R2-B] 实战关联模式（eventDrivenFollowHits=true）下，skill_trigger 仅绘制第 1 段穿刺；第 2/3 段由真实 damage 事件触发 serpent_spear_thrust，彻底消除嵌套反击期间提前出画
        const actualHits = extra?.eventDrivenFollowHits
          ? 1
          : Math.max(1, Math.min(3, Number(extra?.actualHits) || 3));
        const hitPhases = getSkillHitPhases("pao_xiao", actualHits);

        // 起势赤黑声波压缩
        if (p < 0.24) {
          const gp = clamp01(p / 0.22);
          drawRing(c, safeFrom.x, safeFrom.y, (50 - gp * 26) * scale, primary, 3.5, 1 - gp * 0.3);
        }

        // 虎首战魂在驻停点上方咆哮显形
        if (p >= 0.16 && p <= 0.92) {
          const tigerAlpha = p < 0.26 ? (p - 0.16) / 0.10 : clamp01(1 - (p - 0.78) / 0.14);
          const roar = p >= (hitPhases[hitPhases.length - 1] - 0.04) ? 1 : 0.45;
          drawTigerSpirit(c, {
            x: stopPt.x - dir * 10 * scale,
            y: stopPt.y - 32 * scale,
            scale: scale * (0.85 + roar * 0.24),
            alpha: tigerAlpha * 0.9,
            roar,
            dir
          });
        }

        // 严格按真实命中段次绘制丈八蛇矛三向穿刺（1 斜刺、2 反交叉、3 虎啸正面重击）
        const thrustOffsets = [
          { sx: -24, sy: -26, tx: 10, ty: 16 },
          { sx: -24, sy: 26, tx: 10, ty: -16 },
          { sx: -34, sy: 0, tx: 18, ty: 0 }
        ];
        for (let h = 0; h < hitPhases.length; h += 1) {
          const hp = hitPhases[h];
          const winStart = hp - 0.11;
          const winEnd = hp + 0.14;
          if (p >= winStart && p <= winEnd) {
            const lp = clamp01((p - winStart) / (hp - winStart));
            const fade = p > hp ? clamp01(1 - (p - hp) / 0.14) : 1;
            const off = thrustOffsets[h];
            const x0 = stopPt.x + dir * off.sx * scale;
            const y0 = stopPt.y + off.sy * scale;
            const x1 = lerp(x0, strikePt.x + dir * off.tx * scale, easeOutCubic(lp));
            const y1 = lerp(y0, strikePt.y + off.ty * scale, easeOutCubic(lp));
            drawSerpentSpear(c, {
              x0,
              y0,
              x1,
              y1,
              alpha: fade,
              width: (h === 2 ? 10 : 7) * scale,
              color: h === 2 ? "#EF4444" : "#F59E0B"
            });
            if (p >= hp) {
              const bp = clamp01((p - hp) / 0.14);
              drawImpactBurst(c, {
                x: strikePt.x,
                y: strikePt.y + off.ty * 0.4 * scale,
                radius: (h === 2 ? 60 : 38) * scale,
                progress: bp,
                primary: h === 2 ? "#EF4444" : "#F59E0B",
                secondary: "#FEF08A",
                alpha: 0.92
              });
              if (h === 2) {
                drawGroundCrack(c, { x: strikePt.x, y: strikePt.y + 18 * scale, radius: 58 * scale, progress: easeOutCubic(bp), primary: "#F59E0B", secondary: "#FEF08A", alpha: 1 - bp * 0.5 });
              }
            }
          }
        }
        break;
      }

      // ============================================================
      // 03. 诸葛亮·火计：太极八卦双层反向旋转阵 + 火龙卷 + 多目标火焰流星砸落
      // ============================================================
      case "bagua_inferno": {
        const tgts = targets.length > 0 ? targets : [{ x: width * 0.72, y: height * 0.5 }];
        const cx = tgts.reduce((s, t) => s + t.x, 0) / tgts.length;
        const cy = tgts.reduce((s, t) => s + t.y, 0) / tgts.length;

        // 诸葛亮身前青白羽扇展开微光
        if (p < 0.34) {
          const fp = clamp01(p / 0.24);
          drawRing(c, safeFrom.x, safeFrom.y, (18 + fp * 28) * scale, primary, 2.5, (1 - p / 0.34) * 0.9);
        }

        // 精细太极八卦阵（外正转八爻 + 内反转阴阳鱼）
        const baguaIn = easeOutCubic(clamp01((p - 0.08) / 0.34));
        if (p >= 0.08) {
          drawBaguaFormation(c, {
            x: cx,
            y: cy,
            radius: (compact ? 64 : 92) * baguaIn,
            rot: p * Math.PI * 1.5,
            alpha: fadeOut * 0.92,
            glow: p > 0.32 ? 1 : 0.4
          });
        }

        // 0.30..0.64 火焰流星从天斜落至每个真实敌方目标
        if (p >= 0.28 && p <= 0.72) {
          for (let i = 0; i < tgts.length; i += 1) {
            const tgt = tgts[i];
            const stagger = i * 0.04;
            const mp = clamp01((p - 0.28 - stagger) / 0.30);
            if (mp > 0 && mp < 1) {
              const mx = lerp(tgt.x - dir * 90 * scale, tgt.x, easeInCubic(mp));
              const my = lerp(tgt.y - 140 * scale, tgt.y, easeInCubic(mp));
              drawMeteor(c, { x: mx, y: my, vx: dir * 0.65, vy: 1, size: 15 * scale, alpha: 0.96 });
            }
          }
        }

        // 0.54..0.96 各目标火龙卷冲天与爆裂冲击
        if (p >= 0.52) {
          for (let i = 0; i < tgts.length; i += 1) {
            const tgt = tgts[i];
            const stagger = i * 0.04;
            const fp = clamp01((p - 0.54 - stagger) / 0.38);
            if (fp > 0) {
              const hWave = Math.sin(clamp01(fp) * Math.PI);
              drawFireCyclone(c, {
                x: tgt.x,
                y: tgt.y + 10 * scale,
                height: (compact ? 74 : 112) * (0.4 + 0.6 * hWave),
                width: (compact ? 30 : 44),
                phase: p,
                alpha: fadeOut * 0.92
              });
              if (fp < 0.6) {
                drawImpactBurst(c, {
                  x: tgt.x,
                  y: tgt.y,
                  radius: 46 * scale,
                  progress: fp / 0.6,
                  primary: "#F97316",
                  secondary: "#FEF3C7",
                  alpha: 0.9
                });
              }
            }
          }
        }
        break;
      }

      // ============================================================
      // 04. 典韦·强袭：暗红自损气血收缩 + 赤色残影突进 + 双黑铁重戟交叉砸落 + 裂地
      // ============================================================
      case "twin_halberd_slam": {
        const stopPt = geometry?.end || { x: lerp(safeFrom.x, t0.x, 0.76), y: lerp(safeFrom.y, t0.y, 0.76) };
        const strikePt = geometry?.strikePoint || t0;
        // 0..0.28 典韦自身暗红自损收缩环（明确区分自损代价）
        if (p < 0.28) {
          const sp = clamp01(p / 0.22);
          drawRing(c, safeFrom.x, safeFrom.y, (48 - sp * 30) * scale, secondary, 4.2, 1 - sp * 0.3);
        }

        // 0.18..0.44 冲锋赤色残影拖尾（衔接自损蓄力与双戟现身，零断帧）
        if (p >= 0.18 && p <= 0.46) {
          const dp = easeOutCubic(clamp01((p - 0.18) / 0.18));
          const curX = lerp(safeFrom.x, stopPt.x, dp);
          const curY = lerp(safeFrom.y, stopPt.y, dp);
          const trailFade = clamp01(1 - (p - 0.36) / 0.10);
          c.save();
          c.globalAlpha = trailFade * 0.82;
          for (let s = -1; s <= 1; s += 1) {
            c.strokeStyle = s === 0 ? primary : secondary;
            c.lineWidth = (s === 0 ? 6 : 3) * scale;
            c.lineCap = "round";
            c.beginPath();
            c.moveTo(safeFrom.x, safeFrom.y + s * 13 * scale);
            c.lineTo(curX, curY + s * 8 * scale);
            c.stroke();
          }
          drawRing(c, curX, curY, 24 * scale, secondary, 2.8, trailFade * 0.75);
          c.restore();
        }

        // 0.30..0.90 双黑铁重戟显形 → 高举 → 沉重交叉砸落
        if (p >= 0.30 && p <= 0.92) {
          let slam = 0;
          let alpha = 1;
          if (p < 0.48) {
            alpha = clamp01((p - 0.30) / 0.14);
            slam = 0;
          } else if (p < 0.60) {
            slam = easeInCubic((p - 0.48) / 0.12);
          } else if (p < 0.66) {
            slam = 1;
          } else {
            slam = 1;
            alpha = clamp01(1 - (p - 0.66) / 0.26);
          }
          drawTwinHalberds(c, {
            x: strikePt.x,
            y: strikePt.y - 6 * scale,
            spread: 1,
            slam,
            scale: scale * 0.96,
            alpha
          });
        }

        // 0.58..0.90 砸地爆裂与深红金地裂
        if (p >= 0.58) {
          const bp = clamp01((p - 0.58) / 0.24);
          if (bp < 1) {
            drawImpactBurst(c, { x: strikePt.x, y: strikePt.y, radius: 64 * scale, progress: bp, primary: "#D97706", secondary: "#FEF08A", alpha: 0.96 });
          }
          drawGroundCrack(c, {
            x: strikePt.x,
            y: strikePt.y + 20 * scale,
            radius: 66 * scale,
            progress: easeOutCubic(clamp01((p - 0.58) / 0.18)),
            primary: "#DC2626",
            secondary: "#F59E0B",
            alpha: clamp01(1 - (p - 0.74) / 0.20)
          });
        }
        break;
      }

      // ============================================================
      // 06. 周瑜·反间：具象赤金火凤展翅振翼弧线俯冲 + 火焰紫印封印
      // ============================================================
      case "crimson_feather_fire": {
        const ctrlX = (safeFrom.x + t0.x) * 0.5;
        const ctrlY = Math.min(safeFrom.y, t0.y) - (compact ? 48 : 82);

        if (p < 0.72) {
          const fly = easeInOutQuad(clamp01((p - 0.10) / 0.52));
          const bx = (1 - fly) * (1 - fly) * safeFrom.x + 2 * (1 - fly) * fly * ctrlX + fly * fly * t0.x;
          const by = (1 - fly) * (1 - fly) * safeFrom.y + 2 * (1 - fly) * fly * ctrlY + fly * fly * t0.y;
          const tx = 2 * (1 - fly) * (ctrlX - safeFrom.x) + 2 * fly * (t0.x - ctrlX);
          const ty = 2 * (1 - fly) * (ctrlY - safeFrom.y) + 2 * fly * (t0.y - ctrlY);
          const ang = Math.atan2(ty || 0.001, tx || dir);

          // 凤凰火尾弧光轨
          c.save();
          c.globalAlpha = clamp01(1 - (p - 0.55) / 0.18) * 0.75;
          c.strokeStyle = secondary;
          c.lineWidth = 4 * scale;
          c.beginPath();
          c.moveTo(safeFrom.x, safeFrom.y);
          c.quadraticCurveTo(ctrlX, ctrlY, bx, by);
          c.stroke();
          c.restore();

          drawPhoenix(c, {
            x: bx,
            y: by,
            angle: ang,
            scale: scale * (0.72 + 0.35 * Math.sin(fly * Math.PI)),
            wingFlap: p * 26,
            alpha: p < 0.18 ? p / 0.18 : clamp01(1 - (p - 0.58) / 0.14)
          });
        }

        if (p >= 0.58) {
          const bp = clamp01((p - 0.58) / 0.28);
          if (bp < 1) {
            drawImpactBurst(c, { x: t0.x, y: t0.y, radius: 52 * scale, progress: bp, primary: "#EF4444", secondary: "#FEF08A", alpha: 0.92 });
          }
          // 暗紫绯红离间减益封印环
          const sp = clamp01((p - 0.64) / 0.34);
          drawRing(c, t0.x, t0.y, (38 - sp * 10) * scale, accent, 3.2, (1 - sp * 0.6) * fadeOut, [7, 5]);
          drawRing(c, t0.x, t0.y, (26 + sp * 14) * scale, primary, 2.2, (1 - sp) * 0.9);
        }
        break;
      }

      // ============================================================
      // 07. 黄盖·苦肉（仅自身）：锁链绷断 + 碎甲 + triggerIndex 1/2/3 递进战魂爆发
      // ============================================================
      case "crimson_pulse_fury": {
        const tier = Math.max(1, Math.min(3, Number(extra?.triggerIndex) || 1));
        const snap = easeOutCubic(clamp01((p - 0.22) / 0.45));
        drawBrokenChain(c, {
          x: safeFrom.x,
          y: safeFrom.y,
          radius: 36 * scale,
          snap,
          tier,
          alpha: fadeOut
        });
        if (p >= 0.45) {
          const bp = clamp01((p - 0.45) / 0.36);
          drawRing(c, safeFrom.x, safeFrom.y, (18 + bp * (42 + tier * 10)) * scale, primary, 4, (1 - bp) * 0.95);
          drawStar(c, safeFrom.x, safeFrom.y - bp * 24 * scale, (12 + tier * 3) * scale, accent, 1 - bp);
        }
        break;
      }

      // ============================================================
      // 08. 刘备·仁德：翠金重瓣莲花 + 自愈青柱 + 暖金流光飞抵真实受惠队友
      // ============================================================
      case "emerald_spring_blessing": {
        const bloom = easeOutCubic(clamp01(p / 0.42));
        drawLotus(c, { x: safeFrom.x, y: safeFrom.y + 10 * scale, radius: 42 * scale, bloom, rot: p * 0.65, alpha: fadeOut * 0.95 });

        // 自身翠绿治疗光柱
        if (p >= 0.25) {
          c.save();
          c.globalAlpha = fadeOut * 0.72;
          const grad = c.createLinearGradient(safeFrom.x, safeFrom.y - 60 * scale, safeFrom.x, safeFrom.y + 24 * scale);
          grad.addColorStop(0, "rgba(16, 185, 129, 0)");
          grad.addColorStop(0.5, primary);
          grad.addColorStop(1, "rgba(16, 185, 129, 0.12)");
          c.fillStyle = grad;
          c.fillRect(safeFrom.x - 22 * scale, safeFrom.y - 60 * scale, 44 * scale, 84 * scale);
          c.restore();
        }

        // 金绿祝福流光仅飞向实际受惠队友（不含自身）
        for (const ally of targets) {
          if (ally.x === safeFrom.x && ally.y === safeFrom.y) continue;
          const ap = easeInOutQuad(clamp01((p - 0.24) / 0.52));
          const mx = (safeFrom.x + ally.x) * 0.5;
          const my = (safeFrom.y + ally.y) * 0.5 - 32 * scale;
          const lx = (1 - ap) * (1 - ap) * safeFrom.x + 2 * (1 - ap) * ap * mx + ap * ap * ally.x;
          const ly = (1 - ap) * (1 - ap) * safeFrom.y + 2 * (1 - ap) * ap * my + ap * ap * ally.y;
          c.save();
          c.globalAlpha = fadeOut;
          c.strokeStyle = secondary;
          c.lineWidth = 3.8 * scale;
          c.beginPath();
          c.moveTo(safeFrom.x, safeFrom.y);
          c.quadraticCurveTo(mx, my, lx, ly);
          c.stroke();
          drawStar(c, lx, ly, 12 * scale, accent, fadeOut);
          if (ap > 0.7) {
            drawRing(c, ally.x, ally.y, (26 + (ap - 0.7) * 48) * scale, secondary, 3, fadeOut);
          }
          c.restore();
        }
        break;
      }

      // ============================================================
      // 09. 郭嘉·遗计：冰蓝竹简展开 + 星宿连线至真实受惠队友 + 护盾（阵亡触发增加魂光）
      // ============================================================
      case "starfall_scheme": {
        const isDeath = Boolean(extra?.isDeathTrigger);
        const unfold = easeOutCubic(clamp01(p / 0.36));
        drawBambooScroll(c, {
          x: safeFrom.x,
          y: safeFrom.y - 12 * scale,
          unfold,
          alpha: fadeOut * 0.96,
          isDeathTrigger: isDeath
        });
        if (isDeath) {
          drawRing(c, safeFrom.x, safeFrom.y, (24 + easeOutCubic(p) * 58) * scale, "#38BDF8", 3.2, fadeOut * 0.85, [6, 4]);
        }

        for (const ally of targets) {
          if (ally.x === safeFrom.x && ally.y === safeFrom.y) continue;
          const sp = easeOutCubic(clamp01((p - 0.16) / 0.46));
          const ex = lerp(safeFrom.x, ally.x, sp);
          const ey = lerp(safeFrom.y, ally.y, sp);
          c.save();
          c.globalAlpha = fadeOut;
          c.strokeStyle = secondary;
          c.lineWidth = 2.8 * scale;
          c.beginPath();
          c.moveTo(safeFrom.x, safeFrom.y);
          c.lineTo(ex, ey);
          c.stroke();
          drawStar(c, ex, ey, 11 * scale, accent, fadeOut);
          if (sp > 0.65) {
            drawSpiritShield(c, {
              x: ally.x,
              y: ally.y,
              radius: 38 * scale,
              rot: p * 1.1,
              primary: isDeath ? "#38BDF8" : primary,
              secondary: accent,
              alpha: fadeOut * 0.92
            });
          }
          c.restore();
        }
        break;
      }

      // ============================================================
      // 10. 夏侯惇·刚烈：独眼战魂面甲闪现 + 短距突进逆向黑红反击刀影
      // ============================================================
      case "iron_counter_blade": {
        const stopPt = geometry?.end || safeFrom;
        if (p < 0.64) {
          const mp = p < 0.16 ? p / 0.16 : clamp01(1 - (p - 0.38) / 0.26);
          drawWarMask(c, { x: stopPt.x, y: stopPt.y - 24 * scale, scale: scale * (0.9 + 0.16 * mp), alpha: mp * 0.95, dir });
        }
        if (p >= 0.22) {
          const sp = easeOutCubic(clamp01((p - 0.22) / 0.32));
          const sFade = clamp01(1 - (p - 0.64) / 0.34);
          c.save();
          c.globalAlpha = sFade;
          // 锯齿猩红反击刀芒
          c.strokeStyle = secondary;
          c.lineWidth = 9 * scale;
          c.lineCap = "round";
          c.beginPath();
          c.moveTo(stopPt.x, stopPt.y);
          c.lineTo(lerp(stopPt.x, t0.x, sp), lerp(stopPt.y, t0.y, sp));
          c.stroke();
          c.strokeStyle = "#FFFFFF";
          c.lineWidth = 2.6 * scale;
          c.stroke();

          // 命中目标逆向重斩弧与火花
          if (p >= 0.44) {
            const bp = clamp01((p - 0.44) / 0.32);
            c.strokeStyle = secondary;
            c.lineWidth = 7 * scale;
            c.beginPath();
            c.moveTo(t0.x + dir * 36 * scale, t0.y - 34 * scale);
            c.lineTo(t0.x - dir * 36 * scale, t0.y + 34 * scale);
            c.stroke();
            drawImpactBurst(c, { x: t0.x, y: t0.y, radius: 52 * scale, progress: bp, primary: secondary, secondary: "#E2E8F0", alpha: 0.95 });
          }
          c.restore();
        }
        break;
      }

      // ============================================================
      // 11. 曹操·奸雄：飘动魏武帝王大旗 + 倚天剑镇压来源 + 紫金能量回流自身
      // ============================================================
      case "imperial_command_wave": {
        drawImperialFlag(c, {
          x: safeFrom.x - dir * 18 * scale,
          y: safeFrom.y - 16 * scale,
          wave: p * 14,
          scale: scale * 0.92,
          alpha: fadeOut * 0.95
        });

        // 倚天剑自天镇压目标（若目标存在且非自身）
        if (t0.x !== safeFrom.x || t0.y !== safeFrom.y) {
          const drop = easeInCubic(clamp01((p - 0.16) / 0.38));
          const swordY = lerp(t0.y - 110 * scale, t0.y - 4 * scale, drop);
          drawImperialSword(c, {
            x: t0.x,
            y: swordY,
            scale: scale * 0.95,
            alpha: clamp01((p - 0.10) / 0.14) * fadeOut,
            angle: 0
          });
          if (p >= 0.52) {
            // 紫金霸气沿路径回流曹操
            const rp = easeOutCubic(clamp01((p - 0.52) / 0.36));
            const rx = lerp(t0.x, safeFrom.x, rp);
            const ry = lerp(t0.y, safeFrom.y, rp);
            c.save();
            c.globalAlpha = fadeOut;
            c.strokeStyle = secondary;
            c.lineWidth = 4 * scale;
            c.setLineDash([10, 6]);
            c.beginPath();
            c.moveTo(t0.x, t0.y);
            c.lineTo(rx, ry);
            c.stroke();
            c.restore();
            drawStar(c, rx, ry, 13 * scale, secondary, fadeOut);
            drawRing(c, t0.x, t0.y, 34 * scale, primary, 3, fadeOut * 0.85);
          }
        }
        // 曹操自身金色气焰升起
        if (p >= 0.62) {
          const sp = clamp01((p - 0.62) / 0.36);
          drawRing(c, safeFrom.x, safeFrom.y, (22 + sp * 34) * scale, secondary, 3.2, (1 - sp * 0.7) * fadeOut);
        }
        break;
      }

      // ============================================================
      // 12. 孙权·制衡（仅自身）：江东碧涛双翼展开 + 金色双盘天平由倾斜归于平衡
      // ============================================================
      case "jiangdong_tide_aura": {
        const spread = easeOutCubic(clamp01((p - 0.08) / 0.42));
        // 天平由明显倾斜（0.34 rad）归于精确水平平衡（0 rad）
        const tilt = (1 - easeOutCubic(clamp01((p - 0.24) / 0.42))) * 0.34;
        drawTidalWings(c, {
          x: safeFrom.x,
          y: safeFrom.y + 4 * scale,
          spread,
          scale: scale * 0.92,
          alpha: fadeOut * 0.94
        });
        drawBalanceScale(c, {
          x: safeFrom.x,
          y: safeFrom.y - 6 * scale,
          tilt,
          scale: scale * 0.88,
          alpha: fadeOut * 0.98
        });
        if (p >= 0.62) {
          const bp = clamp01((p - 0.62) / 0.35);
          drawRing(c, safeFrom.x, safeFrom.y, (26 + bp * 40) * scale, accent, 3, (1 - bp) * 0.95);
        }
        break;
      }

      // ============================================================
      // 通用战斗特效
      // ============================================================
      case "normal_slash": {
        const sp = easeOutCubic(p);
        c.save();
        c.globalAlpha = 1 - sp * 0.82;
        c.strokeStyle = primary;
        c.lineWidth = 5 * scale;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(t0.x - dir * 28 * scale * sp, t0.y - 24 * scale * sp);
        c.lineTo(t0.x + dir * 28 * scale * sp, t0.y + 24 * scale * sp);
        c.stroke();
        drawImpactBurst(c, { x: t0.x, y: t0.y, radius: 28 * scale, progress: sp, primary: secondary, secondary: "#FFFFFF", alpha: 0.8 });
        c.restore();
        break;
      }
      case "hit_spark": {
        drawImpactBurst(c, { x: t0.x, y: t0.y, radius: 34 * scale, progress: p, primary, secondary, alpha: 0.9 });
        break;
      }
      case "serpent_spear_thrust": {
        const hitNum = Number(extra?.hitIndex) || 2;
        drawTigerEcho(c, t0, p, hitNum, scale);
        const off = hitNum >= 3 ? { sx: -54, sy: 0, tx: 18, ty: 0 } : { sx: -46, sy: 26, tx: 12, ty: -16 };
        const x0 = t0.x + dir * off.sx * scale;
        const y0 = t0.y + off.sy * scale;
        const thrustP = easeOutCubic(clamp01(p / 0.45));
        drawSerpentSpear(c, {
          x0,
          y0,
          x1: lerp(x0, t0.x + dir * off.tx * scale, thrustP),
          y1: lerp(y0, t0.y + off.ty * scale, thrustP),
          alpha: 1 - clamp01((p - 0.55) / 0.45),
          width: (hitNum >= 3 ? 10 : 7.5) * scale,
          color: hitNum >= 3 ? "#EF4444" : "#F59E0B"
        });
        drawImpactBurst(c, {
          x: t0.x,
          y: t0.y,
          radius: (hitNum >= 3 ? 58 : 40) * scale,
          progress: p,
          primary: hitNum >= 3 ? "#EF4444" : "#F59E0B",
          secondary: "#FEF08A",
          alpha: 0.94
        });
        if (hitNum >= 3) {
          drawGroundCrack(c, { x: t0.x, y: t0.y + 18 * scale, radius: 56 * scale, progress: easeOutCubic(p), primary: "#F59E0B", secondary: "#FEF08A", alpha: 1 - p * 0.6 });
        }
        break;
      }
      case "fire_meteor_flare": {
        drawFireCyclone(c, { x: t0.x, y: t0.y + 10 * scale, height: (compact ? 62 : 94) * Math.sin(p * Math.PI), width: compact ? 26 : 38, phase: p, alpha: 1 - p * 0.35 });
        drawImpactBurst(c, { x: t0.x, y: t0.y, radius: 44 * scale, progress: p, primary: "#F97316", secondary: "#FEF3C7", alpha: 0.92 });
        break;
      }
      case "self_cost_ring": {
        drawRing(c, t0.x, t0.y, (38 - easeOutCubic(p) * 24) * scale, primary, 3.5, 1 - p);
        break;
      }
      case "heal_motes": {
        drawRing(c, t0.x, t0.y, (18 + easeOutCubic(p) * 24) * scale, primary, 2.8, 1 - p);
        drawStar(c, t0.x, t0.y - p * 28 * scale, 10 * scale, secondary, 1 - p);
        break;
      }
      case "buff_ring": {
        drawRing(c, t0.x, t0.y - p * 14, (24 + p * 14) * scale, primary, 2.5, 1 - p);
        break;
      }
      case "debuff_sigil": {
        drawRing(c, t0.x, t0.y + p * 12, (32 - p * 10) * scale, primary, 2.5, 1 - p, [4, 4]);
        break;
      }
      case "reserve_banner": {
        const sp = easeOutCubic(p);
        drawRing(c, t0.x, t0.y, (16 + sp * 48) * scale, primary, 4, 1 - sp);
        drawRing(c, t0.x, t0.y, (10 + sp * 34) * scale, secondary, 2.5, 1 - sp);
        break;
      }
      case "defeat_dissolve": {
        drawRing(c, t0.x, t0.y, (16 + easeOutCubic(p) * 36) * scale, secondary, 3, (1 - p) * 0.85, [6, 6]);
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

  function finishMotionCallbacks() {
    for (const eff of activeEffects) {
      if (eff.motionActive && typeof eff.onMotionEnd === "function") {
        try {
          eff.onMotionEnd(eff.actorId);
        } catch {
          // ignore
        }
        eff.motionActive = false;
      }
    }
  }

  function step(dtSec) {
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);

    const effDtMs = dtSec * 1000;

    for (let i = activeEffects.length - 1; i >= 0; i -= 1) {
      const eff = activeEffects[i];
      // 使用与当前 speed 匹配的统一时长预算，中途切换倍速保持标准化进度不回退！
      const curDuration = eff.customDurationMs
        ? eff.customDurationMs
        : eff.isSkill && eff.preset.id
          ? getScaledDurationMs(eff.preset.id, speed)
          : eff.preset.id === "normal_attack"
            ? getScaledDurationMs("normal_attack", speed)
            : Math.max(160, Math.round((eff.preset.durationMs || 460) / (speed >= 4 ? 2.1 : speed >= 2 ? 1.45 : 1)));

      eff.progress = clamp01((eff.progress || 0) + effDtMs / Math.max(60, curDuration));
      const p = eff.progress;

      // 统一时间轴联动动态位移回调
      if (eff.geometry && eff.geometry.valid && typeof eff.onMotionFrame === "function" && !reducedMotion) {
        const m = sampleDashMotion(p, eff.geometry, eff.timeline);
        eff.motionActive = m.active;
        try {
          eff.onMotionFrame(eff.actorId, m, p);
        } catch {
          // ignore
        }
      }

      renderEffect(ctx, eff, p);

      if (p >= 1) {
        if (eff.motionActive && typeof eff.onMotionEnd === "function") {
          try {
            eff.onMotionEnd(eff.actorId);
          } catch {
            // ignore
          }
          eff.motionActive = false;
        }
        activeEffects.splice(i, 1);
      }
    }

    const ptDt = dtSec * (speed >= 4 ? 1.9 : speed >= 2 ? 1.35 : 1);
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
        pt.y = pt.oy + Math.sin(pt.angle) * pt.radius * 0.45;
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

  function enqueue(preset, opts = {}, isSkill = false) {
    if (destroyed || paused || !preset) return false;
    if (!ctx) init();
    if (!ctx) return false;
    resize();

    const {
      from = null,
      targets = [],
      extra = {},
      geometry = null,
      actorId = null,
      onMotionFrame = null,
      onMotionEnd = null,
      durationMs = null
    } = opts;

    const safeTargets = Array.isArray(targets) ? targets.filter(Boolean) : [];
    const timeline = getSkillTimeline(preset.id) || preset.timeline || null;

    // 连续施法时仅最新的五星技能显示题字与暗角。
    if (isSkill && hasFinisher(preset.id)) {
      for (const older of activeEffects) older.secondary = true;
    }
    activeEffects.push({
      gen: generation,
      preset,
      isSkill,
      timeline,
      from,
      targets: safeTargets,
      extra,
      geometry,
      actorId,
      onMotionFrame,
      onMotionEnd,
      motionActive: false,
      progress: 0,
      customDurationMs: durationMs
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
    return enqueue(preset, coords, true);
  }

  function playCommon(name, coords = {}) {
    const preset = COMMON_VFX_PRESETS[name];
    if (!preset) return false;
    return enqueue(preset, coords, false);
  }

  /**
   * 关键帧精确采样绘制（供 vfx-showcase.html 进度条拖动/定格抓拍与自动化分阶段单测使用，
   * 严格复用生产 renderEffect 与 sampleDashMotion，严禁单独绘制第二套效果）
   */
  function renderSkillAtPhase(skillId, phase, coords = {}) {
    const preset = getSkillVfxPreset(skillId);
    if (!preset) return false;
    if (!ctx) init();
    if (!ctx) return false;
    resize();
    clear();

    const p = clamp01(phase);
    const timeline = getSkillTimeline(skillId);
    const eff = {
      preset,
      isSkill: true,
      timeline,
      from: coords.from || null,
      targets: Array.isArray(coords.targets) ? coords.targets.filter(Boolean) : [],
      extra: coords.extra || {},
      geometry: coords.geometry || null,
      actorId: coords.actorId || null
    };

    if (eff.geometry && eff.geometry.valid && typeof coords.onMotionFrame === "function" && !reducedMotion) {
      const m = sampleDashMotion(p, eff.geometry, timeline);
      coords.onMotionFrame(eff.actorId, m, p);
    }
    ctx.clearRect(0, 0, width, height);
    renderEffect(ctx, eff, p);
    return true;
  }

  function pause() {
    paused = true;
    finishMotionCallbacks();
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
    if (reducedMotion) {
      finishMotionCallbacks();
      if (particles.length > 16) {
        particles.length = 16;
      }
    }
  }

  function clear() {
    generation += 1;
    finishMotionCallbacks();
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

  function getEffectProgress(skillId = null) {
    for (let i = activeEffects.length - 1; i >= 0; i -= 1) {
      const eff = activeEffects[i];
      if (!skillId || eff.preset?.id === skillId) {
        return clamp01(eff.progress || 0);
      }
    }
    return null;
  }

  return {
    init,
    resize,
    playSkill,
    playCommon,
    renderSkillAtPhase,
    getEffectProgress,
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
      peakParticles,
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

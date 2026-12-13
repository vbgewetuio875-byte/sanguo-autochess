// 纯数学动态位移、安全驻停点、边界约束、方向性击退与舞台微震计算（零 DOM 依赖，可独立单测）

function clamp(v, min, max) {
  if (!Number.isFinite(v)) return min;
  if (min > max) return (min + max) / 2;
  return Math.max(min, Math.min(max, v));
}

function clamp01(v) {
  return clamp(v, 0, 1);
}

export function easeInQuad(t) {
  const x = clamp01(t);
  return x * x;
}

export function easeOutCubic(t) {
  const k = 1 - clamp01(t);
  return 1 - k * k * k;
}

export function easeInCubic(t) {
  const x = clamp01(t);
  return x * x * x;
}

export function easeInOutCubic(t) {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function isFinitePoint(pt) {
  return Boolean(pt && Number.isFinite(pt.x) && Number.isFinite(pt.y));
}

function normalizeBox(box, fallbackW = 120, fallbackH = 112) {
  const w = Number.isFinite(box?.width) && box.width > 0 ? box.width : fallbackW;
  const h = Number.isFinite(box?.height) && box.height > 0 ? box.height : fallbackH;
  return { width: w, height: h, halfW: w / 2, halfH: h / 2 };
}

function normalizeStage(stageBox) {
  const left = Number.isFinite(stageBox?.left) ? stageBox.left : 0;
  const top = Number.isFinite(stageBox?.top) ? stageBox.top : 0;
  const width = Number.isFinite(stageBox?.width) && stageBox.width > 0 ? stageBox.width : 800;
  const height = Number.isFinite(stageBox?.height) && stageBox.height > 0 ? stageBox.height : 400;
  return { left, top, width, height };
}

/**
 * 将 DOM Rect 转换为战场局部 CSS 像素坐标
 */
export function rectToStageCenter(rect, stageRect) {
  if (!rect || !stageRect) return null;
  if (!Number.isFinite(rect.width) || !Number.isFinite(rect.height) || (rect.width === 0 && rect.height === 0)) {
    return null;
  }
  return {
    x: rect.left + rect.width / 2 - stageRect.left,
    y: rect.top + rect.height / 2 - stageRect.top,
    width: rect.width,
    height: rect.height
  };
}

/**
 * 计算动态冲锋几何参数：
 * - full-dash：冲锋至目标前方安全驻停点（武圣、咆哮、强袭）
 * - short-counter：短距高速反击突进，占安全行程 45%（刚烈）
 * - light-lunge：普攻轻突进，占安全行程 15% 且不超过自身画框宽度 30%
 * - in-place / reducedMotion / 缺失目标 / 零距离：原地降级（位移 0，无 NaN）
 */
export function computeDashGeometry({
  start,
  target,
  actorBox = null,
  targetBox = null,
  stageBox = null,
  mode = "full-dash",
  reducedMotion = false,
  padding = 8
} = {}) {
  const aBox = normalizeBox(actorBox, start?.width || 110, start?.height || 104);
  const tBox = normalizeBox(targetBox, target?.width || 110, target?.height || 104);
  const stage = normalizeStage(stageBox);

  const safeStart = isFinitePoint(start)
    ? { x: start.x, y: start.y }
    : { x: stage.width * 0.25, y: stage.height * 0.5 };

  const fallback = {
    valid: false,
    mode: reducedMotion ? "in-place" : mode,
    start: safeStart,
    target: isFinitePoint(target) ? { x: target.x, y: target.y } : { ...safeStart },
    end: { ...safeStart },
    dx: 0,
    dy: 0,
    distance: 0,
    travelDistance: 0,
    dirX: 1,
    dirY: 0,
    facing: 1,
    strikePoint: isFinitePoint(target) ? { x: target.x, y: target.y } : { ...safeStart },
    clamped: false,
    actorBox: aBox,
    targetBox: tBox
  };

  if (reducedMotion || mode === "in-place" || !isFinitePoint(start) || !isFinitePoint(target)) {
    return fallback;
  }

  const rawDx = target.x - safeStart.x;
  const rawDy = target.y - safeStart.y;
  const distance = Math.hypot(rawDx, rawDy);
  if (!Number.isFinite(distance) || distance < 1e-3) {
    return fallback;
  }

  const ux = rawDx / distance;
  const uy = rawDy / distance;
  const facing = ux >= 0 ? 1 : -1;

  // [P2-02 / R2-C] 精确计算命中峰值姿态（1.09× 缩放、7° 旋转的显式旋转包围盒 AABB + 8px 前探）
  const peakScale = mode === "full-dash" ? 1.09 : mode === "short-counter" ? 1.06 : 1.03;
  const peakRad = mode === "full-dash" ? (7 * Math.PI) / 180 : mode === "short-counter" ? (5 * Math.PI) / 180 : (2 * Math.PI) / 180;
  const poseLean = mode === "full-dash" ? 8 : mode === "short-counter" ? 5 : 2;
  const cosA = Math.cos(peakRad);
  const sinA = Math.sin(peakRad);
  const rotHalfW = peakScale * (aBox.halfW * cosA + aBox.halfH * sinA);
  const rotHalfH = peakScale * (aBox.halfW * sinA + aBox.halfH * cosA);
  const leanX = Math.abs(ux) * poseLean;
  const leanY = Math.abs(uy) * poseLean * 0.35;

  // 基于旋转后实际包围盒半尺寸 + 前探余量 + 最小画框宽度 12% 间距计算防穿透安全分离距离
  const gap = Math.min(aBox.width, tBox.width) * 0.12;
  const stopX = Math.abs(ux) > 1e-4 ? (rotHalfW + tBox.halfW + gap + leanX) / Math.abs(ux) : Infinity;
  const stopY = Math.abs(uy) > 1e-4 ? (rotHalfH + tBox.halfH + gap + leanY) / Math.abs(uy) : Infinity;
  const stopDistance = Math.min(stopX, stopY);
  const maxSafeTravel = Math.max(0, distance - stopDistance);

  let desiredTravel = maxSafeTravel;
  if (mode === "short-counter") {
    desiredTravel = maxSafeTravel * 0.45;
  } else if (mode === "light-lunge") {
    desiredTravel = Math.min(maxSafeTravel * 0.16, aBox.width * 0.30);
  }

  const rawEndX = safeStart.x + ux * desiredTravel;
  const rawEndY = safeStart.y + uy * desiredTravel;

  // 严格按旋转放大+前探后的实际包围盒限制在战场安全边界内
  const boundHalfW = rotHalfW + leanX;
  const boundHalfH = rotHalfH + leanY;
  const minX = boundHalfW + padding;
  const maxX = Math.max(minX, stage.width - boundHalfW - padding);
  const minY = boundHalfH + padding;
  const maxY = Math.max(minY, stage.height - boundHalfH - padding);

  const clampedEndX = clamp(rawEndX, minX, maxX);
  const clampedEndY = clamp(rawEndY, minY, maxY);
  const clamped = Math.abs(clampedEndX - rawEndX) > 0.5 || Math.abs(clampedEndY - rawEndY) > 0.5;

  const finalDx = clampedEndX - safeStart.x;
  const finalDy = clampedEndY - safeStart.y;
  const travelDistance = Math.hypot(finalDx, finalDy);

  // 刀锋/武器命中对齐点：始终精确对准目标中心偏施法侧 12%，视觉上严丝合缝
  const strikePoint = {
    x: target.x - ux * (tBox.halfW * 0.18),
    y: target.y - uy * (tBox.halfH * 0.12)
  };

  return {
    valid: travelDistance > 0.5,
    mode,
    start: safeStart,
    target: { x: target.x, y: target.y },
    end: { x: clampedEndX, y: clampedEndY },
    dx: finalDx,
    dy: finalDy,
    distance,
    travelDistance,
    dirX: ux,
    dirY: uy,
    facing,
    strikePoint,
    clamped,
    actorBox: aBox,
    targetBox: tBox
  };
}

/**
 * 依据统一标准化进度 p ∈ [0, 1] 采样武将动态位移偏移（像素）与微姿态：
 * - 蓄力后收 → 加速冲锋 → 驻停召兵 → 下劈微探 → 命中停顿冻结 → 平滑回位归零
 */
export function sampleDashMotion(progress, geometry, timeline) {
  const p = clamp01(progress);
  if (!geometry || !geometry.valid || geometry.mode === "in-place") {
    return { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, active: false };
  }

  const phases = timeline?.phases || {};
  const windupEnd = phases.windupEnd ?? 0.09;
  const dashEnd = phases.dashEnd ?? 0.24;
  const impact = phases.impact ?? 0.58;
  const hitStopEnd = phases.hitStopEnd ?? (impact + 0.05);
  const returnStart = phases.returnStart ?? 0.75;
  const returnEnd = phases.returnEnd ?? 0.94;
  const facing = geometry.facing || 1;

  // 1) 蓄力微后收（ease-in）
  if (p < windupEnd && windupEnd > 0) {
    const t = easeInQuad(p / windupEnd);
    const pull = Math.min(10, geometry.actorBox.width * 0.09);
    return {
      x: -geometry.dirX * pull * t,
      y: -geometry.dirY * pull * 0.35 * t,
      scaleX: 1 + 0.03 * t,
      scaleY: 1 - 0.04 * t,
      rotation: -facing * 4 * t,
      active: true
    };
  }

  // 2) 冲锋抵近（ease-out cubic）
  if (p < dashEnd && dashEnd > windupEnd) {
    const t = easeOutCubic((p - windupEnd) / (dashEnd - windupEnd));
    const pull = Math.min(10, geometry.actorBox.width * 0.09);
    const startX = -geometry.dirX * pull;
    const startY = -geometry.dirY * pull * 0.35;
    return {
      x: startX + (geometry.dx - startX) * t,
      y: startY + (geometry.dy - startY) * t,
      scaleX: 1.06 - 0.04 * t,
      scaleY: 0.96 + 0.04 * t,
      rotation: facing * (5 * (1 - t) + 2 * t),
      active: true
    };
  }

  // 3) 驻停出招 / 重劈 / 命中停顿（保持在安全驻停点，命中瞬间微前倾并短暂冻结）
  if (p < returnStart) {
    let lean = 0;
    let rot = 0;
    let sc = 1.04;
    if (p < impact) {
      const k = clamp01((p - dashEnd) / Math.max(0.01, impact - dashEnd));
      // 举兵蓄力微后仰 → 下劈前探
      if (k < 0.6) {
        const up = k / 0.6;
        lean = -4 * up;
        rot = -facing * 5 * up;
        sc = 1.04 + 0.04 * up;
      } else {
        const down = easeInCubic((k - 0.6) / 0.4);
        lean = -4 + 12 * down;
        rot = -facing * 5 + facing * 12 * down;
        sc = 1.08;
      }
    } else if (p <= hitStopEnd) {
      // 命中停顿（Hit Stop）：锁定关键重劈姿态，不阻塞主线程
      lean = 8;
      rot = facing * 7;
      sc = 1.09;
    } else {
      const rec = clamp01((p - hitStopEnd) / Math.max(0.01, returnStart - hitStopEnd));
      lean = 8 * (1 - rec);
      rot = facing * 7 * (1 - rec);
      sc = 1.09 - 0.05 * rec;
    }

    return {
      x: geometry.dx + geometry.dirX * lean,
      y: geometry.dy + geometry.dirY * lean * 0.35,
      scaleX: sc,
      scaleY: sc,
      rotation: rot,
      active: true
    };
  }

  // 4) 平滑回位归席（ease-in-out cubic）
  if (p < returnEnd && returnEnd > returnStart) {
    const t = easeInOutCubic((p - returnStart) / (returnEnd - returnStart));
    return {
      x: geometry.dx * (1 - t),
      y: geometry.dy * (1 - t),
      scaleX: 1.04 - 0.04 * t,
      scaleY: 1.04 - 0.04 * t,
      rotation: -facing * 3 * Math.sin(t * Math.PI),
      active: true
    };
  }

  // 5) 精确归零
  return { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, active: false };
}

export const IMPACT_INTENSITY_CONFIG = Object.freeze({
  none: Object.freeze({ flashMs: 0, knockbackRatio: 0, hitStopMs: 0, shakeRatio: 0, shakeMs: 0 }),
  light: Object.freeze({ flashMs: 36, knockbackRatio: 0.03, hitStopMs: 12, shakeRatio: 0, shakeMs: 0 }),
  medium: Object.freeze({ flashMs: 48, knockbackRatio: 0.05, hitStopMs: 26, shakeRatio: 0.0028, shakeMs: 65 }),
  heavy: Object.freeze({ flashMs: 62, knockbackRatio: 0.07, hitStopMs: 38, shakeRatio: 0.0046, shakeMs: 88 }),
  ultimate: Object.freeze({ flashMs: 74, knockbackRatio: 0.09, hitStopMs: 50, shakeRatio: 0.0062, shakeMs: 105 })
});

/**
 * 计算方向性受击击退向量（根据来源→目标方向归一化，禁止固定向右抖动）
 */
export function computeKnockbackVector({
  source,
  target,
  targetBox = null,
  stageBox = null,
  intensity = "light",
  reducedMotion = false,
  padding = 6
} = {}) {
  const cfg = IMPACT_INTENSITY_CONFIG[intensity] || IMPACT_INTENSITY_CONFIG.light;
  if (reducedMotion || cfg.knockbackRatio <= 0 || !isFinitePoint(target)) {
    return { dx: 0, dy: 0, distance: 0, intensity };
  }

  const tBox = normalizeBox(targetBox, target.width || 100, target.height || 96);
  const stage = normalizeStage(stageBox);

  let ux = 1;
  let uy = 0;
  if (isFinitePoint(source)) {
    const rawDx = target.x - source.x;
    const rawDy = target.y - source.y;
    const dist = Math.hypot(rawDx, rawDy);
    if (dist > 1e-3) {
      ux = rawDx / dist;
      uy = rawDy / dist;
    }
  }

  const rawDist = tBox.width * cfg.knockbackRatio;
  const rawX = target.x + ux * rawDist;
  const rawY = target.y + uy * rawDist;

  const minX = tBox.halfW + padding;
  const maxX = Math.max(minX, stage.width - tBox.halfW - padding);
  const minY = tBox.halfH + padding;
  const maxY = Math.max(minY, stage.height - tBox.halfH - padding);

  const dx = clamp(rawX, minX, maxX) - target.x;
  const dy = clamp(rawY, minY, maxY) - target.y;
  return { dx, dy, distance: Math.hypot(dx, dy), intensity };
}

/**
 * 采样受击击退与回弹偏移（快速推出 → 弹性回弹 → 精确归零）
 */
export function sampleKnockbackMotion(progress, vec) {
  const p = clamp01(progress);
  if (!vec || vec.distance <= 0.1 || p >= 1) {
    return { x: 0, y: 0, active: false };
  }
  let amp = 0;
  if (p < 0.26) {
    amp = easeOutCubic(p / 0.26);
  } else if (p < 0.74) {
    const k = (p - 0.26) / 0.48;
    // 轻微过冲回弹
    amp = 1 - easeInOutCubic(k) * 1.18;
  } else {
    const k = (p - 0.74) / 0.26;
    amp = -0.18 * (1 - easeOutCubic(k));
  }
  return { x: vec.dx * amp, y: vec.dy * amp, active: true };
}

/**
 * 采样战场微震（可复现阻尼正弦，最大振幅 ≤ 短边 0.65%，移动端减半，减动效归零）
 */
export function sampleStageShake(progress, intensity, { stageBox = null, isCompact = false, reducedMotion = false } = {}) {
  const p = clamp01(progress);
  const cfg = IMPACT_INTENSITY_CONFIG[intensity] || IMPACT_INTENSITY_CONFIG.none;
  if (reducedMotion || cfg.shakeRatio <= 0 || p >= 1) {
    return { x: 0, y: 0, active: false };
  }
  const stage = normalizeStage(stageBox);
  const shortSide = Math.min(stage.width, stage.height);
  const scale = isCompact ? 0.52 : 1;
  const maxAmp = Math.min(isCompact ? 3 : 6, shortSide * cfg.shakeRatio * scale);
  const decay = (1 - p) * (1 - p);
  return {
    x: Math.sin(p * Math.PI * 6) * maxAmp * decay,
    y: Math.cos(p * Math.PI * 5) * maxAmp * 0.65 * decay,
    active: true
  };
}

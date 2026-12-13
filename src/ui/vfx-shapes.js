// 十二武将具象神兵、神兽、阵法、旗帜与打击反馈程序化 Canvas 2D 绘制组件库（MVP-1.6）
// 兼容真实浏览器完整 2D API 与轻量级测试 mock 上下文

function clamp01(v) {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
}

function safeCurveTo(c, cp1x, cp1y, cp2x, cp2y, x, y) {
  if (typeof c.bezierCurveTo === "function") {
    c.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, x, y);
  } else if (typeof c.quadraticCurveTo === "function") {
    c.quadraticCurveTo((cp1x + cp2x) * 0.5, (cp1y + cp2y) * 0.5, x, y);
  } else {
    c.lineTo(x, y);
  }
}

function safeScale(c, sx, sy) {
  if (typeof c.scale === "function") {
    c.scale(sx, sy);
  }
}

function safeRadialFill(c, x, y, r0, r1, stops) {
  if (typeof c.createRadialGradient === "function") {
    const g = c.createRadialGradient(x, y, Math.max(0.1, r0), x, y, Math.max(1, r1));
    for (const [offset, color] of stops) g.addColorStop(offset, color);
    return g;
  }
  return stops[0]?.[1] || "#ffffff";
}

function safeLinearFill(c, x0, y0, x1, y1, stops) {
  if (typeof c.createLinearGradient === "function") {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    for (const [offset, color] of stops) g.addColorStop(offset, color);
    return g;
  }
  return stops[0]?.[1] || "#ffffff";
}

/**
 * 01. 关羽·武圣 —— 雕花青龙偃月刀完整实体绘制（长柄、金环、龙首吞口、宽阔弯月刀身、银白刃缘、云鳞雕纹与红缨）
 * pose: { x, y, angle, scale, dir, alpha, glow, smearStrength, bonusActive }
 */
export function drawAzureDragonBlade(c, pose, style = {}) {
  const {
    x = 0,
    y = 0,
    angle = 0,
    scale = 1,
    dir = 1,
    alpha = 1,
    glow = 0.6,
    smearStrength = 0,
    bonusActive = false
  } = pose || {};
  if (alpha <= 0.01) return;

  const primary = style.primary || "#22C55E";
  const secondary = style.secondary || "#FACC15";
  const accent = style.accent || "#FEF08A";

  c.save();
  c.translate(x, y);
  safeScale(c, dir * scale, scale);

  // 下劈阶段绘制 2~3 层刀光残影扇面（随挥动方向拖曳）
  if (smearStrength > 0.04) {
    const layers = bonusActive ? 3 : 2;
    for (let i = 0; i < layers; i += 1) {
      const lag = (i + 1) * 0.24;
      const a0 = angle - lag * 1.45;
      const a1 = angle + 0.08;
      c.save();
      c.globalAlpha = clamp01(alpha * smearStrength * (0.48 - i * 0.13));
      const grad = safeLinearFill(c, 0, -110, 0, 100, [
        [0, i === 0 ? accent : secondary],
        [0.45, primary],
        [1, "rgba(16, 185, 129, 0)"]
      ]);
      c.fillStyle = grad;
      c.beginPath();
      c.arc(0, 0, 126 - i * 10, a0, a1);
      c.arc(0, 0, 62 + i * 8, a1, a0, true);
      c.closePath();
      c.fill();
      c.restore();
    }
  }

  c.rotate(angle);
  c.globalAlpha = clamp01(alpha);

  // 1) 深青色雕纹长柄（从握把底部到龙首吞口）
  const shaftGrad = safeLinearFill(c, -5, 0, 5, 0, [
    [0, "#064E3B"],
    [0.45, "#15803D"],
    [0.8, "#34D399"],
    [1, "#052E16"]
  ]);
  c.fillStyle = shaftGrad;
  c.beginPath();
  c.moveTo(-4, 72);
  c.lineTo(4, 72);
  c.lineTo(5, -24);
  c.lineTo(-5, -24);
  c.closePath();
  c.fill();

  // 2) 长柄底端鎏金鐏与中段装饰金环
  c.fillStyle = secondary;
  c.beginPath();
  c.moveTo(-6, 72);
  c.lineTo(6, 72);
  c.lineTo(0, 86);
  c.closePath();
  c.fill();
  for (const ry of [44, 14, -18]) {
    c.fillStyle = secondary;
    c.fillRect(-6.5, ry - 2.5, 13, 5);
    c.fillStyle = accent;
    c.fillRect(-5, ry - 1, 10, 1.8);
  }

  // 3) 飘动朱红缨穗（随刀势微扬）
  c.save();
  c.fillStyle = "#DC2626";
  c.beginPath();
  c.moveTo(-5, -20);
  safeCurveTo(c, -20, -14, -26, 2, -18, 16);
  safeCurveTo(c, -12, 6, -9, -6, -4, -15);
  c.closePath();
  c.fill();
  c.strokeStyle = "#FCA5A5";
  c.lineWidth = 1.2;
  c.stroke();
  c.restore();

  // 4) 龙首吞口装饰（连接长柄与宽阔刀身）
  c.fillStyle = safeLinearFill(c, -12, -40, 14, -18, [
    [0, "#CA8A04"],
    [0.5, "#FACC15"],
    [1, "#FEF08A"]
  ]);
  c.beginPath();
  c.moveTo(-10, -22);
  safeCurveTo(c, -15, -34, -6, -42, 4, -40);
  safeCurveTo(c, 15, -38, 16, -27, 8, -21);
  c.closePath();
  c.fill();
  c.strokeStyle = "#713F12";
  c.lineWidth = 1.4;
  c.stroke();
  // 龙首发光金眼与短角
  c.fillStyle = bonusActive ? "#FFFFFF" : "#38BDF8";
  c.beginPath();
  c.arc(6, -32, 2.3, 0, Math.PI * 2);
  c.fill();

  // 5) 宽大弯月形青龙刀身（封闭贝塞尔轮廓 + 青金金属渐变）
  const bladeGrad = safeLinearFill(c, -14, -128, 32, -34, [
    [0, bonusActive ? "#FEF9C3" : "#DCFCE7"],
    [0.32, "#34D399"],
    [0.68, primary],
    [1, "#065F46"]
  ]);
  c.fillStyle = bladeGrad;
  c.beginPath();
  c.moveTo(-6, -34);
  // 刀背倒钩与修长弧背
  safeCurveTo(c, -14, -64, -12, -94, -4, -124);
  safeCurveTo(c, 4, -134, 15, -130, 22, -118);
  // 宽阔外凸弯月主刃缘
  safeCurveTo(c, 36, -90, 34, -56, 12, -34);
  c.closePath();
  c.fill();

  // 6) 银白色高光锋刃边缘
  c.strokeStyle = "#FFFFFF";
  c.lineWidth = bonusActive ? 3.2 : 2.3;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(12, -36);
  safeCurveTo(c, 35, -58, 34, -90, 20, -119);
  safeCurveTo(c, 13, -129, 4, -128, -2, -122);
  c.stroke();

  // 7) 刀背暗金勾边与雕花云鳞纹（破武时二次点亮鎏金）
  c.strokeStyle = bonusActive ? "#FEF08A" : secondary;
  c.lineWidth = bonusActive ? 2.2 : 1.5;
  c.beginPath();
  c.moveTo(-5, -38);
  safeCurveTo(c, -12, -66, -10, -94, -3, -120);
  c.stroke();

  // 刀面内部青龙云鳞雕花
  c.save();
  c.globalAlpha = clamp01(alpha * (0.65 + glow * 0.35));
  c.strokeStyle = bonusActive ? "#FEF9C3" : "#FDE047";
  c.lineWidth = 1.6;
  for (let i = 0; i < 4; i += 1) {
    const fy = -50 - i * 17;
    c.beginPath();
    c.arc(6 + i * 1.4, fy, 7.5 - i * 0.6, -Math.PI * 0.65, Math.PI * 0.45);
    c.stroke();
  }
  c.restore();

  // 刀背月牙血槽小钩
  c.fillStyle = secondary;
  c.beginPath();
  c.moveTo(-10, -82);
  c.lineTo(-18, -76);
  c.lineTo(-9, -71);
  c.closePath();
  c.fill();

  c.restore();
}

/**
 * 中国龙龙头绘制（双角、吻部张口、发光龙眼、飘动双须与鬃毛）
 */
export function drawDragonHead(c, pose, style = {}) {
  const { x = 0, y = 0, angle = 0, scale = 1, alpha = 1, whiskerWave = 0 } = pose || {};
  if (alpha <= 0.01) return;

  const primary = style.primary || "#38BDF8";
  const secondary = style.secondary || "#F8FAFC";
  const eyeColor = style.eyeColor || "#FDE047";
  const hornColor = style.hornColor || "#FEF08A";

  c.save();
  c.translate(x, y);
  c.rotate(angle);
  safeScale(c, scale, scale);
  c.globalAlpha = clamp01(alpha);

  // 向后伸展分叉双龙角
  c.strokeStyle = hornColor;
  c.lineWidth = 2.6;
  c.lineCap = "round";
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(-4, s * 5);
    safeCurveTo(c, -13, s * 12, -21, s * 15, -27, s * 12);
    c.stroke();
    c.beginPath();
    c.moveTo(-14, s * 11);
    c.lineTo(-19, s * 19);
    c.stroke();
  }

  // 颈后飞扬鬃毛
  c.fillStyle = primary;
  c.beginPath();
  c.moveTo(-4, -9);
  c.lineTo(-18, -14);
  c.lineTo(-12, -4);
  c.lineTo(-20, 0);
  c.lineTo(-12, 4);
  c.lineTo(-18, 14);
  c.lineTo(-4, 9);
  c.closePath();
  c.fill();

  // 龙首主体轮廓（上吻突出、下颌威严微张）
  const headGrad = safeLinearFill(c, -8, -10, 20, 10, [
    [0, primary],
    [0.55, secondary],
    [1, primary]
  ]);
  c.fillStyle = headGrad;
  c.beginPath();
  c.moveTo(-8, -7);
  safeCurveTo(c, 2, -11, 12, -8, 21, -3);
  c.lineTo(18, 1);
  c.lineTo(9, 2);
  c.lineTo(16, 6);
  safeCurveTo(c, 7, 10, -3, 9, -8, 6);
  c.closePath();
  c.fill();
  c.strokeStyle = secondary;
  c.lineWidth = 1.3;
  c.stroke();

  // 獠牙高光
  c.fillStyle = "#FFFFFF";
  c.beginPath();
  c.moveTo(14, 0);
  c.lineTo(15.5, 4);
  c.lineTo(12.5, 1.5);
  c.closePath();
  c.fill();

  // 发光龙眼
  c.fillStyle = eyeColor;
  c.beginPath();
  c.ellipse(5, -3.5, 3.2, 2.0, -0.2, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#FFFFFF";
  c.beginPath();
  c.arc(5.8, -3.6, 1.1, 0, Math.PI * 2);
  c.fill();

  // 飘动双龙须（动态正弦波动）
  c.strokeStyle = secondary;
  c.lineWidth = 1.4;
  for (const s of [-1, 1]) {
    const wave = Math.sin(whiskerWave + s * 1.4) * 5;
    c.beginPath();
    c.moveTo(15, s * 2.5);
    safeCurveTo(c, 8, s * 11 + wave, -5, s * 16 - wave, -19, s * 13 + wave);
    c.stroke();
  }

  c.restore();
}

/**
 * 龙鳞暗纹与背脊棘刺绘制
 */
export function drawDragonScales(c, spine, style = {}) {
  if (!Array.isArray(spine) || spine.length < 4) return;
  const scaleColor = style.scaleColor || "#FFFFFF";
  const spineColor = style.spineColor || style.secondary || "#FDE047";

  c.save();
  c.strokeStyle = scaleColor;
  c.lineWidth = 1.1;
  const step = spine.length > 20 ? 2 : 3;
  for (let i = 2; i < spine.length - 2; i += step) {
    const pt = spine[i];
    const prev = spine[i - 1];
    const ang = Math.atan2(pt.y - prev.y, pt.x - prev.x);
    const w = Math.max(2, pt.width || 6);
    c.globalAlpha = clamp01((pt.alpha ?? 1) * 0.55);
    c.beginPath();
    c.arc(pt.x, pt.y, w * 0.65, ang - 1.1, ang + 1.1);
    c.stroke();

    // 背脊小棘刺
    const nx = -Math.sin(ang);
    const ny = Math.cos(ang);
    c.fillStyle = spineColor;
    c.globalAlpha = clamp01((pt.alpha ?? 1) * 0.72);
    c.beginPath();
    c.moveTo(pt.x + nx * w * 0.85, pt.y + ny * w * 0.85);
    c.lineTo(pt.x + nx * (w * 1.45), pt.y + ny * (w * 1.45));
    c.lineTo(pt.x - Math.cos(ang) * 4 + nx * w * 0.75, pt.y - Math.sin(ang) * 4 + ny * w * 0.75);
    c.closePath();
    c.fill();
  }
  c.restore();
}

/**
 * 02/05. 完整中国龙绘制（连续渐变粗细龙躯、双层腹纹、龙鳞、龙爪剪影、龙头与细尾）
 * spine: Array<{ x, y, width, depth, alpha }> 从尾(0)到头(last)
 * pass: "all" | "back" | "front"（支持围绕武将立绘前后穿行遮挡）
 */
export function drawChineseDragon(c, spine, style = {}, opts = {}) {
  if (!Array.isArray(spine) || spine.length < 3) return;
  const {
    pass = "all",
    occludeRect = null,
    whiskerWave = 0,
    headScale = 1,
    drawClaws = true
  } = opts;

  const primary = style.primary || "#38BDF8";
  const secondary = style.secondary || "#F8FAFC";
  const belly = style.belly || "#E0F2FE";

  // 根据前后层拆分成连续片段（保证每段至少 2 个点）
  const segments = [];
  let cur = [];
  for (let i = 0; i < spine.length; i += 1) {
    const pt = spine[i];
    const inPass =
      pass === "all" ||
      (pass === "back" && (pt.depth ?? 0) < 0) ||
      (pass === "front" && (pt.depth ?? 0) >= 0);
    if (inPass) {
      if (cur.length === 0 && i > 0) cur.push(spine[i - 1]);
      cur.push(pt);
    } else if (cur.length > 0) {
      cur.push(pt);
      segments.push(cur);
      cur = [];
    }
  }
  if (cur.length >= 2) segments.push(cur);
  if (segments.length === 0) return;

  c.save();

  // 后层龙身在立绘占用区域进行反向裁剪（evenodd 镂空），形成真实绕身前后遮挡！
  if (pass === "back" && occludeRect && typeof c.clip === "function" && typeof c.rect === "function") {
    c.beginPath();
    c.rect(0, 0, c.canvas?.width || 2400, c.canvas?.height || 1600);
    c.rect(occludeRect.x, occludeRect.y, occludeRect.width, occludeRect.height);
    try {
      c.clip("evenodd");
    } catch {
      // 忽略不支持 fillRule 的模拟上下文
    }
  }

  for (const seg of segments) {
    if (seg.length < 2) continue;
    const leftPts = [];
    const rightPts = [];
    for (let i = 0; i < seg.length; i += 1) {
      const p0 = seg[Math.max(0, i - 1)];
      const p1 = seg[Math.min(seg.length - 1, i + 1)];
      const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);
      const depthScale = pass === "back" ? 0.86 : 1.04;
      const hw = Math.max(1.2, (seg[i].width || 7) * depthScale);
      leftPts.push({ x: seg[i].x + nx * hw, y: seg[i].y + ny * hw });
      rightPts.push({ x: seg[i].x - nx * hw, y: seg[i].y - ny * hw });
    }

    const first = seg[0];
    const last = seg[seg.length - 1];
    const segAlpha = clamp01((last.alpha ?? 1) * (pass === "back" ? 0.64 : 0.96));

    // 外层光晕与主龙躯封闭填充
    c.save();
    c.globalAlpha = segAlpha;
    const grad = safeLinearFill(c, first.x, first.y, last.x, last.y, [
      [0, "rgba(255,255,255,0.18)"],
      [0.35, primary],
      [0.78, secondary],
      [1, primary]
    ]);
    c.fillStyle = grad;
    c.beginPath();
    c.moveTo(leftPts[0].x, leftPts[0].y);
    for (let i = 1; i < leftPts.length; i += 1) c.lineTo(leftPts[i].x, leftPts[i].y);
    for (let i = rightPts.length - 1; i >= 0; i -= 1) c.lineTo(rightPts[i].x, rightPts[i].y);
    c.closePath();
    c.fill();

    // 内层龙腹高光带
    c.strokeStyle = belly;
    c.lineWidth = Math.max(1.5, (last.width || 6) * 0.42);
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(seg[0].x, seg[0].y);
    for (let i = 1; i < seg.length; i += 1) c.lineTo(seg[i].x, seg[i].y);
    c.stroke();
    c.restore();

    // 鳞片与脊刺
    drawDragonScales(c, seg, {
      scaleColor: secondary,
      spineColor: style.hornColor || secondary
    });

    // 龙爪剪影（中段偏前位置）
    if (drawClaws && seg.length >= 6) {
      const idx = Math.floor(seg.length * 0.62);
      const cp = seg[idx];
      const prev = seg[idx - 1];
      const ang = Math.atan2(cp.y - prev.y, cp.x - prev.x) + Math.PI * 0.45;
      c.save();
      c.globalAlpha = segAlpha * 0.85;
      c.strokeStyle = secondary;
      c.lineWidth = 2;
      c.lineCap = "round";
      for (let t = -1; t <= 1; t += 1) {
        const ca = ang + t * 0.32;
        c.beginPath();
        c.moveTo(cp.x, cp.y);
        c.lineTo(cp.x + Math.cos(ca) * 12, cp.y + Math.sin(ca) * 12);
        c.stroke();
      }
      c.restore();
    }
  }

  // 在对应层绘制龙头（确保龙头清晰可辨）
  const tip = spine[spine.length - 1];
  const prevTip = spine[spine.length - 2];
  const headInPass =
    pass === "all" ||
    (pass === "back" && (tip.depth ?? 0) < 0) ||
    (pass === "front" && (tip.depth ?? 0) >= 0);

  if (headInPass) {
    const headAngle = Math.atan2(tip.y - prevTip.y, tip.x - prevTip.x);
    drawDragonHead(
      c,
      {
        x: tip.x,
        y: tip.y,
        angle: headAngle,
        scale: headScale * (pass === "back" ? 0.86 : 1.05),
        alpha: (tip.alpha ?? 1) * (pass === "back" ? 0.72 : 1),
        whiskerWave
      },
      style
    );
  }

  c.restore();
}

/**
 * 02. 张飞·咆哮 —— 黑金虎首战魂 + 丈八蛇矛
 */
export function drawTigerSpirit(c, { x, y, scale = 1, alpha = 1, roar = 0.5, dir = 1 }) {
  if (alpha <= 0.01) return;
  c.save();
  c.translate(x, y);
  safeScale(c, dir * scale, scale);
  c.globalAlpha = clamp01(alpha);

  // 虎首外轮廓（阔耳、威严鬃颊、大张咆哮巨口）
  const grad = safeRadialFill(c, 0, -4, 4, 42, [
    [0, "#FEF08A"],
    [0.45, "#F59E0B"],
    [0.82, "#B91C1C"],
    [1, "rgba(17, 24, 39, 0.25)"]
  ]);
  c.fillStyle = grad;
  c.beginPath();
  c.moveTo(-26, -12);
  c.lineTo(-22, -32);
  c.lineTo(-9, -22);
  c.lineTo(0, -26);
  c.lineTo(9, -22);
  c.lineTo(22, -32);
  c.lineTo(26, -12);
  safeCurveTo(c, 34, 4, 24, 22 + roar * 10, 0, 26 + roar * 12);
  safeCurveTo(c, -24, 22 + roar * 10, -34, 4, -26, -12);
  c.closePath();
  c.fill();
  c.strokeStyle = "#FDE047";
  c.lineWidth = 2;
  c.stroke();

  // 额头“王”字黑金虎纹
  c.strokeStyle = "#1F2937";
  c.lineWidth = 2.6;
  c.beginPath();
  c.moveTo(-9, -18); c.lineTo(9, -18);
  c.moveTo(-7, -13); c.lineTo(7, -13);
  c.moveTo(-8, -8); c.lineTo(8, -8);
  c.moveTo(0, -18); c.lineTo(0, -8);
  c.stroke();

  // 炽烈琥珀虎目
  c.fillStyle = "#FFFFFF";
  for (const sx of [-11, 11]) {
    c.beginPath();
    c.moveTo(sx - 6, -3);
    c.lineTo(sx + 6, -1);
    c.lineTo(sx, 3);
    c.closePath();
    c.fill();
  }

  // 咆哮血口与獠牙
  c.fillStyle = "#450A0A";
  c.beginPath();
  c.ellipse(0, 12 + roar * 4, 15, 7 + roar * 7, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#FEF9C3";
  for (const fx of [-9, 9]) {
    c.beginPath();
    c.moveTo(fx - 2.5, 6);
    c.lineTo(fx, 15 + roar * 4);
    c.lineTo(fx + 2.5, 6);
    c.closePath();
    c.fill();
  }
  c.restore();
}

export function drawSerpentSpear(c, { x0, y0, x1, y1, alpha = 1, width = 7, color = "#F59E0B" }) {
  if (alpha <= 0.01) return;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 6) return;
  const ang = Math.atan2(dy, dx);

  c.save();
  c.translate(x0, y0);
  c.rotate(ang);
  c.globalAlpha = clamp01(alpha);

  // 黑色铁矛杆
  c.strokeStyle = "#1F2937";
  c.lineWidth = Math.max(3, width * 0.55);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(len * 0.62, 0);
  c.stroke();

  // 金箍红缨
  c.fillStyle = "#EF4444";
  c.beginPath();
  c.ellipse(len * 0.6, 0, 7, 9, 0, 0, Math.PI * 2);
  c.fill();

  // 弯曲蛇形矛锋（丈八蛇矛特征波形刃）
  const bladeStart = len * 0.62;
  const bladeLen = len * 0.38;
  const grad = safeLinearFill(c, bladeStart, -8, len, 8, [
    [0, color],
    [0.5, "#FEF08A"],
    [1, "#FFFFFF"]
  ]);
  c.fillStyle = grad;
  c.beginPath();
  c.moveTo(bladeStart, -4.5);
  c.quadraticCurveTo(bladeStart + bladeLen * 0.25, -12, bladeStart + bladeLen * 0.5, -3);
  c.quadraticCurveTo(bladeStart + bladeLen * 0.75, 6, len, 0);
  c.quadraticCurveTo(bladeStart + bladeLen * 0.75, -6, bladeStart + bladeLen * 0.5, 4);
  c.quadraticCurveTo(bladeStart + bladeLen * 0.25, 11, bladeStart, 4.5);
  c.closePath();
  c.fill();
  c.strokeStyle = "#FFFFFF";
  c.lineWidth = 1.4;
  c.stroke();
  c.restore();
}

/**
 * 03. 诸葛亮·火计 —— 太极八卦阵、羽扇起势、火龙卷与火焰流星
 */
export function drawBaguaFormation(c, { x, y, radius = 64, rot = 0, alpha = 1, glow = 1 }) {
  if (alpha <= 0.01 || radius <= 4) return;
  c.save();
  c.translate(x, y);
  c.globalAlpha = clamp01(alpha);

  // 外层正转八边形 + 双环 + 八组三爻纹
  c.save();
  c.rotate(rot);
  const rimGrad = safeRadialFill(c, 0, 0, radius * 0.2, radius, [
    [0, "rgba(52, 211, 153, 0.24)"],
    [0.7, "rgba(249, 115, 22, 0.22)"],
    [1, "rgba(52, 211, 153, 0)"]
  ]);
  c.fillStyle = rimGrad;
  c.beginPath();
  c.arc(0, 0, radius, 0, Math.PI * 2);
  c.fill();

  c.strokeStyle = "#34D399";
  c.lineWidth = 2.4;
  c.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    const px = Math.cos(a) * radius;
    const py = Math.sin(a) * radius;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
  c.stroke();

  c.strokeStyle = "#FEF3C7";
  c.lineWidth = 1.5;
  c.beginPath();
  c.arc(0, 0, radius * 0.88, 0, Math.PI * 2);
  c.stroke();
  c.beginPath();
  c.arc(0, 0, radius * 0.56, 0, Math.PI * 2);
  c.stroke();

  // 八卦三爻纹（逐卦编码 0..7）
  c.strokeStyle = glow > 0.5 ? "#FDE047" : "#A7F3D0";
  c.lineWidth = 2.2;
  for (let g = 0; g < 8; g += 1) {
    c.save();
    c.rotate((g * Math.PI) / 4);
    for (let row = 0; row < 3; row += 1) {
      const yy = -(radius * 0.62 + row * (radius * 0.085));
      const isYang = ((g >> row) & 1) === 1;
      const hw = radius * 0.14;
      c.beginPath();
      if (isYang) {
        c.moveTo(-hw, yy);
        c.lineTo(hw, yy);
      } else {
        c.moveTo(-hw, yy);
        c.lineTo(-hw * 0.22, yy);
        c.moveTo(hw * 0.22, yy);
        c.lineTo(hw, yy);
      }
      c.stroke();
    }
    c.restore();
  }
  c.restore();

  // 内层反向旋转太极阴阳鱼 + 鱼眼
  c.save();
  c.rotate(-rot * 1.35);
  const tr = radius * 0.44;
  // 阳鱼（青白）
  c.fillStyle = "rgba(236, 253, 245, 0.9)";
  c.beginPath();
  c.arc(0, 0, tr, -Math.PI / 2, Math.PI / 2);
  c.arc(0, tr / 2, tr / 2, Math.PI / 2, -Math.PI / 2, true);
  c.arc(0, -tr / 2, tr / 2, Math.PI / 2, -Math.PI / 2, false);
  c.closePath();
  c.fill();
  // 阴鱼（墨绿赤焰）
  c.fillStyle = "rgba(15, 23, 42, 0.88)";
  c.beginPath();
  c.arc(0, 0, tr, Math.PI / 2, -Math.PI / 2);
  c.arc(0, -tr / 2, tr / 2, -Math.PI / 2, Math.PI / 2, false);
  c.arc(0, tr / 2, tr / 2, -Math.PI / 2, Math.PI / 2, true);
  c.closePath();
  c.fill();
  // 阴阳双鱼眼
  c.fillStyle = "#F97316";
  c.beginPath();
  c.arc(0, -tr / 2, tr * 0.16, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#A7F3D0";
  c.beginPath();
  c.arc(0, tr / 2, tr * 0.16, 0, Math.PI * 2);
  c.fill();
  c.restore();

  c.restore();
}

export function drawFireCyclone(c, { x, y, height = 96, width = 36, phase = 0.5, alpha = 1 }) {
  if (alpha <= 0.01) return;
  c.save();
  c.globalAlpha = clamp01(alpha);
  const topY = y - height;
  const grad = safeLinearFill(c, x, topY, x, y + 18, [
    [0, "rgba(254, 243, 199, 0.92)"],
    [0.45, "#F97316"],
    [1, "rgba(220, 38, 38, 0.9)"]
  ]);
  c.fillStyle = grad;
  c.beginPath();
  c.moveTo(x - width * 0.35, y + 16);
  safeCurveTo(c, x - width * 0.85, y - height * 0.35, x - width * 0.5, y - height * 0.72, x, topY);
  safeCurveTo(c, x + width * 0.5, y - height * 0.72, x + width * 0.85, y - height * 0.35, x + width * 0.35, y + 16);
  c.closePath();
  c.fill();

  // 螺旋火舌条带
  c.strokeStyle = "#FEF3C7";
  c.lineWidth = 2.4;
  for (let i = 0; i < 3; i += 1) {
    const sy = y + 6 - i * (height * 0.28);
    const rx = width * (0.45 + i * 0.12);
    c.beginPath();
    c.ellipse(x + Math.sin(phase * 14 + i * 2) * 5, sy, rx, 7, 0, 0, Math.PI);
    c.stroke();
  }
  c.restore();
}

export function drawMeteor(c, { x, y, vx = 0.4, vy = 1, size = 14, alpha = 1 }) {
  if (alpha <= 0.01) return;
  const ang = Math.atan2(vy, vx);
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  c.globalAlpha = clamp01(alpha);

  // 烈焰长尾
  const tailGrad = safeLinearFill(c, -size * 3.8, 0, size, 0, [
    [0, "rgba(249, 115, 22, 0)"],
    [0.55, "rgba(249, 115, 22, 0.85)"],
    [1, "#FEF08A"]
  ]);
  c.fillStyle = tailGrad;
  c.beginPath();
  c.moveTo(-size * 3.8, 0);
  c.lineTo(0, -size * 0.85);
  c.lineTo(size * 0.9, 0);
  c.lineTo(0, size * 0.85);
  c.closePath();
  c.fill();

  // 炽热流星核心
  c.fillStyle = "#FFFFFF";
  c.beginPath();
  c.arc(0, 0, size * 0.48, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/**
 * 04. 典韦·强袭 —— 双黑铁重戟交叉砸落
 */
export function drawTwinHalberds(c, { x, y, spread = 1, slam = 0.5, scale = 1, alpha = 1 }) {
  if (alpha <= 0.01) return;
  c.save();
  c.translate(x, y);
  safeScale(c, scale, scale);
  c.globalAlpha = clamp01(alpha);

  for (const side of [-1, 1]) {
    c.save();
    const openAngle = side * (0.82 - slam * 0.24);
    c.translate(side * (1 - slam) * 28 * spread, -(1 - slam) * 34);
    c.rotate(openAngle);

    // 粗重黑铁戟杆
    c.fillStyle = "#334155";
    c.fillRect(-4, -56, 8, 112);
    c.fillStyle = "#D97706";
    c.fillRect(-5.5, -18, 11, 5);
    c.fillRect(-5.5, 24, 11, 5);

    // 尖锐直刺矛头
    c.fillStyle = safeLinearFill(c, -7, -84, 7, -50, [
      [0, "#F8FAFC"],
      [0.5, "#94A3B8"],
      [1, "#475569"]
    ]);
    c.beginPath();
    c.moveTo(0, -86);
    c.lineTo(8, -54);
    c.lineTo(-8, -54);
    c.closePath();
    c.fill();

    // 侧月牙重戟刃（厚重金边暗铁）
    c.fillStyle = safeLinearFill(c, 0, -64, side * 34, -22, [
      [0, "#DC2626"],
      [0.5, "#D97706"],
      [1, "#FEF08A"]
    ]);
    c.beginPath();
    c.moveTo(side * 4, -58);
    safeCurveTo(c, side * 32, -62, side * 36, -36, side * 24, -18);
    safeCurveTo(c, side * 18, -32, side * 12, -38, side * 4, -36);
    c.closePath();
    c.fill();
    c.strokeStyle = "#F8FAFC";
    c.lineWidth = 1.6;
    c.stroke();

    c.restore();
  }
  c.restore();
}

/**
 * 06. 周瑜·反间 —— 具象赤金火凤（凤冠、鸟喙、分层双翼与长尾羽）
 */
export function drawPhoenix(c, { x, y, angle = 0, scale = 1, wingFlap = 0, alpha = 1 }) {
  if (alpha <= 0.01) return;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  safeScale(c, scale, scale);
  c.globalAlpha = clamp01(alpha);

  const flapY = Math.sin(wingFlap) * 14;

  // 三根飘逸长尾羽
  for (let i = -1; i <= 1; i += 1) {
    c.strokeStyle = i === 0 ? "#FEF08A" : "#EF4444";
    c.lineWidth = i === 0 ? 3.2 : 2.2;
    c.beginPath();
    c.moveTo(-12, i * 3);
    safeCurveTo(c, -28, i * 11 + flapY * 0.2, -46, i * 8 - flapY * 0.25, -62, i * 16);
    c.stroke();
    c.fillStyle = "#F59E0B";
    c.beginPath();
    c.ellipse(-62, i * 16, 4.5, 2.5, i * 0.25, 0, Math.PI * 2);
    c.fill();
  }

  // 分层双翼（左右对称，随俯冲振翼）
  const wingGrad = safeLinearFill(c, -10, -44, 18, 44, [
    [0, "#FEF08A"],
    [0.45, "#F97316"],
    [1, "#DC2626"]
  ]);
  for (const s of [-1, 1]) {
    c.fillStyle = wingGrad;
    c.beginPath();
    c.moveTo(6, s * 4);
    safeCurveTo(c, 16, s * (26 + flapY * s * 0.4), -6, s * (46 + flapY * s * 0.5), -26, s * (34 + flapY * s * 0.3));
    safeCurveTo(c, -18, s * 22, -16, s * 14, -12, s * 5);
    c.closePath();
    c.fill();
    c.strokeStyle = "#FEF08A";
    c.lineWidth = 1.4;
    c.stroke();

    // 翼羽分瓣刻线
    c.strokeStyle = "rgba(254, 249, 195, 0.7)";
    c.lineWidth = 1.1;
    c.beginPath();
    c.moveTo(-2, s * 10);
    c.lineTo(-16, s * (28 + flapY * s * 0.35));
    c.moveTo(-6, s * 8);
    c.lineTo(-22, s * (22 + flapY * s * 0.25));
    c.stroke();
  }

  // 火凤身躯、修长颈部、锐利鸟喙与华美凤冠
  c.fillStyle = "#F59E0B";
  c.beginPath();
  c.ellipse(0, 0, 15, 7, 0, 0, Math.PI * 2);
  c.fill();

  c.fillStyle = "#FEF08A";
  c.beginPath();
  c.moveTo(12, -4);
  c.lineTo(28, 0);
  c.lineTo(12, 4);
  c.closePath();
  c.fill();

  // 三羽凤冠
  c.strokeStyle = "#EF4444";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(13, -3); c.lineTo(4, -12);
  c.moveTo(15, -2); c.lineTo(7, -15);
  c.stroke();

  c.restore();
}

/**
 * 07. 黄盖·苦肉 —— 崩断铁锁链 + 碎甲 + 递进战魂烈焰
 */
export function drawBrokenChain(c, { x, y, radius = 38, snap = 0.5, tier = 1, alpha = 1 }) {
  if (alpha <= 0.01) return;
  c.save();
  c.translate(x, y);
  c.globalAlpha = clamp01(alpha);

  const expand = 1 + snap * (0.45 + tier * 0.14);
  const linkCount = 8;
  for (let i = 0; i < linkCount; i += 1) {
    const baseA = (i * Math.PI * 2) / linkCount;
    const fly = snap * (22 + (i % 3) * 10) * (1 + (tier - 1) * 0.28);
    const lx = Math.cos(baseA) * (radius * expand + fly * 0.55);
    const ly = Math.sin(baseA) * (radius * 0.78 * expand + fly * 0.45);
    c.save();
    c.translate(lx, ly);
    c.rotate(baseA + snap * (i % 2 === 0 ? 1.4 : -1.4));
    c.strokeStyle = i % 2 === 0 ? "#94A3B8" : "#F59E0B";
    c.lineWidth = 3.2;
    c.beginPath();
    c.ellipse(0, 0, 9, 4.5, 0, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }

  // 2/3 连触叠加破碎铁甲片与炽焰战魂柱
  if (tier >= 2) {
    c.fillStyle = "#B91C1C";
    for (let k = 0; k < 5; k += 1) {
      const a = k * 1.25 + snap * 0.8;
      const d = radius * 0.6 + snap * 36;
      c.save();
      c.translate(Math.cos(a) * d, Math.sin(a) * d * 0.8);
      c.rotate(a);
      c.beginPath();
      c.moveTo(-6, -4); c.lineTo(7, -2); c.lineTo(4, 5); c.lineTo(-5, 4);
      c.closePath();
      c.fill();
      c.restore();
    }
  }
  if (tier >= 3) {
    drawFireCyclone(c, { x: 0, y: 26, height: 112, width: 46, phase: snap, alpha: alpha * 0.85 });
  }
  c.restore();
}

/**
 * 08. 刘备·仁德 —— 盛放翠金重瓣莲花 + 玉璧光环
 */
export function drawLotus(c, { x, y, radius = 42, bloom = 0.8, rot = 0, alpha = 1 }) {
  if (alpha <= 0.01) return;
  c.save();
  c.translate(x, y);
  if (rot) c.rotate(rot);
  c.globalAlpha = clamp01(alpha);

  const petals = 8;
  for (let layer = 0; layer < 2; layer += 1) {
    const r = radius * (layer === 0 ? 1 : 0.68) * (0.45 + 0.55 * bloom);
    const fill = layer === 0 ? "rgba(16, 185, 129, 0.78)" : "rgba(251, 191, 36, 0.85)";
    for (let i = 0; i < petals; i += 1) {
      const a = (i * Math.PI * 2) / petals + layer * (Math.PI / petals);
      c.save();
      c.rotate(a);
      c.fillStyle = fill;
      c.beginPath();
      c.moveTo(0, 0);
      safeCurveTo(c, r * 0.45, -r * 0.34, r * 0.85, -r * 0.2, r, 0);
      safeCurveTo(c, r * 0.85, r * 0.2, r * 0.45, r * 0.34, 0, 0);
      c.closePath();
      c.fill();
      c.strokeStyle = "#ECFDF5";
      c.lineWidth = 1;
      c.stroke();
      c.restore();
    }
  }

  // 中心玉璧（双环翡翠金印）
  c.strokeStyle = "#FBBF24";
  c.lineWidth = 4;
  c.beginPath();
  c.arc(0, 0, radius * 0.28, 0, Math.PI * 2);
  c.stroke();
  c.restore();
}

/**
 * 09. 郭嘉·遗计 —— 展开冰蓝竹简 + 星宿护盾
 */
export function drawBambooScroll(c, { x, y, unfold = 0.8, alpha = 1, isDeathTrigger = false }) {
  if (alpha <= 0.01) return;
  c.save();
  c.translate(x, y);
  c.globalAlpha = clamp01(alpha);

  const halfW = 14 + unfold * 34;
  const h = 38;
  const slatCount = Math.max(3, Math.round(3 + unfold * 5));
  const slatW = (halfW * 2) / slatCount;

  for (let i = 0; i < slatCount; i += 1) {
    const sx = -halfW + i * slatW;
    c.fillStyle = i % 2 === 0 ? "rgba(224, 231, 255, 0.9)" : "rgba(186, 230, 253, 0.86)";
    c.fillRect(sx + 1, -h / 2, Math.max(2, slatW - 2), h);
    c.strokeStyle = isDeathTrigger ? "#38BDF8" : "#6366F1";
    c.lineWidth = 1.2;
    c.strokeRect?.(sx + 1, -h / 2, Math.max(2, slatW - 2), h);
  }
  // 编绳与轴杆
  c.strokeStyle = "#FDE047";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-halfW, -h * 0.26); c.lineTo(halfW, -h * 0.26);
  c.moveTo(-halfW, h * 0.26); c.lineTo(halfW, h * 0.26);
  c.stroke();

  c.fillStyle = "#312E81";
  c.fillRect(-halfW - 4, -h / 2 - 4, 5, h + 8);
  c.fillRect(halfW - 1, -h / 2 - 4, 5, h + 8);
  c.restore();
}

export function drawSpiritShield(c, { x, y, radius = 36, rot = 0, primary = "#38BDF8", secondary = "#FDE047", alpha = 1 }) {
  if (alpha <= 0.01) return;
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.globalAlpha = clamp01(alpha);

  // 六角晶体/龙鳞护盾填充
  const grad = safeRadialFill(c, 0, 0, radius * 0.15, radius, [
    [0, "rgba(255,255,255,0.16)"],
    [0.65, "rgba(56, 189, 248, 0.28)"],
    [1, "rgba(253, 224, 71, 0.55)"]
  ]);
  c.fillStyle = grad;
  c.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const a = (i * Math.PI) / 3 - Math.PI / 6;
    const px = Math.cos(a) * radius;
    const py = Math.sin(a) * radius;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
  c.fill();
  c.strokeStyle = primary;
  c.lineWidth = 2.8;
  c.stroke();

  // 内部交叠龙鳞/星芒切面
  c.strokeStyle = secondary;
  c.lineWidth = 1.4;
  for (let i = 0; i < 6; i += 1) {
    const a = (i * Math.PI) / 3 - Math.PI / 6;
    c.beginPath();
    c.arc(Math.cos(a) * radius * 0.42, Math.sin(a) * radius * 0.42, radius * 0.26, a - 1.2, a + 1.2);
    c.stroke();
  }
  c.restore();
}

/**
 * 10. 夏侯惇·刚烈 —— 独眼战魂铁面甲 + 逆向黑红反击重刃
 */
export function drawWarMask(c, { x, y, scale = 1, alpha = 1, dir = 1 }) {
  if (alpha <= 0.01) return;
  c.save();
  c.translate(x, y);
  safeScale(c, dir * scale, scale);
  c.globalAlpha = clamp01(alpha);

  // 铁面甲轮廓
  c.fillStyle = safeLinearFill(c, -22, -26, 22, 24, [
    [0, "#1E3A8A"],
    [0.5, "#334155"],
    [1, "#0F172A"]
  ]);
  c.beginPath();
  c.moveTo(0, -28);
  c.lineTo(22, -16);
  c.lineTo(20, 12);
  c.lineTo(0, 26);
  c.lineTo(-20, 12);
  c.lineTo(-22, -16);
  c.closePath();
  c.fill();
  c.strokeStyle = "#94A3B8";
  c.lineWidth = 2;
  c.stroke();

  // 左眼玄铁眼罩斜带
  c.strokeStyle = "#0F172A";
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(-20, -14);
  c.lineTo(14, 12);
  c.stroke();

  // 独眼猩红紫电精光
  c.fillStyle = "#EF4444";
  c.beginPath();
  c.ellipse(9, -4, 6, 3, -0.15, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#FFFFFF";
  c.beginPath();
  c.arc(10, -4, 2, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/**
 * 11. 曹操·奸雄 —— 魏武帝王大旗 + 倚天剑镇压
 */
export function drawImperialFlag(c, { x, y, wave = 0, scale = 1, alpha = 1 }) {
  if (alpha <= 0.01) return;
  c.save();
  c.translate(x, y);
  safeScale(c, scale, scale);
  c.globalAlpha = clamp01(alpha);

  // 金顶旗杆
  c.strokeStyle = "#F59E0B";
  c.lineWidth = 3.5;
  c.beginPath();
  c.moveTo(-22, 42);
  c.lineTo(-22, -48);
  c.stroke();
  c.fillStyle = "#FEF08A";
  c.beginPath();
  c.arc(-22, -50, 5, 0, Math.PI * 2);
  c.fill();

  // 飘动紫金帝王大旗
  const w = Math.sin(wave) * 7;
  const flagGrad = safeLinearFill(c, -20, -42, 34, 8, [
    [0, "#4C1D95"],
    [0.55, "#7C3AED"],
    [1, "#1E1B4B"]
  ]);
  c.fillStyle = flagGrad;
  c.beginPath();
  c.moveTo(-20, -42);
  safeCurveTo(c, 4, -46 + w, 18, -36 - w, 34, -40 + w);
  c.lineTo(26, -16 + w * 0.5);
  c.lineTo(34, 6 - w * 0.5);
  safeCurveTo(c, 16, 10 + w, 2, 2 - w, -20, 6);
  c.closePath();
  c.fill();
  c.strokeStyle = "#F59E0B";
  c.lineWidth = 2.2;
  c.stroke();

  // 旗面金龙菱徽
  c.strokeStyle = "#FEF08A";
  c.lineWidth = 1.8;
  c.beginPath();
  c.moveTo(4, -30);
  c.lineTo(14, -18);
  c.lineTo(4, -6);
  c.lineTo(-6, -18);
  c.closePath();
  c.stroke();
  c.restore();
}

export function drawImperialSword(c, { x, y, scale = 1, alpha = 1, angle = 0 }) {
  if (alpha <= 0.01) return;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  safeScale(c, scale, scale);
  c.globalAlpha = clamp01(alpha);

  // 倚天剑双刃宽阔剑身
  const grad = safeLinearFill(c, -9, -56, 9, 54, [
    [0, "#FEF08A"],
    [0.35, "#E0E7FF"],
    [0.7, "#8B5CF6"],
    [1, "#312E81"]
  ]);
  c.fillStyle = grad;
  c.beginPath();
  c.moveTo(-7, -30);
  c.lineTo(7, -30);
  c.lineTo(5, 36);
  c.lineTo(0, 56);
  c.lineTo(-5, 36);
  c.closePath();
  c.fill();
  c.strokeStyle = "#FFFFFF";
  c.lineWidth = 1.4;
  c.stroke();

  // 剑脊金线 + 华丽翼形剑格 + 剑柄
  c.strokeStyle = "#F59E0B";
  c.lineWidth = 1.8;
  c.beginPath();
  c.moveTo(0, -28); c.lineTo(0, 44);
  c.stroke();

  c.fillStyle = "#F59E0B";
  c.beginPath();
  c.moveTo(-22, -32);
  c.lineTo(0, -24);
  c.lineTo(22, -32);
  c.lineTo(14, -38);
  c.lineTo(-14, -38);
  c.closePath();
  c.fill();

  c.fillStyle = "#4C1D95";
  c.fillRect(-3.5, -56, 7, 18);
  c.fillStyle = "#FEF08A";
  c.beginPath();
  c.arc(0, -58, 5, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/**
 * 12. 孙权·制衡 —— 金色双盘天平 + 江东碧涛双翼
 */
export function drawBalanceScale(c, { x, y, tilt = 0, scale = 1, alpha = 1 }) {
  if (alpha <= 0.01) return;
  c.save();
  c.translate(x, y);
  safeScale(c, scale, scale);
  c.globalAlpha = clamp01(alpha);

  // 底座与支柱
  c.fillStyle = "#F59E0B";
  c.beginPath();
  c.moveTo(-22, 34); c.lineTo(22, 34); c.lineTo(12, 26); c.lineTo(-12, 26);
  c.closePath();
  c.fill();
  c.fillRect(-3, -24, 6, 52);

  // 倾斜归平横梁
  c.save();
  c.translate(0, -20);
  c.rotate(tilt);
  c.strokeStyle = "#FEF08A";
  c.lineWidth = 3.5;
  c.beginPath();
  c.moveTo(-36, 0);
  c.lineTo(36, 0);
  c.stroke();

  // 双悬链与左右称盘（左盘赤金统率，右盘碧蓝智力）
  for (const s of [-1, 1]) {
    const px = s * 34;
    c.strokeStyle = "#FCD34D";
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(px, 0); c.lineTo(px - 10, 22);
    c.moveTo(px, 0); c.lineTo(px + 10, 22);
    c.stroke();

    c.fillStyle = s < 0 ? "#F59E0B" : "#38BDF8";
    c.beginPath();
    c.arc(px, 22, 12, 0, Math.PI);
    c.closePath();
    c.fill();
    c.strokeStyle = "#FEF9C3";
    c.lineWidth = 1.4;
    c.stroke();
  }
  c.restore();
  c.restore();
}

export function drawTidalWings(c, { x, y, spread = 1, scale = 1, alpha = 1 }) {
  if (alpha <= 0.01) return;
  c.save();
  c.translate(x, y);
  safeScale(c, scale, scale);
  c.globalAlpha = clamp01(alpha);

  for (const s of [-1, 1]) {
    const grad = safeLinearFill(c, 0, -24, s * 76 * spread, 20, [
      [0, "#38BDF8"],
      [0.55, "#0284C7"],
      [1, "#E0F2FE"]
    ]);
    c.fillStyle = grad;
    c.beginPath();
    c.moveTo(s * 10, 12);
    safeCurveTo(c, s * 36 * spread, -32 * spread, s * 68 * spread, -26 * spread, s * 82 * spread, -6 * spread);
    safeCurveTo(c, s * 64 * spread, 4, s * 44 * spread, 16, s * 14, 18);
    c.closePath();
    c.fill();
    c.strokeStyle = "#FCD34D";
    c.lineWidth = 1.6;
    c.stroke();

    // 第二层白浪浪尖
    c.strokeStyle = "#FFFFFF";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(s * 18, 4);
    safeCurveTo(c, s * 42 * spread, -14 * spread, s * 64 * spread, -10 * spread, s * 74 * spread, -2);
    c.stroke();
  }
  c.restore();
}

/**
 * 通用打击感：地面斩裂纹（带分叉炽光）
 */
export function drawGroundCrack(c, { x, y, radius = 56, progress = 1, primary = "#22C55E", secondary = "#FDE047", alpha = 1 }) {
  if (alpha <= 0.01 || progress <= 0.02) return;
  const r = radius * clamp01(progress);
  c.save();
  c.translate(x, y);
  c.globalAlpha = clamp01(alpha);

  const branches = [
    [-1, -0.35],
    [1, -0.25],
    [-0.75, 0.55],
    [0.82, 0.52],
    [0.12, 0.92]
  ];
  for (let i = 0; i < branches.length; i += 1) {
    const [bx, by] = branches[i];
    const mx = bx * r * 0.52 + (i % 2 === 0 ? -5 : 5);
    const my = by * r * 0.48 + (i % 2 === 0 ? 4 : -4);
    const ex = bx * r;
    const ey = by * r * 0.68;

    c.strokeStyle = primary;
    c.lineWidth = 4.2;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(mx, my);
    c.lineTo(ex, ey);
    c.stroke();

    c.strokeStyle = secondary;
    c.lineWidth = 1.7;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(mx, my);
    c.lineTo(ex, ey);
    c.stroke();
  }
  c.restore();
}

/**
 * 通用打击感：局部高光爆裂 + 受击红晕冲击罩 + 锐利放射碎芒（绝不全屏闪白）
 */
export function drawImpactBurst(c, { x, y, radius = 44, progress = 0.3, primary = "#FACC15", secondary = "#FFFFFF", alpha = 1 }) {
  const p = clamp01(progress);
  if (alpha <= 0.01 || p >= 1) return;
  const fade = 1 - p;
  c.save();
  c.translate(x, y);
  c.globalAlpha = clamp01(alpha * fade);

  // 局部偏红冲击罩 + 白色核心高光
  const coreR = radius * (0.35 + p * 0.72);
  c.fillStyle = safeRadialFill(c, 0, 0, 2, coreR, [
    [0, secondary],
    [0.35, primary],
    [0.72, "rgba(239, 68, 68, 0.42)"],
    [1, "rgba(239, 68, 68, 0)"]
  ]);
  c.beginPath();
  c.arc(0, 0, coreR, 0, Math.PI * 2);
  c.fill();

  // 8 道锐利交叉碎芒
  c.strokeStyle = secondary;
  c.lineWidth = 2.4 * fade + 0.6;
  c.lineCap = "round";
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4 + 0.22;
    const r0 = radius * (0.2 + p * 0.35);
    const r1 = radius * (0.55 + p * 0.85) * (i % 2 === 0 ? 1.15 : 0.78);
    c.beginPath();
    c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    c.stroke();
  }
  c.restore();
}

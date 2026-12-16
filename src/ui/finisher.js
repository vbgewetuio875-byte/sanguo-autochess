// 五星技能的光轨与余辉，直接采样已有时间轴，不单独创建计时器。
const TAU = 2 * Math.PI;
const unit = x => Math.min(1, Math.max(0, x));
const ease = x => 1 - (1 - unit(x)) ** 3;
const gold = "#ffda81";
const pearl = "#fff9da";

const styles = {
  luan_ji: ["乱击", "#ffbc31", gold],
  luo_shen: ["洛神", "#51baff", gold],
  guo_se: ["国色", "#fb4136", gold],
  tian_xiang: ["天香", "#ed62aa", gold],
  li_jian: ["离间", "#ff639d", gold],
  beng_huai: ["崩坏", "#f12640", gold],
  lei_ji: ["雷击", "#ae4aff", "#eeeeff"],
  wu_sheng: ["武圣", "#0bc990", gold],
  pao_xiao: ["咆哮", "#ff9431", "#ff4521"],
  huo_ji: ["火计", "#ff5918", "#ffca50"],
  qiang_xi: ["强袭", "#fc3a1c", "#ffa939"],
  long_dan: ["龙胆", "#22bfff", "#c7f8ff"],
  fan_jian: ["反间", "#ff385d", gold],
  ku_rou: ["苦肉", "#ed1839", "#ff9638"],
  ren_de: ["仁德", "#36dfaa", gold],
  yi_ji: ["遗计", "#9285ff", "#79eaff"],
  gang_lie: ["刚烈", "#407fff", "#b3fbff"],
  jian_xiong: ["奸雄", "#ae57ff", gold],
  zhi_heng: ["制衡", "#1aafff", gold]
};

function glow(c, x, y, r, color, strength) {
  const g = c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0, color);
  g.addColorStop(0.38, color + "88");
  g.addColorStop(1, color + "00");
  c.save();
  c.globalAlpha *= unit(strength);
  c.fillStyle = g;
  c.fillRect(x-r,y-r,2*r,2*r);
  c.restore();
}

function glint(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x-r*1.5,y);
  c.quadraticCurveTo(x,y,x,y-r);
  c.quadraticCurveTo(x,y,x+r*1.5,y);
  c.quadraticCurveTo(x,y,x,y+r);
  c.quadraticCurveTo(x,y,x-r*1.5,y);
  c.fill();
}

// 渐尖的曲线用两条贝塞尔曲线闭合，中段最亮。
function silk(c, x, y, u, v, bend, size, color) {
  const length = Math.hypot(u-x,v-y) || 1;
  const dx = (y-v)/length, dy = (u-x)/length;
  const mx = (x+u)/2 + bend*dx, my = (y+v)/2 + bend*dy;
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x,y);
  c.quadraticCurveTo(mx+dx*size,my+dy*size,u,v);
  c.quadraticCurveTo(mx-dx*size,my-dy*size,x,y);
  c.fill();
}

function calligraphy(c, name, color, x, y, size, t) {
  if (!c.fillText || t <= 0 || t >= 1) return;
  c.save();
  c.translate(x, y - size*0.22*t);
  c.globalAlpha = unit(t*6)*unit((1-t)*4);
  c.scale(size*(0.78+0.22*ease(t*4)),size);
  c.rotate(-0.075);
  const ink = c.createLinearGradient(-2.5,0,2.5,0);
  for (const [pos,tone] of [[0,"#07101d00"],[0.26,"#08121bee"],[0.68,"#0a0b16f5"],[1,"#101b2200"]]) ink.addColorStop(pos,tone);
  silk(c,-2.7,0,2.7,0,-0.04,1.25,ink);
  for (let i=0;i<8;i++) {
    const h = (i%2 ? -1 : 1)*(0.42+i*0.035);
    silk(c,-2.45+0.11*i,h,2.5-0.13*(i%3),h-0.18,0.05,0.13,ink);
  }
  silk(c,-1.95,0.65,2,0.36,0.16,0.05,color);
  const foil = c.createLinearGradient(0,-0.55,0,0.55);
  foil.addColorStop(0,pearl);
  foil.addColorStop(0.48,"#ffeaac");
  foil.addColorStop(1,"#eca043");
  c.fillStyle = foil;
  c.font = "bold 100px KaiTi, STKaiti, serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.scale(0.01,0.01);
  c.fillText(name,0,0);
  glint(c, -140+280*t, 53-22*t, 12, pearl);
  c.restore();
}

function trail(c, from, to, t, scale, color, tint, id) {
  const dx = to.x-from.x, dy = to.y-from.y;
  if (Math.hypot(dx,dy)<42 || t<=0 || t>=1.42) return;
  const dir = dx<0 ? -1 : 1;
  const rise = Math.min(110*scale,Math.min(from.y,to.y)*0.7);
  const end = Math.min(t,1);
  const start = Math.max(0,(t-0.42));
  const x = u => from.x+dx*u;
  const y = u => from.y+dy*u;
  c.save();
  c.globalAlpha *= unit(t*4)*unit((1.42-t)*2.4);
  const arc = id==="huo_ji" ? -rise : id==="fan_jian" ? rise*0.62 : -rise*0.28;
  const a = start, b = end;
  // 抛物线截段，头部在真实命中拍点抵达目标。
  const offset = u => 4*arc*u*(1-u);
  const y0 = y(a)+offset(a), y1 = y(b)+offset(b);
  const mx = x((a+b)/2), my = (y0+y1)/2+2*arc*(b-a)**2;
  for (const [w,fill] of [[22,color+"45"],[8,color],[2,pearl]]) {
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(x(a),y0);
    c.quadraticCurveTo(mx,my-w*scale,x(b),y1);
    c.quadraticCurveTo(mx,my+w*scale,x(a),y0);
    c.fill();
  }
  for (let i=1;i<=7;i++) {
    const u = b-(b-a)*i/8;
    const wobble = 18*scale*Math.sin(i*2.6+t*5);
    const py = y(u)+offset(u)+wobble;
    if (id==="gang_lie" || id==="lei_ji") {
      c.strokeStyle = tint;
      c.lineWidth = 1.5*scale;
      c.beginPath();
      c.moveTo(x(u),py);
      c.lineTo(x(u)-12*dir,py-1.7*wobble);
      c.lineTo(x(u)-27*dir,py-wobble);
      c.stroke();
    } else {
      silk(c,x(u),py,x(u)-dir*34*scale,py+wobble*0.5,4,scale*3,tint);
    }
  }
  glow(c,x(b),y1,42*scale,color,0.85);
  glint(c,x(b),y1,13*scale,pearl);
  c.restore();
}

function bloom(c, r, count, spin, color, tint, curve) {
  c.save();
  c.rotate(spin);
  for(let i=0;i<count;i++) {
    c.rotate(TAU/count);
    const tip = r*(i%2 ? 0.86 : 1);
    silk(c,0,0,tip,0,curve,0.19*r,i%2 ? color+"99" : tint+"bd");
    silk(c,0,0,tip,0,curve*0.85,0.024*r,pearl);
    glint(c,tip,0,r*0.048,pearl);
  }
  c.restore();
}

function halo(c, r, spin, color, tint, n) {
  c.save();
  c.rotate(spin);
  for (let i=0;i<n;i++) {
    c.rotate(TAU/n);
    c.beginPath();
    c.arc(0,0,r,0,TAU/n*0.86);
    c.strokeStyle = color;
    c.lineWidth = 2;
    c.stroke();
    glint(c,r,0,i%2 ? 4 : 8,tint);
  }
  c.restore();
}

function signature(c, id, t, p, color, tint, extra) {
  const k = ease(t);
  const r = 42 + 72*k;
  switch (id) {
    case "wu_sheng":
      // 两道青金弧光反向合拢，优势命中追加外弧。
      for (let j=0;j<(extra.bonusActive ? 3 : 2);j++) {
        c.rotate(Math.PI*0.88);
        const length = r*(1.4-j*0.12);
        silk(c,-length,-58,length,55,100-60*k,18-j*4,j===1 ? tint : color);
        silk(c,-length,-58,length,55,96-60*k,3,pearl);
      }
      break;
    case "pao_xiao":
      c.rotate(-0.5 + (extra.hitIndex || 1)*0.25);
      for(let j=-1;j<=1;j++) {
        const x = j*26;
        silk(c,x-44,-r,x+38,r,32,12,color);
        silk(c,x-44,-r,x+38,r,35,4,pearl);
      }
      break;
    case "luan_ji":
    case "huo_ji":
      for(let i=-3;i<=3;i++) {
        const h = r*(1.65-0.18*Math.abs(i));
        silk(c,0,32,i*r*0.36,30-h,22*Math.sin(p*15+i),18,color);
        silk(c,0,28,i*r*0.31,20-h*0.85,12,7,tint);
      }
      break;
    case "qiang_xi":
      for (const side of [-1,1]) {
        silk(c,0,12,side*r*1.55,-r,9,22,color);
        silk(c,0,12,side*r*1.55,-r,6,5,pearl);
      }
      c.scale(1,0.3);
      bloom(c,r*1.6,14,p,color,tint,0);
      break;
    case "luo_shen":
    case "long_dan":
      halo(c,r,2*p,color,pearl,12);
      halo(c,r*0.82,-3*p,tint,gold,6);
      for (let i=0;i<6;i++) {
        c.rotate(TAU/6);
        silk(c,0,-r*0.8,0,-r*1.3,0,12,tint);
      }
      break;
    case "li_jian":
    case "guo_se":
    case "fan_jian":
      for(let i=-5;i<=5;i++) {
        const angle = i*0.29;
        const x = r*Math.sin(angle), y = 24-r*Math.cos(angle);
        silk(c,0,18,x,y,25,13,i%2 ? color : tint);
        glint(c,x,y,6,pearl);
      }
      break;
    case "ku_rou":
      halo(c,r,-p*3,color,tint,8);
      bloom(c,r*1.12,10,p*1.8,color,tint,42);
      break;
    case "ren_de":
      c.scale(1,0.7);
      bloom(c,r,12,p,color,tint,14);
      bloom(c,r*0.68,8,-p,pearl,color,-8);
      break;
    case "yi_ji": {
      const stars = [[-91,-5],[-63,-36],[-31,-35],[-8,-10],[29,6],[62,-15],[76,-53]];
      c.beginPath();
      for (const [x,y] of stars) c.lineTo(x,y-30*k);
      c.strokeStyle = tint;
      c.lineWidth = 2;
      c.stroke();
      for (const [x,y] of stars) glint(c,x,y-30*k,extra.isDeathTrigger ? 13 : 9,pearl);
      halo(c,r,p*1.3,color,tint,7);
      break;
    }
    case "lei_ji":
      halo(c,r,-3*p,color,tint,8);
      for (const side of [-1,0,1]) {
        for (const w of [10,3]) {
          c.beginPath();
          c.moveTo(side*r,-r*2.6);
          for (let j=1;j<=8;j++) {
            c.lineTo((side*r + (j%2 ? 26 : -22))*(1-j/8), r*(j-8)*0.325);
          }
          c.strokeStyle = w===3 ? pearl : color;
          c.lineWidth = w;
          c.stroke();
        }
      }
      break;
    case "tian_xiang":
    case "gang_lie":
      for(let i=0;i<7;i++) {
        c.rotate(TAU/7);
        c.beginPath();
        c.moveTo(12,0);
        c.lineTo(r*0.58,-12);
        c.lineTo(r*0.48,5);
        c.lineTo(r*1.35,-21);
        c.strokeStyle = i%2 ? tint : pearl;
        c.lineWidth = i%2 ? 4 : 2;
        c.stroke();
      }
      break;
    case "jian_xiong":
      c.rotate(Math.PI/4);
      for (let i=0;i<4;i++) {
        c.rotate(Math.PI/2);
        for (const offset of [0,7,17]) {
          const a = 85-32*k+offset;
          c.strokeStyle = offset ? tint : color;
          c.lineWidth = offset ? 1.6 : 6;
          c.beginPath();
          c.moveTo(-a,-a*0.32);
          c.lineTo(-a,-a);
          c.lineTo(-a*0.32,-a);
          c.stroke();
        }
        glint(c,62,62,9,pearl);
      }
      break;
    case "beng_huai":
      halo(c,r,-p*2,color,gold,9);
      bloom(c,r*1.2,12,p*2,color,tint,34);
      for(let i=0;i<9;i++){
        c.rotate(TAU/9);
        silk(c,0,-r*0.45,18,-r*1.35,12,10,i%2 ? tint : color);
      }
      break;
    case "zhi_heng":
      for (const side of [-1,1]) {
        for (let i=0;i<6;i++) {
          const x = side*r*(1.35-i*0.1);
          silk(c,0,28,x,-r+i*21,side*64,12,i%2 ? tint : color);
          glint(c,x,-r+i*21,5,pearl);
        }
      }
      break;
  }
}

export const hasFinisher = id => Object.hasOwn(styles,id);

export function drawFinisher(c, eff, p, width, height, speed) {
  const id = eff.preset.id;
  if (!hasFinisher(id) || !eff.from || p<=0 || p>=1) return;
  const [name,color,tint] = styles[id];
  const { from, targets, extra = {}, timeline, preset } = eff;
  const hit = timeline.phases.impact;
  const compact = width<680 || height<480;
  const scale = Math.min(1.22,Math.max(0.48,Math.min(width,height)/560));
  const focus = preset.targeting==="self" || !targets.length ? [from] : targets;
  const energy = Math.sin(Math.PI*p);
  c.save();
  // 对角色下方投光，压暗四角而保留中央读数。
  c.globalAlpha = energy;
  if (!eff.secondary) {
    const shade = c.createRadialGradient(width/2,height/2,0,width/2,height/2,Math.hypot(width,height)*0.52);
    shade.addColorStop(0,"#06092020");
    shade.addColorStop(1,"#03051798");
    c.fillStyle = shade;
    c.fillRect(0,0,width,height);
  }
  c.globalCompositeOperation = "lighter";
  const charge = unit(p/hit);
  c.save();
  c.translate(from.x,from.y+(from.height || 90)*0.4);
  c.scale(scale,scale*0.34);
  glow(c,0,0,138,color,0.68);
  halo(c,90-25*charge,p*3,color,tint,8);
  c.restore();

  for (const target of focus) {
    const flight = (p-0.1)/(hit-0.1);
    trail(c,from,target,flight,scale,color,tint,id);
    c.save();
    c.translate(target.x,target.y);
    const s = scale*(focus.length>1 ? 0.78 : 1);
    c.scale(target.x<from.x ? -s : s,s);
    const age = (p-hit)/(1-hit);
    if (age<0) {
      c.globalAlpha = unit(charge*charge*0.76);
      halo(c,110-52*charge,-p*3,tint,pearl,6);
    }
    if (age>=0) {
      c.globalAlpha = (1-age)**2;
      glow(c,0,0,146,color,0.7);
      glint(c,0,0,47*(1-age),pearl);
      c.globalAlpha = 0.84*(1-age);
      signature(c,id,age,p,color,tint,extra);
      const count = compact || speed>=4 ? 9 : 17;
      for (let i=0;i<count;i++) {
        const a = i*2.4;
        const distance = (44+ease(age)*(74+17*(i%4)));
        const x = Math.cos(a)*distance, y = Math.sin(a)*distance + 48*age*age;
        silk(c,x*0.68,y*0.68,x,y,0,3,i%2 ? tint : pearl);
      }
    }
    c.restore();
  }
  c.restore();
  // 题字避开顶部后备区，四倍速省略文字。
  if (!eff.secondary && speed < 4) {
    const size = Math.min(46,Math.max(24,Math.min(width,height)*0.078));
    calligraphy(c,name,color,width*0.5,Math.max(size, height*0.19),size,p/(hit+0.18));
  }
}

// 咆哮的追加段只在对应的伤害事件抵达后绘制。
export function drawTigerEcho(c, point, p, hitIndex, scale) {
  c.save();
  c.translate(point.x,point.y);
  c.scale(scale,scale);
  c.globalCompositeOperation = "lighter";
  c.globalAlpha = unit(1-p)*0.8;
  signature(c,"pao_xiao",p,p,hitIndex===3 ? "#ff5721" : gold,pearl,{hitIndex});
  c.restore();
}

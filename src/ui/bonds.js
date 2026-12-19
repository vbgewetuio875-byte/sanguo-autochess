import { icon } from "./icons.js";
import { getPortraitUrl } from "./portraits.js";
import { STATS } from "../core/training.js";

export function bondView(hero, ids, data, result, assist = []) {
  const helping = new Set((Array.isArray(assist) ? assist : []).filter(Boolean));
  const {bonds,stats,totals} = result;
  if (!bonds.length) return '<p class="bond-empty">四星、五星武将拥有缘分，三星武将也可为同阵武将激活缘分。</p>';
  const cards = bonds.map(b=>{
    const picture = !b.key ? '<i>缘</i>' : b.equipment ? icon({id:b.key})
      : `<img alt="" src="${getPortraitUrl(b.key) || "./assets/portraits/" + b.key + ".png"}">`;
    const state = !b.key ? "待实装" : b.active ? "已激活"
      : b.equipment ? "未穿戴" : !data.owned.includes(b.key) ? "未获得"
      : !ids.has(b.key) ? "未上阵" : helping.has(b.key) ? "助战中" : "本人未上阵";
    return `<div class="bond-card ${b.active?"lit":""}">${picture}
      <div><b>${b.title}</b><br>${b.equipment?"穿戴":"同阵"} · ${b.name}</div>
      <div>${STATS[b.stat]} +${b.percent}%<br><small>${state}</small></div></div>`;
  });
  return `<div class="bond-panel">
    <h2>${hero.name} · 缘分　<small>${bonds.filter(b=>b.active).length} / ${bonds.length}</small></h2>
    <div class="bond-totals">${Object.entries(STATS).map(([k,name])=>
      `<span>${name} <b>${stats[k]}</b> ${totals[k]?`<small>+${totals[k]}%</small>`:""}</span>`).join("")}</div>
    <div class="bond-grid">${cards.join("")}</div>
  </div>`;
}

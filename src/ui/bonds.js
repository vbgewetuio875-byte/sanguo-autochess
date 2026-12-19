import { icon } from "./icons.js";
import { getPortraitUrl } from "./portraits.js";
import { STATS } from "../core/training.js";
import { bondConditionText, bondMemberText } from "../core/bonds.js";

function bondPicture(bond) {
  if (bond.pending && bond.equipment) return "<i>缘</i>";
  if (bond.equipment) return bond.gear.key ? icon({ id: bond.gear.key }) : "<i>缘</i>";
  const first = bond.partners.find((partner) => partner.key);
  if (!first) return "<i>缘</i>";
  return `<img alt="" src="${getPortraitUrl(first.key) || "./assets/portraits/" + first.key + ".png"}">`;
}

function bondState(bond) {
  if (bond.pending) return "待实装";
  if (bond.active) return "已激活";
  return bond.equipment ? "未穿戴" : "未齐阵";
}

export function bondView(hero, ids, data, result, assist = []) {
  const { bonds, stats, totals } = result;
  if (!bonds.length) return '<p class="bond-empty">当前武将暂无缘分。</p>';
  const cards = bonds.map((bond) => {
    const members = bondMemberText(bond);
    return `<div class="bond-card ${bond.active ? "lit" : ""}">${bondPicture(bond)}
      <div><b>${bond.title}</b><br>${bondConditionText(bond)}<br><small>${members}</small></div>
      <div>${STATS[bond.stat]} +${bond.percent}%<br><small>${bondState(bond)}</small></div></div>`;
  });
  return `<div class="bond-panel">
    <h2>${hero.name} · 缘分　<small>${bonds.filter((bond) => bond.active).length} / ${bonds.length}</small></h2>
    <div class="bond-totals">${Object.entries(STATS).map(([key, name]) =>
      `<span>${name} <b>${stats[key]}</b> ${totals[key] ? `<small>+${totals[key]}%</small>` : ""}</span>`).join("")}</div>
    <div class="bond-grid">${cards.join("")}</div>
  </div>`;
}

export function atlasBondText(heroId, bonds) {
  if (!bonds.length) return "";
  return bonds.map((bond) => {
    const pending = bond.pending ? " · 待实装" : "";
    return `${bond.title}（${bond.equipment ? "穿戴" + bond.gear.name : bond.size + "人"}）${pending}`;
  }).join("；");
}

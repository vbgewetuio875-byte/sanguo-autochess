import { icon } from "./icons.js";
import { inventory, TYPES, MAX_GEAR, equipped, gearQuote, bonus } from "../core/equipment.js";
import { HERO_MAP } from "../core/heroes.js";
import { STATS } from "../core/training.js";

export function equipmentView(data, hero, selected) {
  const tabs = Object.entries(TYPES).map(([key, type]) => {
    const worn = equipped(data, hero.id, key);
    return `<button data-slot="${key}" aria-pressed="${key === selected}">
      ${type.name} · ${STATS[type.stat]} ${hero.stats[type.stat]}
      <small>${worn ? worn.name + " +" + bonus(worn, data.gear[worn.id].level) : "未装备"}</small>
    </button>`;
  });
  const type = TYPES[selected];
  const cards = inventory(data).filter(item => item.type === selected && data.gear[item.id]).map(item => {
    const { id, name, tier, quality } = item;
    const { owner, level } = data.gear[id];
    const { cost, silver, max, available } = gearQuote(data, id);
    const wearing = owner === hero.id;
    const label = wearing ? "卸下" : owner ? "从" + HERO_MAP[owner].name + "转入" : "装备";
    return `<article data-quality="${tier + 2}" class="gear-card ${wearing ? "worn" : ""}">
      <h3>${icon(item)}<b>${quality}</b> ${name} · #${item.serial}</h3>
      <small>Lv.${level} / ${MAX_GEAR} · ${owner ? HERO_MAP[owner].name : "闲置"}</small>
      <strong>${STATS[item.stat]} +${bonus(item, level)}${max ? "" : " → +" + bonus(item, level + 1)}</strong>
      ${item.effect ? `<em class="gear-effect">${item.effect}</em>` : ""}
      <button data-up="equip" data-item="${id}">${label}</button>
      <button data-up="enhance" data-item="${id}" ${available ? "" : "disabled"}>
        ${max ? "已满级" : (available ? "升级" : "不足") + " · " + silver + " 银两<br>" + type.material + " ×" + cost}
      </button>
    </article>`;
  });
  return `<div class="gear-slots">${tabs.join("")}</div>
    <div class="gear-stock"><span>${hero.name} · ${type.name}</span><span>${type.material} ×${data.materials[selected]}</span></div>
    <div class="gear-cards">${cards.join("") || "尚未获得此类装备"}</div>`;
}

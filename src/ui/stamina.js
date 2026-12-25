import { MAX_STAMINA, RECOVERY_MS, staminaAt } from "../core/stamina.js";
import { serverNow } from "../api/client.js";

export const meter = '<span class="stamina-meter" title="每两分钟恢复 1 点体力">体力 <strong></strong><time></time></span>';

export function updateMeter(root, data, now = serverNow()) {
  const {value,at} = staminaAt(data.stamina,now);
  const seconds = Math.ceil((at + RECOVERY_MS - now) / 1000);
  const clock = value === MAX_STAMINA ? "" :
    Math.floor(seconds/60) + ":" + String(seconds%60).padStart(2,"0");
  const bar = root.querySelector(".stamina-meter");
  const label = value + "/" + MAX_STAMINA;
  if (bar.firstElementChild.textContent !== label) bar.firstElementChild.textContent = label;
  bar.lastElementChild.textContent = clock;
}

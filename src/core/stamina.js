export const MAX_STAMINA = 200;
export const RECOVERY_MS = 120000;

// at 是最后一次整点恢复的时间。满体力不积攒额外恢复时间。
export function staminaAt(record, now) {
  const value = Number.isInteger(record?.value) ? Math.max(0,Math.min(MAX_STAMINA,record.value)) : MAX_STAMINA;
  const at = Number.isSafeInteger(record?.at) && record.at >= 0 ? record.at : now;
  const ticks = Math.floor(Math.max(0,now-at) / RECOVERY_MS);
  if (value + ticks >= MAX_STAMINA) return { value:MAX_STAMINA, at:now };
  return { value:value+ticks, at:at+ticks*RECOVERY_MS };
}

export function spendStamina(record, cost, now) {
  const current = staminaAt(record,now);
  if (current.value < cost) return null;
  return { ...current, value:current.value-cost, pending:cost };
}

export function finishStamina(record, won) {
  if (!record?.pending) return record;
  const {value,at,pending} = record;
  return { value:Math.min(MAX_STAMINA,value+(won ? 0 : pending)), at };
}

// 游戏不恢复未结束的对局。重新读档按退出处理，保留已扣的关卡次数。
export function loadStamina(record) {
  const saved = staminaAt(record,0);
  if (record?.pending === 5 || record?.pending === 10) {
    return finishStamina({ ...saved, pending:record.pending },false);
  }
  return saved;
}

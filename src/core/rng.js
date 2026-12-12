// 确定性伪随机数生成器（Mulberry32），严禁使用 Math.random() 或真实时间

export const MIN_SEED = 1;
export const MAX_SEED = 2147483647;
export const DEFAULT_SEED = 20261212;

export function isValidSeedInt(value) {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= MIN_SEED &&
    value <= MAX_SEED
  );
}

export function sanitizeSeed(value, fallback = DEFAULT_SEED) {
  if (typeof value === "number" && Number.isFinite(value)) {
    const floored = Math.floor(value);
    if (floored < MIN_SEED) return MIN_SEED;
    if (floored > MAX_SEED) return MAX_SEED;
    return floored;
  }
  if (typeof value === "string" && /^\s*\d+\s*$/.test(value)) {
    return sanitizeSeed(Number(value), fallback);
  }
  return fallback;
}

export function normalizeSeed(seed) {
  if (isValidSeedInt(seed)) {
    return seed;
  }
  if (typeof seed === "number" && Number.isFinite(seed)) {
    return sanitizeSeed(seed);
  }
  if (typeof seed === "string" && seed.length > 0) {
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i += 1) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const positive = (hash & MAX_SEED) || DEFAULT_SEED;
    return positive;
  }
  return DEFAULT_SEED;
}

export function createRng(seed = DEFAULT_SEED) {
  const normalized = normalizeSeed(seed);
  let state = normalized >>> 0;

  function next() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function roll(chance) {
    if (chance <= 0) return false;
    if (chance >= 1) return true;
    return next() < chance;
  }

  return {
    seed: normalized,
    next,
    roll
  };
}

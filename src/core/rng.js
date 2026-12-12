// 确定性伪随机数生成器（Mulberry32），严禁使用 Math.random() 或真实时间

export function normalizeSeed(seed) {
  if (typeof seed === "number" && Number.isFinite(seed)) {
    return (Math.floor(seed) >>> 0) || 1;
  }
  if (typeof seed === "string" && seed.length > 0) {
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i += 1) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) || 1;
  }
  return 20261212;
}

export function createRng(seed = 20261212) {
  const normalized = normalizeSeed(seed);
  let state = normalized;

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

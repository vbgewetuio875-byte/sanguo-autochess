// 每日任务与活跃宝箱系统（纯逻辑，零 DOM / Date / localStorage / Math.random 依赖）

export const MAX_DAILY_ACTIVITY = 100;
export const POINTS_PER_TASK = 20;

export const DAILY_TASKS = Object.freeze([
  Object.freeze({ id: "stage", title: "挑战关卡三次", target: 3, points: POINTS_PER_TASK, action: "story", actionLabel: "前往关卡" }),
  Object.freeze({ id: "recruit", title: "招募一次", target: 1, points: POINTS_PER_TASK, action: "recruit", actionLabel: "前往招募" }),
  Object.freeze({ id: "date", title: "约会一次", target: 1, points: POINTS_PER_TASK, action: "affection", actionLabel: "前往红颜阁" }),
  Object.freeze({ id: "hero_level", title: "强化武将等级", target: 1, points: POINTS_PER_TASK, action: "train", actionLabel: "前往养成" }),
  Object.freeze({ id: "skill_level", title: "强化技能等级", target: 1, points: POINTS_PER_TASK, action: "train", actionLabel: "前往养成" }),
  Object.freeze({ id: "gear_level", title: "强化装备等级", target: 1, points: POINTS_PER_TASK, action: "train", actionLabel: "前往强化" })
]);

export const DAILY_CHESTS = Object.freeze([
  Object.freeze({ threshold: 20, yuanbao: 5, label: "20 活跃宝箱" }),
  Object.freeze({ threshold: 40, yuanbao: 10, label: "40 活跃宝箱" }),
  Object.freeze({ threshold: 60, yuanbao: 15, label: "60 活跃宝箱" }),
  Object.freeze({ threshold: 80, yuanbao: 20, label: "80 活跃宝箱" }),
  Object.freeze({ threshold: 100, yuanbao: 50, label: "100 活跃宝箱" })
]);

const TASK_MAP = Object.freeze(Object.fromEntries(DAILY_TASKS.map((task) => [task.id, task])));
const CHEST_THRESHOLDS = Object.freeze(DAILY_CHESTS.map((chest) => chest.threshold));
const CHEST_MAP = Object.freeze(Object.fromEntries(DAILY_CHESTS.map((chest) => [chest.threshold, chest])));

export function validDay(day) {
  return typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day);
}

function emptyCounts() {
  return Object.fromEntries(DAILY_TASKS.map((task) => [task.id, 0]));
}

export function normalizeDaily(raw) {
  const day = validDay(raw?.day) ? raw.day : "";
  if (!day) return { day: "", counts: emptyCounts(), claimed: [] };
  const counts = emptyCounts();
  for (const task of DAILY_TASKS) {
    const value = raw?.counts?.[task.id];
    counts[task.id] = Number.isSafeInteger(value) && value >= 0 ? Math.min(task.target, value) : 0;
  }
  const seen = new Set(Array.isArray(raw?.claimed) ? raw.claimed : []);
  const claimed = CHEST_THRESHOLDS.filter((threshold) => seen.has(threshold));
  return { day, counts, claimed };
}

export function withDailyDay(daily, day) {
  const base = normalizeDaily(daily);
  if (!validDay(day) || !(day > base.day)) return base;
  return { day, counts: emptyCounts(), claimed: [] };
}

export function rollDailyDay(data, day) {
  const base = normalizeDaily(data?.daily);
  const rolled = withDailyDay(base, day);
  if (rolled.day === base.day) return { changed: false, daily: base, next: data };
  return { changed: true, daily: rolled, next: { ...data, daily: rolled } };
}

export function dailyState(data, day) {
  const current = withDailyDay(data?.daily, day);
  const tasks = DAILY_TASKS.map((task) => {
    const count = current.counts[task.id] || 0;
    return { ...task, count, done: count >= task.target };
  });
  const completedCount = tasks.filter((task) => task.done).length;
  const rawActivity = completedCount * POINTS_PER_TASK;
  const activity = Math.min(MAX_DAILY_ACTIVITY, rawActivity);
  const claimedSet = new Set(current.claimed);
  const chests = DAILY_CHESTS.map((chest) => {
    const unlocked = activity >= chest.threshold;
    const claimed = claimedSet.has(chest.threshold);
    return { ...chest, unlocked, claimed, ready: unlocked && !claimed };
  });
  const readyChests = chests.filter((chest) => chest.ready);
  const claimableCount = readyChests.length;
  const claimableYuanbao = readyChests.reduce((sum, chest) => sum + chest.yuanbao, 0);
  return {
    day: validDay(day) ? day : "",
    recordDay: current.day,
    tasks,
    completedCount,
    rawActivity,
    activity,
    maxActivity: MAX_DAILY_ACTIVITY,
    chests,
    claimableCount,
    claimableYuanbao,
    ready: Boolean(validDay(day) && claimableCount > 0)
  };
}

export function recordDailyTask(data, taskId, day, amount = 1) {
  const task = TASK_MAP[taskId];
  if (!data || !task || !validDay(day) || !Number.isInteger(amount) || amount < 1) return data;
  const current = withDailyDay(data.daily, day);
  const prevCount = current.counts[taskId] || 0;
  const nextCount = Math.min(task.target, prevCount + amount);
  if (current.day === data.daily?.day && nextCount === data.daily?.counts?.[taskId]) return data;
  return {
    ...data,
    daily: {
      ...current,
      counts: { ...current.counts, [taskId]: nextCount }
    }
  };
}

export function claimDailyChest(data, threshold, day) {
  const chest = CHEST_MAP[threshold];
  if (!data || !chest || !validDay(day)) return { ok: false, next: data, message: "暂无法领取该宝箱" };
  const current = withDailyDay(data.daily, day);
  const state = dailyState({ ...data, daily: current }, day);
  if (current.claimed.includes(chest.threshold)) {
    return { ok: false, next: data, message: "该活跃宝箱今日已领取" };
  }
  if (state.activity < chest.threshold) {
    return { ok: false, next: data, message: "活跃值达到 " + chest.threshold + " 可领取" };
  }
  const claimedSet = new Set(current.claimed);
  claimedSet.add(chest.threshold);
  const claimed = CHEST_THRESHOLDS.filter((value) => claimedSet.has(value));
  const balance = Number.isSafeInteger(data.yuanbao) && data.yuanbao >= 0 ? data.yuanbao : 0;
  return {
    ok: true,
    yuanbao: chest.yuanbao,
    threshold: chest.threshold,
    next: {
      ...data,
      yuanbao: balance + chest.yuanbao,
      daily: { ...current, claimed }
    },
    message: "已领取 " + chest.threshold + " 活跃宝箱 · 元宝 +" + chest.yuanbao
  };
}

export function claimAllDailyChests(data, day) {
  if (!data || !validDay(day)) return { ok: false, next: data, message: "暂无可领取的活跃宝箱" };
  const current = withDailyDay(data.daily, day);
  const state = dailyState({ ...data, daily: current }, day);
  const readyChests = state.chests.filter((chest) => chest.ready);
  if (!readyChests.length) return { ok: false, next: data, message: "暂无可领取的活跃宝箱" };
  const claimedSet = new Set(current.claimed);
  let total = 0;
  const thresholds = [];
  for (const chest of readyChests) {
    claimedSet.add(chest.threshold);
    total += chest.yuanbao;
    thresholds.push(chest.threshold);
  }
  const claimed = CHEST_THRESHOLDS.filter((value) => claimedSet.has(value));
  const balance = Number.isSafeInteger(data.yuanbao) && data.yuanbao >= 0 ? data.yuanbao : 0;
  return {
    ok: true,
    yuanbao: total,
    thresholds,
    next: {
      ...data,
      yuanbao: balance + total,
      daily: { ...current, claimed }
    },
    message: "已领取每日活跃宝箱 · 元宝 +" + total
  };
}

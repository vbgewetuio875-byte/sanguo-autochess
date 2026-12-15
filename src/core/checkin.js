import { BOSS } from "./stages.js";
import { GEAR, CAPACITY, addGear } from "./equipment.js";
import { HERO_MAP } from "./heroes.js";
import { SHARDS } from "./recruit.js";

export const DAYS = [
  { gold:900, label:"900 元宝" },
  { gear:["weapon2","armor2","mount2","pouch2"], label:"全套金装" },
  { hero:"huangfusong", label:"皇甫嵩" },
  { gold:900, label:"900 元宝" },
  { hero:"zhujun", label:"朱儁" },
  { gear:["weapon3_snake"], label:"丈八蛇矛" },
  { hero:"zhangfei", label:"张飞" }
];

export function normalizeCheckin(record) {
  if (!Number.isInteger(record?.count) || record.count < 1 || record.count > DAYS.length ||
      !/^\d{4}-\d{2}-\d{2}$/.test(record.last)) return { count:0, last:"" };
  return { count:record.count, last:record.last };
}

export function checkinState(data, day) {
  const {count,last} = normalizeCheckin(data.checkin);
  const unlocked = !!data.stages[BOSS]?.cleared;
  const done = count === DAYS.length;
  return { count, unlocked, done, ready:unlocked && !done && day > last };
}

export function claimDay(data, day) {
  const {count,ready} = checkinState(data,day);
  if (!ready) return { next:data, message:"暂无可领取的奖励" };
  const reward = DAYS[count];
  const next = { ...data, checkin:{ count:count+1, last:day } };
  let received = reward.label;
  if (reward.gold) next.yuanbao += reward.gold;
  if (reward.gear) {
    const missing = Object.keys(data.gear).length + reward.gear.length - CAPACITY;
    if (missing > 0) return { next:data, message:"请先清理 " + missing + " 个装备位，奖励已保留" };
    for (const id of reward.gear) next.gear = addGear(next.gear,id);
    next.discovered = [...new Set([...data.discovered,...reward.gear])];
    received = reward.gear.map(id => GEAR[id].name).join("、");
  }
  if (reward.hero) {
    const id = reward.hero;
    if (data.owned.includes(id)) {
      next.shards = { ...data.shards, [id]:data.shards[id]+SHARDS };
      received = HERO_MAP[id].name + "碎片 ×" + SHARDS;
    } else next.owned = [...data.owned,id];
  }
  return { next, message:"已获得 " + received };
}

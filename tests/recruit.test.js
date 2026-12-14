import { test, assert, assertEqual } from "./runner.js";
import { normalizeTraining, trainingMap } from "../src/core/training.js";
import { recruit, FREE_INTERVAL } from "../src/core/recruit.js";
import { HEROES } from "../src/core/heroes.js";

test("自选招募", "全将测试档保留，不能重复扣费", () => {
  const full = normalizeTraining();
  assertEqual(full.owned.length, HEROES.length);
  assert(recruit(full, "luzhi", "silver", 1) === full);
});

test("自选招募", "指定武将加入名单，余额不足或不在名单内不扣款", () => {
  const start = normalizeTraining({owned: [], yuanbao: 20});
  assert(recruit(start, "guanyu", "silver", 1) === start);
  assert(recruit(start, "guanyu", "yuanbao", 1) === start);
  const first = recruit(start, "yellowchief", "silver", 1);
  assertEqual(first.silver, 3500);
  const next = recruit(first, "luzhi", "yuanbao", 1);
  assertEqual(next.yuanbao, 0);
  assert(trainingMap(normalizeTraining(next)).luzhi);
});

test("自选招募", "免费自选间隔 24 小时，保存后保留", () => {
  const first = normalizeTraining(recruit(normalizeTraining({owned: []}), "guanyu", "free", 100));
  assertEqual(first.freeAt, 100 + FREE_INTERVAL);
  assert(recruit(first, "zhouyu", "free", first.freeAt - 1) === first);
  assert(recruit(first, "zhouyu", "free", first.freeAt).owned.includes("zhouyu"));
});

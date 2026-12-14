import { playerProgress, formationUnlocked } from "../src/core/player.js";
import { assert, assertEqual, test } from "./runner.js";
import { normalizeTraining } from "../src/core/training.js";
import { beginStage, PROLOGUE, remaining, settleBattle } from "../src/core/stages.js";

test("关卡", "首次胜利奖励元宝，重新读档后重复胜利只发普通奖励", () => {
  const d = beginStage(normalizeTraining(), PROLOGUE, "day1");
  const first = settleBattle(d, "player", PROLOGUE).next;
  assertEqual(first.yuanbao, 20);
  const second = settleBattle(beginStage(normalizeTraining(first), PROLOGUE, "day1"), "player", PROLOGUE).next;
  assertEqual(second.yuanbao, 20);
  assertEqual(second.silver, d.silver + 3000);
  assertEqual(second.materials.mount, d.materials.mount + 10);
  assertEqual(second.books, d.books + 8);
  assertEqual(second.scrolls, d.scrolls + 24);
  assertEqual(settleBattle(beginStage(second, "chapter-2", "day1"), "player", "chapter-2").next.yuanbao, 40);
});

test("关卡", "每天每关独立计次，第百次禁止，次日刷新", () => {
  let d = normalizeTraining();
  for (let i = 0; i < 99; i++) d = beginStage(d, PROLOGUE, "day1");
  d = normalizeTraining(d);
  assertEqual(remaining(d, PROLOGUE, "day1"), 0);
  assert(beginStage(d, PROLOGUE, "day1") === d);
  assertEqual(remaining(d, "chapter-2", "day1"), 99);
  assertEqual(remaining(d, PROLOGUE, "day2"), 99);
  assertEqual(remaining(beginStage(d, PROLOGUE, "day2"), PROLOGUE, "day2"), 98);
});

test("关卡", "失败和平局不发放奖励，自由战斗胜利无元宝", () => {
  const d = beginStage(normalizeTraining(), PROLOGUE, "day");
  for (const outcome of ["enemy", "draw"]) {
    assert(settleBattle(d, outcome, PROLOGUE).next === d);
    assert(settleBattle(d, outcome).next === d);
  }
  assertEqual(settleBattle(d, "player").next.yuanbao, 0);
});

test("关卡", "已通关旧档仅补偿一次，已有零余额保留", () => {
  const old = normalizeTraining({ prologueCleared: true });
  assertEqual(normalizeTraining(old).yuanbao, 20);
  assertEqual(normalizeTraining({ ...old, yuanbao: 0 }).yuanbao, 0);
});

test("玩家等级", "首通、重复胜利经验升档，败平及自由战斗不计", () => {
  const start = normalizeTraining();
  assertEqual(playerProgress(start).level, 1);
  for (const winner of ["enemy", "draw"]) assertEqual(settleBattle(start, winner, PROLOGUE).next.playerXP, 0);
  assertEqual(settleBattle(start, "player").next.playerXP, 0);
  const first = settleBattle(start, "player", PROLOGUE).next;
  assertEqual(first.playerXP, 50);
  const second = settleBattle(normalizeTraining(first), "player", PROLOGUE).next;
  assertEqual(playerProgress(second).level, 2);
});

test("玩家等级", "逐级核验全部主副将位，20级封顶，坏档回退", () => {
  let data = normalizeTraining({ playerXP: -100 });
  for (let i = 0; i <= 42; i++) {
    const level = Math.min(20, 1 + Math.floor(i / 2));
    const limits = playerProgress(data);
    assertEqual(limits.level, level);
    assertEqual(limits.deputies, Math.min(3, Math.floor(level / 5)));
    assertEqual(limits.reserves, level < 8 ? 0 : level < 13 ? 1 : level < 18 ? 2 : 3);
    data = normalizeTraining(settleBattle(data, "player", PROLOGUE).next);
  }
  assertEqual(data.playerXP, 1900);
  assertEqual(normalizeTraining({ playerXP: 1.5 }).playerXP, 0);
});

test("玩家等级", "后备与首发同样受副将限制", () => {
  const squad = { mainId: "luzhi", deputyIds: ["guanyu","guojia"] };
  assert(!formationUnlocked({ starters: [squad], reserves: [] }, {playerXP: 899}));
  assert(!formationUnlocked({ starters: [], reserves: [squad] }, {playerXP: 899}));
  assert(formationUnlocked({ starters: [], reserves: [squad] }, {playerXP: 900}));
  assert(!formationUnlocked({ starters: [], reserves: [{deputyIds:[]}] }, {playerXP:699}));
});

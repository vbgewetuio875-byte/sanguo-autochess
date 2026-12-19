import { ASSIST_LEVELS, MAX_LEVEL, playerProgress, formationUnlocked } from "../src/core/player.js";
import { assert, assertEqual, test } from "./runner.js";
import { normalizeTraining } from "../src/core/training.js";
import { beginStage, BOSS, ELITE, VANGUARD, BARRICADE, PROLOGUE, remaining, settleBattle } from "../src/core/stages.js";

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
  for (let i = 0; i < 99; i++) d = settleBattle(beginStage(d, PROLOGUE, "day1"), "enemy", PROLOGUE).next;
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
    const result = settleBattle(d, outcome, PROLOGUE).next;
    assertEqual(result.stamina.value,200);
    assertEqual(result.silver,d.silver);
    assertEqual(result.stages[PROLOGUE].attempts,1);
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

test("玩家等级", "逐级核验全部主副将位与助战位，60级封顶，坏档回退", () => {
  let data = normalizeTraining({ playerXP: -100 });
  for (let i = 0; i <= 120; i++) {
    const xp = Math.min((MAX_LEVEL - 1) * 100, i * 50);
    const level = 1 + Math.floor(xp / 100);
    const limits = playerProgress(data);
    assertEqual(limits.level, level);
    assertEqual(limits.deputies, Math.min(3, Math.floor(level / 5)));
    assertEqual(limits.reserves, level < 8 ? 0 : level < 13 ? 1 : level < 18 ? 2 : 3);
    assertEqual(limits.assists, ASSIST_LEVELS.filter(n => level >= n).length);
    assert(Number.isFinite(limits.level) && limits.level >= 1 && limits.level <= MAX_LEVEL);
    assert(!String(limits.label).includes("NaN"));
    data = normalizeTraining(settleBattle(data, "player", PROLOGUE).next);
  }
  assertEqual(MAX_LEVEL, 60);
  assertEqual(data.playerXP, 5900);
  assertEqual(playerProgress(data).level, 60);
  assert(playerProgress(data).label.includes("已满级"));
  assertEqual(normalizeTraining({ playerXP: 1.5 }).playerXP, 0);
  assertEqual(normalizeTraining({ playerXP: 99999 }).playerXP, 5900);
  assertEqual(playerProgress({ playerXP: 1900 }).level, 20);
});

test("玩家等级", "后备与首发同样受副将限制", () => {
  const squad = { mainId: "luzhi", deputyIds: ["guanyu","guojia"] };
  assert(!formationUnlocked({ starters: [squad], reserves: [] }, {playerXP: 899}));
  assert(!formationUnlocked({ starters: [], reserves: [squad] }, {playerXP: 899}));
  assert(formationUnlocked({ starters: [], reserves: [squad] }, {playerXP: 900}));
  assert(!formationUnlocked({ starters: [], reserves: [{deputyIds:[]}] }, {playerXP:699}));
});

test("精英关", "独立十次上限，旧档超限兼容，跨日刷新", () => {
  let d = normalizeTraining({ prologueCleared:true, stages:{
    "prologue-2":{cleared:true}, "prologue-3":{cleared:true}, [ELITE]:{cleared:true},
    [VANGUARD]:{cleared:true}
  } });
  for (let i=0; i<10; i++) d = normalizeTraining(beginStage(d, ELITE, "day"));
  assertEqual(remaining(d, ELITE, "day"), 0);
  assert(beginStage(d, ELITE, "day") === d);
  for (const key of [PROLOGUE,VANGUARD,BARRICADE]) assertEqual(remaining(d,key,"day"), 99);
  d.stages[ELITE].attempts = 65;
  assertEqual(remaining(normalizeTraining(d), ELITE, "day"), 0);
  assertEqual(remaining(d, ELITE, "tomorrow"), 10);
});

test("精英关", "首胜与重复胜利可掉落，铜银互斥，碎片独立，重复装备不覆盖", () => {
  const data = normalizeTraining({ gear:{weapon0:{level:8,owner:"luzhi"}}, owned:["luzhi"] });
  const rng = (...rolls) => ({next:() => rolls.shift()});
  const copper = settleBattle(data, "player", ELITE, rng(0.099,0,0.09));
  assertEqual(copper.next.materials.weapon, data.materials.weapon + 5);
  assertEqual(copper.next.gear["weapon0-2"].level, 1);
  assertEqual(copper.next.gear.weapon0.level, 8);
  assertEqual(copper.next.gear.weapon0.owner, "luzhi");
  assertEqual(copper.next.shards.yellowchief, 1);
  assertEqual(data.shards.yellowchief, 0);
  const silver = settleBattle(copper.next, "player", ELITE, rng(0.10,0.25,0.10));
  const saved = normalizeTraining(JSON.parse(JSON.stringify(silver.next)));
  assertEqual(saved.gear.armor1.level, 1);
  assertEqual(saved.shards.yellowchief, 1);
  assertEqual(saved.yuanbao, 20);
  assertEqual(settleBattle(saved,"player",ELITE,rng(0.109,0.25,0.8)).next.gear["armor1-2"].level, 1);
  assert(!settleBattle(saved,"player",ELITE,rng(0.11,0.10)).summary.includes("精英掉落"));
  const forbidden = {next:() => { throw Error("普通关和失败不得抽取"); }};
  settleBattle(saved,"enemy",ELITE,forbidden);
  settleBattle(saved,"player",VANGUARD,forbidden);
});

test("序章首领", "限次五次，首通一百元宝，重复胜利只发日常掉落", () => {
  const stages = Object.fromEntries(Array.from({length:6}, (_,i)=>["prologue-"+(i+1),{cleared:true}]));
  let d = normalizeTraining({ owned:["luzhi"], gear:{}, yuanbao:0, stages });
  const rng = (...values) => ({ next:() => values.shift() });
  for (let i=1; i<=5; i++) {
    d = beginStage(d,BOSS,"today");
    assertEqual(remaining(d,BOSS,"today"),5-i);
    if (i<5) d = settleBattle(d,"enemy",BOSS).next;
  }
  const afterLoss = settleBattle(d,"enemy",BOSS).next;
  assert(beginStage(afterLoss,BOSS,"today") === afterLoss);
  assertEqual(remaining(d,BOSS,"tomorrow"),5);
  assertEqual(settleBattle(d,"enemy",BOSS,rng(0)).next.stamina.value,d.stamina.value+5);
  const first = settleBattle(d,"player",BOSS,rng(0.29,0,0.29,0));
  assertEqual(first.next.yuanbao,100);
  assert(first.summary.includes("元宝 +100"));
  assertEqual(first.next.shards.yellowchief,1);
  assertEqual(first.next.gear.weapon0.level,1);
  const second = settleBattle(normalizeTraining(first.next),"player",BOSS,rng(0.30,0.5,0.30));
  assertEqual(second.next.yuanbao,100);
  assertEqual(second.next.gear.mount1.level,1);
  assertEqual(second.next.shards.yellowchief,1);
  assert(!settleBattle(d,"player",BOSS,rng(0.38,0.30)).summary.includes("首领掉落"));
});

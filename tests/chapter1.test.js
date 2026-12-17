import { test, assert, assertEqual, assertDeepEqual } from "./runner.js";
import {
  BOSS, CH1_ROUTE, CH1_ELITE_1, CH1_ELITE_2, CH1_BOSS,
  CH1_HARD_ROUTE, CH1_HARD_ELITE_1, CH1_HARD_ELITE_2, CH1_HARD_BOSS,
  nextStage, HARD_ROUTE, ROUTE, unlocked, beginStage, remaining, dailyLimit, settleBattle
} from "../src/core/stages.js";
import { chapterEncounter } from "../src/core/prologue.js";
import { normalizeTraining, trainedHero } from "../src/core/training.js";
import { createEmptyFormation } from "../src/core/rules.js";
import { getPortraitUrl } from "../src/ui/portraits.js";
import { showChapter1Story, hasChapter1Story } from "../src/ui/chapter1-story.js";

const prologueDone = () => normalizeTraining({
  gear: {}, owned: [], stages: { [BOSS]: { cleared: true } }
});
const roll = (...values) => ({ next: () => values.shift() ?? 0.9999 });

test("黄巾之乱", "通关序章首领后解锁第一章，九关逐关推进且不许跳关", () => {
  const locked = normalizeTraining({ prologueCleared: true });
  assert(!unlocked(locked, CH1_ROUTE[0]));
  assert(beginStage(locked, CH1_ROUTE[0], "day1") === locked);

  let data = prologueDone();
  assertEqual(CH1_ROUTE.length, 9);
  for (const [i, key] of CH1_ROUTE.entries()) {
    assert(unlocked(data, key));
    for (const later of CH1_ROUTE.slice(i + 1)) {
      assert(!unlocked(data, later));
      assert(beginStage(data, later, "day1") === data);
    }
    const started = beginStage(data, key, "day1");
    assertEqual(remaining(started, key, "day1"), dailyLimit(key) - 1);
    data = normalizeTraining(settleBattle(started, "player", key, roll()).next);
    assert(data.stages[key].cleared);
  }
  assertEqual(data.yuanbao, 8 * 20 + 100);
  for (const hardKey of CH1_HARD_ROUTE) assert(unlocked(data, hardKey));
});

test("黄巾之乱", "精英张梁与张宝限次十次并掉落对应碎片，首领张角三兄弟限次五次", () => {
  assertEqual(dailyLimit(CH1_ELITE_1), 10);
  assertEqual(dailyLimit(CH1_ELITE_2), 10);
  assertEqual(dailyLimit(CH1_BOSS), 5);

  const base = prologueDone();
  const winLiang = settleBattle(base, "player", CH1_ELITE_1, roll(0.09, 0, 0.09)).next;
  assertEqual(winLiang.shards.zhangliang, 1);
  assertEqual(winLiang.yuanbao, 20);

  const winBao = settleBattle(base, "player", CH1_ELITE_2, roll(0.105, 0, 0.09)).next;
  assertEqual(winBao.shards.zhangbao, 1);

  const winBoss = settleBattle(base, "player", CH1_BOSS, roll(0.29, 0, 0.29, 0.6)).next;
  assertEqual(winBoss.yuanbao, 100);
  assertEqual(winBoss.shards.zhangbao, 1);

  const ch1Cleared = normalizeTraining({
    gear: {}, owned: [], stages: { [BOSS]: { cleared: true }, [CH1_BOSS]: { cleared: true } }
  });
  const hardBoss = settleBattle(ch1Cleared, "player", CH1_HARD_BOSS, roll(0.29, 0, 0.015, 0.09)).next;
  assertEqual(hardBoss.yuanbao, 50);
  assertEqual(hardBoss.fragments.gold, 1);
  assertEqual(hardBoss.shards.zhangjiao, 1);
  const hardLiang = settleBattle(ch1Cleared, "player", CH1_HARD_ELITE_1, roll(0.99, 0.99, 0.25)).next;
  assertEqual(hardLiang.shards.zhangliang, 1);
  const hardBao = settleBattle(ch1Cleared, "player", CH1_HARD_ELITE_2, roll(0.99, 0.99, 0.25)).next;
  assertEqual(hardBao.shards.zhangbao, 1);
});

test("黄巾之乱", "九关敌军站位、头像与精英张梁/张宝、首领张角三兄弟齐聚核验", () => {
  const team = createEmptyFormation();
  const ids = ["zhangfei", "huangfusong", "zhujun"];
  ids.forEach((id, i) => { team.starters[i].mainId = id; });
  const heroMap = Object.fromEntries(ids.map(id => [id, trainedHero(id, { level: 42, skill: 8 })]));

  for (const key of [...CH1_ROUTE, ...CH1_HARD_ROUTE]) {
    const battle = chapterEncounter(key, heroMap, team);
    const enemies = battle.events[0].units.filter(u => u.side === "enemy");
    assertEqual(enemies.length, 3);
    assertEqual(new Set(enemies.map(u => u.heroId)).size, 3);
    for (const enemy of enemies) {
      assert(Boolean(getPortraitUrl(enemy.heroId)), key + " 缺少头像: " + enemy.heroId);
    }
  }

  const elite1 = chapterEncounter(CH1_ELITE_1, heroMap, team).events[0].units.filter(u => u.side === "enemy");
  assertEqual(elite1[1].heroId, "zhangliang");
  const elite2 = chapterEncounter(CH1_ELITE_2, heroMap, team).events[0].units.filter(u => u.side === "enemy");
  assertEqual(elite2[1].heroId, "zhangbao");
  const boss = chapterEncounter(CH1_BOSS, heroMap, team).events[0].units.filter(u => u.side === "enemy");
  assertDeepEqual(boss.map(u => [u.slotIndex, u.heroId]), [[0, "zhangliang"], [1, "zhangjiao"], [2, "zhangbao"]]);
});

test("黄巾之乱", "剧情弹窗覆盖开章、双精英、首领与尾声，含张角非反贼与刘宏驾崩伏笔", () => {
  for (const key of [CH1_ROUTE[0], CH1_ELITE_1, CH1_ELITE_2, CH1_BOSS, "yellow-9-end"]) {
    assert(hasChapter1Story(key));
  }
  let finished = 0;
  showChapter1Story("yellow-9-end", "云舒", () => { finished += 1; });
  const d = document.querySelector("dialog.story.finale[open]");
  assert(Boolean(d));
  const texts = [];
  try {
    for (let i = 0; i < 30 && d.open; i++) {
      texts.push(d.querySelector("b").textContent + ":" + d.querySelector("p").textContent);
      d.querySelector("[data-next]").click();
    }
  } finally {
    if (d.open) d.close();
  }
  assertEqual(finished, 1);
  const full = texts.join("\n");
  assert(full.includes("云舒:"));
  assert(full.includes("并不是我"));
  assert(full.includes("逆命者"));
  assert(full.includes("刘宏"));
  assert(full.includes("驾崩"));
});

test("战后导航","普通与困难独立前进，跨章需解锁，末关不循环",()=>{
  const data=prologueDone();
  assertEqual(nextStage(data,BOSS),CH1_ROUTE[0]);
  assertEqual(nextStage(data,CH1_ROUTE[0]),null);
  data.stages[HARD_ROUTE[1]]={cleared:true};
  assertEqual(nextStage(data,HARD_ROUTE[1]),null);
  for(const route of [[...ROUTE,...CH1_ROUTE],[...HARD_ROUTE,...CH1_HARD_ROUTE]]) {
    route.forEach((key,i)=>{
      data.stages[key]={cleared:true};
      assertEqual(nextStage(data,key),route[i+1] || null);
    });
  }
});

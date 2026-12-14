import { ROUTE, unlocked, beginStage, settleBattle } from "../src/core/stages.js";
import { createEmptyFormation } from "../src/core/rules.js";
import { createPlaybackController } from "../src/ui/playback.js";
import { showPrologue } from "../src/ui/prologue.js";
import { test, assertEqual, assert, assertDeepEqual } from "./runner.js";
import { chapterEncounter, withStrategist, MAGE, firstEncounter } from "../src/core/prologue.js";
import { normalizeTraining, trainingMap, trainLuzhi, prepareElite } from "../src/core/training.js";
import { getPortraitUrl } from "../src/ui/portraits.js";

test("序章", "诸葛亮单独迎战两名独立黄巾兵", () => {
  const { units, reserves } = firstEncounter().events[0];
  assertDeepEqual(units.map(u => u.heroId), ["zhugeliang", "yellow_a", "yellow_b"]);
  assertEqual(new Set(units.map(u => u.id)).size, 3);
  assertEqual(reserves.player.length + reserves.enemy.length, 0);
  for (const u of units.slice(1)) {
    assertEqual(u.side, "enemy");
    assertEqual(u.stars, 2);
    assertEqual(u.skills.attack.name, "猛击");
    assertEqual(getPortraitUrl(u.heroId), "./assets/story/yellow.png");
  }
});

test("初临三国", "第七关张曼成居中，统领和力士护阵，首领使用黄天令", () => {
  const team = createEmptyFormation();
  team.starters[0].mainId = "luzhi";
  team.starters[1].mainId = "yellowchief";
  const data = normalizeTraining({owned:["luzhi","yellowchief"],
    ranks:{luzhi:{level:38,skill:7},yellowchief:{level:20}},
    gear:Object.fromEntries(["weapon","armor","pouch","mount"].map(type=>[type+"0",{level:8,owner:"luzhi"}]))});
  const battle = chapterEncounter(ROUTE[6],trainingMap(data),team);
  const allies = battle.events[0].units.filter(u=>u.side==="player");
  assertDeepEqual(allies.map(u=>u.heroId),["zhugeliang","luzhi","yellowchief"]);
  assertEqual(team.starters[0].mainId,"luzhi");
  assert(!data.owned.includes("zhugeliang"));
  const enemies = battle.events[0].units.filter(u=>u.side==="enemy");
  assertDeepEqual(enemies.map(u=>[u.slotIndex,u.name]),[[0,"黄巾统领"],[1,"张曼成"],[2,"黄巾力士"]]);
  assertEqual(enemies[1].stars,4);
  assert(battle.events.some(e=>e.skillId==="huang_tian_ling"));
  assertEqual(battle.winner,"player");
});

test("序章", "初始等级可胜，双方可发动攻击技", () => {
  const { winner, events } = firstEncounter();
  assertEqual(winner, "player");
  for (const id of ["rush", "huo_ji"]) {
    assert(events.some(e => e.type === "skill_trigger" && e.skillId === id));
  }
  assert(events.filter(e => e.skillId === "rush").every(e => e.totalHits === 1));
});

test("序章", "通关记录保留，等级影响我方且不改变敌军", () => {
  const data = normalizeTraining({ prologueCleared: true, ranks: { zhugeliang: { level: 60, skill: 10 } } });
  assert(data.prologueCleared);
  assert(!normalizeTraining({}).prologueCleared);
  const result = firstEncounter(trainingMap(data));
  assertEqual(result.winner, "player");
  assertEqual(result.events[0].units[0].maxHp, 850 + 59 * 36);
  assertEqual(result.events[0].units[1].maxHp, 270);
});

test("序章", "读完或跳过直接开战，次数耗尽时不启动", () => {
  let starts = 0;
  for (const mode of ["read", "skip", "limit"]) {
    showPrologue(() => starts++, false, () => mode === "limit" ? 0 : 1, "云舒");
    const d = document.querySelector("dialog.story[open]");
    try {
      if (mode === "read") {
        for (let i = 0; i < 30 && d.open; i++) {
          assert(!d.querySelector("[data-place]"));
          d.querySelector("[data-next]").click();
        }
      } else d.querySelector("[data-skip]").click();
      assertEqual(d.open, mode === "limit");
      assertEqual(starts, mode === "read" ? 1 : 2);
    } finally { d.close(); }
  }
});

test("战斗操作", "设置暂停、取消恢复、确认只判负一次，新战斗恢复一倍速", () => {
  const controlsEl = document.createElement("div");
  document.body.append(controlsEl);
  let exits = 0;
  const pb = createPlaybackController({
    controlsEl, logEl: document.createElement("div"), battlefieldView: { applyEvent() {} },
    isPageHidden: () => false, onForfeit: () => exits++
  });
  const click = action => controlsEl.querySelector('[data-pb="' + action + '"]').click();
  try {
    pb.loadBattle(firstEncounter());
    click("speed");
    click("settings");
    assertEqual(pb.getState().status, "paused");
    click("exit");
    click("close");
    assertEqual(pb.getState().status, "playing");
    assertEqual(exits, 0);
    click("settings");
    click("exit");
    click("confirm");
    click("confirm");
    assertEqual(exits, 1);
    assertEqual(pb.getState().status, "idle");
    pb.loadBattle(firstEncounter());
    assertEqual(pb.getState().speed, 1);
  } finally {
    pb.stop();
    controlsEl.remove();
  }
});

test("初临三国", "未胜不能跳关，各关独立结算且重新载入仍解锁", () => {
  let data = normalizeTraining();
  for (const [i, key] of ROUTE.entries()) {
    assert(unlocked(data, key));
    for (const later of ROUTE.slice(i + 1)) {
      assert(!unlocked(data, later));
      assert(beginStage(data, later, "day") === data);
    }
    const started = beginStage(data, key, "day");
    const loss = settleBattle(started, "enemy", key).next;
    assert(!loss.stages[key].cleared);
    if (ROUTE[i+1]) assert(!unlocked(loss, ROUTE[i+1]));
    data = normalizeTraining(settleBattle(started, "player", key).next);
    assertEqual(data.yuanbao, i === 6 ? 220 : 20 * (i + 1));
  }
});

test("初临三国", "符火按智力结算，精英关黄巾统领居中", () => {
  const team = createEmptyFormation();
  team.starters[0].mainId = "luzhi";
  const map = trainingMap(normalizeTraining({ owned:["luzhi"], gear:{} }));
  const battle = chapterEncounter(ROUTE[2], map, team);
  const enemies = result => result.events[0].units.filter(u => u.side === "enemy");
  assertDeepEqual(enemies(battle).map(u => u.heroId), ["yellow_a", MAGE.id]);
  assertEqual(enemies(battle)[1].stars, 2);
  assertEqual(getPortraitUrl(MAGE.id), "./assets/story/mage.png");
  const hit = battle.events.find(e => e.type === "damage" && e.skillName === "符火");
  assertEqual(hit.powerType, "intellect");
  assertEqual(hit.rawDamage, 78);
  const elite = chapterEncounter(ROUTE[3], map, team);
  assertDeepEqual(enemies(elite).map(u => [u.slotIndex, u.name]), [[0,"黄巾兵甲"],[1,"黄巾统领"],[2,"黄巾术士"]]);
});

test("初临三国", "第二关首胜后一次用完经验卷，升级后卢植单人可胜第三关", () => {
  const first = settleBattle(beginStage(normalizeTraining(), ROUTE[0], "day"), "player", ROUTE[0]).next;
  const start = beginStage({ ...first, owned:["luzhi"], guide:null }, ROUTE[1], "day");
  assertEqual(settleBattle(start, "enemy", ROUTE[1]).next.guide, null);
  const win = normalizeTraining(settleBattle(start, "player", ROUTE[1]).next);
  assertEqual(win.guide, "train");
  assertEqual(win.scrolls, 54);
  const trained = normalizeTraining(trainLuzhi(win));
  assertEqual(trained.guide, "third");
  assertEqual(trained.ranks.luzhi.level, 29);
  assertEqual(trained.scrolls, 0);
  assertEqual(trained.silver, win.silver - 4060);
  assertEqual(trained.books, win.books);
  assertEqual(trained.yuanbao, win.yuanbao);
  assert(trainLuzhi(trained) === trained);
  const replay = settleBattle({ ...trained, guide:null }, "player", ROUTE[1]);
  assertEqual(replay.next.guide, null);
  const team = createEmptyFormation();
  team.starters[0].mainId = "luzhi";
  const battle = chapterEncounter(ROUTE[2], trainingMap(trained), team);
  assertEqual(battle.winner, "player");
  assertDeepEqual(battle.events[0].units.filter(u => u.side === "enemy").map(u => u.maxHp), [360,310]);
});

test("黄巾统领", "第三关首胜赠装，整备可读档且费用准确，第四关空装败、备战胜", () => {
  const start = normalizeTraining({ owned:["luzhi"], gear:{}, ranks:{ luzhi:{ level:29 } },
    stages:{ "prologue-1":{cleared:true}, "prologue-2":{cleared:true} },
    silver:3940, books:20 });
  const third = beginStage(start, ROUTE[2], "day");
  assertEqual(Object.keys(settleBattle(third, "enemy", ROUTE[2]).next.gear).length, 0);
  const won = settleBattle(third, "player", ROUTE[2]).next;
  assertEqual(won.guide, "oath");
  assertEqual(Object.keys(won.gear).length, 4);
  const team = createEmptyFormation();
  team.starters[0].mainId = "luzhi";
  const fight = data => chapterEncounter(ROUTE[3], trainingMap(data), team);
  assertEqual(fight(won).winner, "enemy");
  const wear = normalizeTraining(prepareElite({ ...won, guide:"wear" }));
  assertEqual(wear.guide, "forge");
  const forge = normalizeTraining(prepareElite(wear));
  assertEqual(forge.guide, "study");
  for (const type of ["weapon", "armor", "mount", "pouch"]) {
    assertDeepEqual(forge.gear[type + "0"], {level:8,owner:"luzhi"});
    assertEqual(won.materials[type] - forge.materials[type], 9);
  }
  const ready = normalizeTraining(prepareElite(forge));
  assertEqual(ready.guide, "fourth");
  assertEqual(ready.ranks.luzhi.skill, 7);
  assertEqual(ready.books, 3);
  assertEqual(ready.silver, 1100);
  assert(prepareElite(ready) === ready);
  assertEqual(fight(ready).winner, "player");
  const repeat = settleBattle({ ...ready, guide:null }, "player", ROUTE[2]).next;
  assertEqual(repeat.guide, null);
  assertDeepEqual(repeat.gear, ready.gear);
});

test("黄巾统领", "旧档补齐铜装，保留已有强化等级与其他武将的穿戴", () => {
  const saved = normalizeTraining({ owned:["luzhi","guanyu"], stages:{"prologue-3":{cleared:true}},
    gear:{weapon0:{level:15,owner:"guanyu"},armor0:{level:17,owner:"luzhi"}} });
  assertEqual(saved.guide, "oath");
  assertEqual(Object.keys(saved.gear).length, 4);
  const forged = prepareElite(prepareElite({ ...saved, guide:"wear" }));
  assertDeepEqual(forged.gear.weapon0, saved.gear.weapon0);
  assertDeepEqual(forged.gear.armor0, saved.gear.armor0);
});

test("初临三国", "五六关二星力士独立站位与难度", () => {
  const team = createEmptyFormation();
  team.starters[0].mainId = "luzhi";
  for (const [i,level] of [[4,32],[5,38]]) {
    const data = normalizeTraining({owned:["luzhi"], ranks:{luzhi:{level,skill:7}},
      gear:Object.fromEntries(["weapon","armor","pouch","mount"].map(type=>[type+"0",{level:8,owner:"luzhi"}]))});
    const battle = chapterEncounter(ROUTE[i], trainingMap(data), team);
    const enemies = battle.events[0].units.filter(u=>u.side==="enemy");
    const strong = enemies.filter(u=>u.name==="黄巾力士");
    assertEqual(strong.length,i-3);
    assertEqual(new Set(enemies.map(u=>u.heroId)).size,3);
    for (const unit of strong) {
      assertEqual(unit.stars,2);
      assertEqual(unit.skills.attack.name,"撼地");
      assertEqual(getPortraitUrl(unit.heroId),"./assets/story/strong.png");
    }
    assertEqual(battle.winner,"player");
  }
});

test("序章首领", "助战兼容原主将、副将、满编后备，原编队不变", () => {
  const squad = mainId => ({mainId,deputyIds:[]});
  const team = { starters:["luzhi","guanyu","zhangfei"].map(squad),
    reserves:["zhouyu","guojia","caocao"].map(squad) };
  const ids = f => [...f.starters,...f.reserves].map(s=>s.mainId);
  assertDeepEqual(ids(withStrategist(team)),["zhugeliang","luzhi","guanyu","zhangfei","zhouyu","guojia"]);
  assertEqual(team.reserves[2].mainId,"caocao");
  team.starters[0].deputyIds.push("zhugeliang");
  assertDeepEqual(withStrategist(team).starters[1].deputyIds,[]);
  assertDeepEqual(team.starters[0].deputyIds,["zhugeliang"]);
  team.starters[0].deputyIds = [];
  team.reserves[1] = {mainId:"zhugeliang",deputyIds:["liubei"]};
  const next = withStrategist(team);
  assertDeepEqual(next.starters[0],team.reserves[1]);
  assertEqual(ids(next).filter(id=>id==="zhugeliang").length,1);
  assertEqual(next.reserves[2].mainId,"caocao");
});

import { test, assert, assertEqual, assertDeepEqual } from "./runner.js";
import {
  DAILY_CHESTS,
  DAILY_TASKS,
  MAX_DAILY_ACTIVITY,
  claimAllDailyChests,
  claimDailyChest,
  dailyState,
  normalizeDaily,
  recordDailyTask,
  rollDailyDay
} from "../src/core/daily.js";
import { normalizeTraining } from "../src/core/training.js";
import { beginStage, settleBattle, PROLOGUE } from "../src/core/stages.js";
import { completeDate, pickDateStory, bestChoicesFor } from "../src/core/affection.js";
import {
  EUNUCH_ATTENDANT,
  HAN_GUARD,
  PALACE_GUARD,
  TWO_STAR_UNITS,
  resolveTwoStarUnit
} from "../src/core/prologue.js";
import { HEROES, HERO_MAP } from "../src/core/heroes.js";
import { runBattle } from "../src/core/battle.js";
import { createEmptyFormation } from "../src/core/rules.js";
import { profiles } from "../src/storage/profiles.js";
import { TRAINING_KEY, loadTraining, saveTraining } from "../src/storage/training.js";
import { getPortraitUrl, renderPortraitMarkup } from "../src/ui/portraits.js";
import { createHome } from "../src/ui/home.js";

function memory() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  };
}

function twoStarFormation(ids) {
  const formation = createEmptyFormation();
  ids.forEach((id, i) => { formation.starters[i].mainId = id; });
  return formation;
}

test("二星武将", "汉军侍卫、皇宫守卫、常侍侍从独立配置，不混入可招募武将池", () => {
  const newUnits = [HAN_GUARD, PALACE_GUARD, EUNUCH_ATTENDANT];
  assertDeepEqual(newUnits.map(u => u.name), ["汉军侍卫", "皇宫守卫", "常侍侍从"]);
  for (const unit of newUnits) {
    assertEqual(unit.stars, 2);
    assertEqual(unit.faction, "群");
    assert(!HEROES.some(h => h.id === unit.id), unit.id + " 不应加入可招募 HEROES");
    assert(!HERO_MAP[unit.id], unit.id + " 不应进入 HERO_MAP");
    assert(TWO_STAR_UNITS.some(u => u.id === unit.id));
    assertEqual(resolveTwoStarUnit(unit.id)?.id, unit.id);
    assertEqual(resolveTwoStarUnit(unit.id + "_b")?.id, unit.id);
  }
  assertEqual(getPortraitUrl("han_guard", "./"), "./assets/story/hanguard.png");
  assertEqual(getPortraitUrl("han_guard_b", "./"), "./assets/story/hanguard.png");
  assertEqual(getPortraitUrl("palace_guard", "./"), "./assets/story/palaceguard.png");
  assertEqual(getPortraitUrl("palace_guard_b", "./"), "./assets/story/palaceguard.png");
  assertEqual(getPortraitUrl("eunuch_attendant", "./"), "./assets/story/attendant.png");
  assertEqual(getPortraitUrl("eunuch_attendant_b", "./"), "./assets/story/attendant.png");

  for (const unit of [HAN_GUARD, PALACE_GUARD, EUNUCH_ATTENDANT]) {
    const html = renderPortraitMarkup({ heroId: unit.id, name: unit.name, emblem: unit.emblem, color: unit.color });
    assert(html.includes('data-quality="2"'), unit.id + " 应渲染二星铜框");
    assert(html.includes(getPortraitUrl(unit.id, "./")));
  }
});

test("二星武将", "三名新二星单位可参与 3v3 战斗，识别为男性并触发各自专属技能", () => {
  const playerMap = {
    han_guard: { ...HAN_GUARD, stats: { ...HAN_GUARD.stats, troops: 900 }, skill: { ...HAN_GUARD.skill, chance: 1 } },
    palace_guard: { ...PALACE_GUARD, stats: { ...PALACE_GUARD.stats, troops: 900 }, skill: { ...PALACE_GUARD.skill, chance: 1 } },
    eunuch_attendant: { ...EUNUCH_ATTENDANT, stats: { ...EUNUCH_ATTENDANT.stats, troops: 900 }, skill: { ...EUNUCH_ATTENDANT.skill, chance: 1 } }
  };
  const enemyMap = {
    han_guard_b: { ...HAN_GUARD, id: "han_guard_b", stats: { ...HAN_GUARD.stats, troops: 900 }, skill: { ...HAN_GUARD.skill, chance: 0 } },
    palace_guard_b: { ...PALACE_GUARD, id: "palace_guard_b", stats: { ...PALACE_GUARD.stats, troops: 900 }, skill: { ...PALACE_GUARD.skill, chance: 0 } },
    eunuch_attendant_b: { ...EUNUCH_ATTENDANT, id: "eunuch_attendant_b", stats: { ...EUNUCH_ATTENDANT.stats, troops: 900 }, skill: { ...EUNUCH_ATTENDANT.skill, chance: 0 } }
  };
  const result = runBattle({
    heroMap: playerMap,
    enemyHeroMap: enemyMap,
    playerFormation: twoStarFormation(["han_guard", "palace_guard", "eunuch_attendant"]),
    enemyFormation: twoStarFormation(["han_guard_b", "palace_guard_b", "eunuch_attendant_b"]),
    seed: 20261220
  });
  const triggered = new Set(result.events.filter(e => e.type === "skill_trigger").map(e => e.skillId));
  assert(triggered.has("han_halberd"), "汉军侍卫应触发挺戟");
  assert(triggered.has("palace_ward"), "皇宫守卫应触发禁卫反击");
  assert(triggered.has("sly_whisper"), "常侍侍从应触发谗言减伤");
  assert(result.events.some(e => e.type === "status_apply" && e.field === "nextDealPenalty" && e.skillName === "谗言"));

  const playerUnits = result.finalUnits.filter(u => u.side === "player");
  assertEqual(playerUnits.length, 3);

  // 通过貂蝉离间（五阶以下仅锁定男性敌将，需至少 2 名男性存活）验证三名二星单位均为男性
  const diaochanMap = {
    diaochan: { ...HERO_MAP.diaochan, stats: { ...HERO_MAP.diaochan.stats, command: 999 }, skill: { ...HERO_MAP.diaochan.skill, chance: 1 } }
  };
  for (const pair of [["han_guard_b", "palace_guard_b"], ["han_guard_b", "eunuch_attendant_b"]]) {
    const duel = runBattle({
      heroMap: diaochanMap,
      enemyHeroMap: enemyMap,
      playerFormation: twoStarFormation(["diaochan"]),
      enemyFormation: twoStarFormation(pair),
      seed: 20261221
    });
    assert(duel.events.some(e => e.type === "skill_trigger" && e.skillId === "li_jian"), pair.join("+") + " 应可被貂蝉离间锁定（标记为男性）");
  }
});

test("二星武将", "三张二星立绘资产真实解码为 512×512 透明底 PNG", async () => {
  const assets = [
    ["han_guard", "../assets/story/hanguard.png"],
    ["palace_guard", "../assets/story/palaceguard.png"],
    ["eunuch_attendant", "../assets/story/attendant.png"]
  ];
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  for (const [id, url] of assets) {
    const resp = await fetch(url);
    assert(resp.ok, id + " 立绘请求失败: " + resp.status);
    const blob = await resp.blob();
    const img = new Image();
    const objUrl = URL.createObjectURL(blob);
    try {
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = () => reject(new Error(id + " 解码失败"));
        img.src = objUrl;
      });
      assertEqual(img.naturalWidth, 512, id + " 宽度应为 512");
      assertEqual(img.naturalHeight, 512, id + " 高度应为 512");
      canvas.width = 512;
      canvas.height = 512;
      ctx.clearRect(0, 0, 512, 512);
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, 512, 512).data;
      const corners = [0, (511) * 4, (511 * 512) * 4, (512 * 512 - 1) * 4];
      for (const offset of corners) {
        assertEqual(data[offset + 3], 0, id + " 四角像素必须完全透明");
      }
      let transparentPx = 0;
      let opaquePx = 0;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] === 0) transparentPx += 1;
        else if (data[i] > 200) opaquePx += 1;
      }
      assert(transparentPx > 10000, id + " 透明像素过少: " + transparentPx);
      assert(opaquePx > 10000, id + " 主体不透明像素过少: " + opaquePx);
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  }
});

test("每日任务", "6 项任务与 5 档活跃宝箱规则完整，上限 100 点且合计 100 元宝", () => {
  assertDeepEqual(DAILY_TASKS.map(t => t.title), [
    "挑战关卡三次",
    "招募一次",
    "约会一次",
    "强化武将等级",
    "强化技能等级",
    "强化装备等级"
  ]);
  assertDeepEqual(DAILY_TASKS.map(t => t.target), [3, 1, 1, 1, 1, 1]);
  assertDeepEqual(DAILY_CHESTS.map(c => [c.threshold, c.yuanbao]), [
    [20, 5],
    [40, 10],
    [60, 15],
    [80, 20],
    [100, 50]
  ]);
  assertEqual(MAX_DAILY_ACTIVITY, 100);
  assertEqual(DAILY_CHESTS.reduce((sum, c) => sum + c.yuanbao, 0), 100);

  const day = "2026-12-20";
  let data = normalizeTraining({ owned: ["diaochan"], yuanbao: 0 });
  assertEqual(dailyState(data, day).activity, 0);
  assertEqual(dailyState(data, day).ready, false);

  data = settleBattle(beginStage(data, PROLOGUE, day), "player", PROLOGUE).next;
  data = settleBattle(beginStage(data, PROLOGUE, day), "player", PROLOGUE).next;
  assertEqual(dailyState(data, day).activity, 0, "挑战 2 次不应完成三次任务");
  data = settleBattle(beginStage(data, PROLOGUE, day), "player", PROLOGUE).next;
  assertEqual(dailyState(data, day).tasks.find(t => t.id === "stage").count, 3);
  assertEqual(dailyState(data, day).activity, 20);
  assertEqual(dailyState(data, day).ready, true);

  const story = pickDateStory(data.affection, "diaochan");
  const dated = completeDate(data, "diaochan", bestChoicesFor(story), day, story.id);
  assert(dated.ok);
  data = dated.next;
  assertEqual(dailyState(data, day).activity, 40);

  data = recordDailyTask(data, "recruit", day);
  data = recordDailyTask(data, "hero_level", day);
  data = recordDailyTask(data, "skill_level", day);
  assertEqual(dailyState(data, day).activity, 100);
  data = recordDailyTask(data, "gear_level", day);
  const full = dailyState(data, day);
  assertEqual(full.completedCount, 6);
  assertEqual(full.rawActivity, 120);
  assertEqual(full.activity, 100, "活跃值每日上限必须封顶 100");
  assertEqual(full.claimableCount, 5);
  assertEqual(full.claimableYuanbao, 100);
});

test("每日任务", "单领与一键领取准确发放元宝、防重复领取，且 0 点跨日重置", () => {
  const day = "2026-12-20";
  let data = normalizeTraining({ yuanbao: 10 });
  data = recordDailyTask(data, "recruit", day);
  assertEqual(dailyState(data, day).activity, 20);

  const locked = claimDailyChest(data, 40, day);
  assert(!locked.ok);
  assertEqual(data.yuanbao, 10);

  const first = claimDailyChest(data, 20, day);
  assert(first.ok);
  assertEqual(first.next.yuanbao, 15);
  assertEqual(dailyState(first.next, day).ready, false);

  const dup = claimDailyChest(first.next, 20, day);
  assert(!dup.ok);
  assertEqual(dup.next.yuanbao, 15);

  data = first.next;
  data = recordDailyTask(data, "hero_level", day);
  data = recordDailyTask(data, "skill_level", day);
  data = recordDailyTask(data, "gear_level", day);
  data = recordDailyTask(data, "date", day);
  const rest = claimAllDailyChests(data, day);
  assert(rest.ok);
  assertEqual(rest.yuanbao, 95);
  assertEqual(rest.next.yuanbao, 110);
  assertEqual(dailyState(rest.next, day).ready, false);
  assert(!claimAllDailyChests(rest.next, day).ok);

  // 时间回退不应重开已领取宝箱
  const backward = dailyState(rest.next, "2026-12-19");
  assertEqual(backward.activity, 100);
  assertEqual(backward.claimableCount, 0);

  // 次日 00:00 自动重置
  const nextDay = "2026-12-21";
  const refreshed = dailyState(rest.next, nextDay);
  assertEqual(refreshed.activity, 0);
  assertEqual(refreshed.completedCount, 0);
  assert(refreshed.chests.every(c => !c.claimed && !c.ready && !c.unlocked));
  const rolled = rollDailyDay(rest.next, nextDay);
  assert(rolled.changed);
  assertEqual(rolled.next.daily.day, nextDay);
  assertEqual(rolled.next.daily.claimed.length, 0);
});

test("每日任务", "本地存档与 JSON 导入导出保留每日任务进度及已领宝箱", () => {
  const day = "2026-12-20";
  const store = memory();
  const saves = profiles(store);
  const slot = saves.create(0, "青岚");
  const storage = saves.open(0, slot.id);
  let data = loadTraining(storage);
  data = recordDailyTask(data, "stage", day, 2);
  data = recordDailyTask(data, "recruit", day, 1);
  data = claimDailyChest(data, 20, day).next;
  assert(saveTraining(data, storage));

  const reloaded = loadTraining(storage);
  assertEqual(reloaded.daily.day, day);
  assertEqual(reloaded.daily.counts.stage, 2);
  assertEqual(reloaded.daily.counts.recruit, 1);
  assertDeepEqual(reloaded.daily.claimed, [20]);
  assertEqual(reloaded.yuanbao, 5);

  const file = saves.exportFile(0, slot.id);
  const inspected = saves.inspect(file);
  assertDeepEqual(inspected.training.daily.claimed, [20]);
  const imported = saves.importFile(1, file);
  const importedRaw = JSON.parse(saves.open(1, imported.id).getItem(TRAINING_KEY));
  assertEqual(importedRaw.daily.counts.stage, 2);
  assertDeepEqual(importedRaw.daily.claimed, [20]);

  // 异常旧数据容错
  assertDeepEqual(normalizeDaily({ day: "bad", counts: { stage: 99 }, claimed: [20] }), {
    day: "",
    counts: { stage: 0, recruit: 0, date: 0, hero_level: 0, skill_level: 0, gear_level: 0 },
    claimed: []
  });
});

test("每日任务", "首页左侧展示每日任务入口、红点联动与弹窗领奖", () => {
  const shell = document.createElement("div");
  shell.className = "app-shell";
  document.body.append(shell);
  const day = "2026-12-20";
  let training = normalizeTraining({ owned: ["luzhi"], yuanbao: 0 });
  training = recordDailyTask(training, "recruit", day);
  training = recordDailyTask(training, "hero_level", day);
  const home = createHome({
    name: "测试",
    avatar: "",
    profileId: "daily-ui",
    data: () => training,
    today: () => day,
    sfx: { getState: () => ({ muted: false, volume: 1 }), setMuted() {}, setVolume() {} },
    save: () => "测试",
    commit(next) { training = next; return true; },
    story() {},
    formation() {},
    train() {},
    recruit() {},
    claim() {},
    craft() {},
    salvage() { return false; }
  });
  home.show();
  const root = document.getElementById("capital");
  const railBtn = root.querySelector(".home-rail [data-go=daily]");
  assert(railBtn, "首页左侧栏应包含每日任务入口");
  assertEqual(railBtn.textContent.trim(), "每日任务");
  assert(railBtn.classList.contains("available"), "有可领取宝箱时应显示红点");

  railBtn.click();
  const dialog = document.querySelector("dialog.daily-modal");
  assert(dialog, "点击后应打开每日任务弹窗");
  assertEqual(dialog.querySelector("[data-daily-score]").textContent, "40");
  assertEqual(dialog.querySelectorAll("[data-chest]").length, 5);
  assertEqual(dialog.querySelectorAll(".daily-task").length, 6);

  dialog.querySelector("[data-chest='20']").click();
  assertEqual(training.yuanbao, 5);
  assert(railBtn.classList.contains("available"), "仍有 40 档宝箱未领，红点应保留");

  dialog.querySelector("[data-claim-all]").click();
  assertEqual(training.yuanbao, 15);
  assert(!railBtn.classList.contains("available"), "全部领完后红点应消失");

  dialog.querySelector("[data-close]").click();
  home.hide();
  root.remove();
  shell.remove();
});

import {
  ASSIST_SLOTS,
  assignAssist,
  canAssignAssist,
  createEmptyAssist,
  normalizeAssist,
  removeAssist
} from "../src/core/assist.js";
import { formationIds, resolveBonds } from "../src/core/bonds.js";
import { runBattle } from "../src/core/battle.js";
import { HERO_MAP } from "../src/core/heroes.js";
import { ASSIST_LEVELS, MAX_LEVEL, playerProgress } from "../src/core/player.js";
import { createEmptyFormation } from "../src/core/rules.js";
import { normalizeTraining, trainingMap } from "../src/core/training.js";
import { loadFormation, saveFormation, STORAGE_KEY } from "../src/storage/save.js";
import { profiles } from "../src/storage/profiles.js";
import { saveTraining } from "../src/storage/training.js";
import { createFormationView } from "../src/ui/formation.js";
import { assert, assertDeepEqual, assertEqual, test } from "./runner.js";

function memory() {
  const values = new Map();
  return {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
}

function teamOf(mainId) {
  const formation = createEmptyFormation();
  formation.starters[0].mainId = mainId;
  return formation;
}

test("助战", "八个槽位按 20 至 55 级每五级解锁，未达等级不可上阵", () => {
  assertEqual(ASSIST_SLOTS, 8);
  assertDeepEqual(ASSIST_LEVELS, [20, 25, 30, 35, 40, 45, 50, 55]);
  assertEqual(MAX_LEVEL, 60);
  assertEqual(playerProgress({ playerXP: 0 }).assists, 0);
  assertEqual(playerProgress({ playerXP: 1900 }).assists, 1);
  assertEqual(playerProgress({ playerXP: 2400 }).assists, 2);
  assertEqual(playerProgress({ playerXP: 5400 }).assists, 8);
  const locked = canAssignAssist(createEmptyAssist(), 0, "liubei", {
    formation: teamOf("guanyu"), heroMap: HERO_MAP, data: { playerXP: 1800 }
  });
  assert(!locked.ok);
  assert(locked.reason.includes("20"));
  const open = canAssignAssist(createEmptyAssist(), 0, "liubei", {
    formation: teamOf("guanyu"), heroMap: HERO_MAP, data: { playerXP: 1900 }
  });
  assert(open.ok);
  const later = canAssignAssist(createEmptyAssist(), 1, "zhangfei", {
    formation: teamOf("guanyu"), heroMap: HERO_MAP, data: { playerXP: 1900 }
  });
  assert(!later.ok);
  assert(later.reason.includes("25"));
});

test("助战", "上阵、替换、下阵，并与正式编队及助战内部互斥", () => {
  const formation = teamOf("guanyu");
  const data = { playerXP: 5400 };
  let assist = createEmptyAssist();
  const first = assignAssist(assist, 0, "liubei", { formation, heroMap: HERO_MAP, data });
  assert(first.ok);
  assist = first.assist;
  assertEqual(assist[0], "liubei");
  const dupAssist = canAssignAssist(assist, 1, "liubei", { formation, heroMap: HERO_MAP, data });
  assert(!dupAssist.ok);
  const inTeam = canAssignAssist(assist, 1, "guanyu", { formation, heroMap: HERO_MAP, data });
  assert(!inTeam.ok);
  const replaced = assignAssist(assist, 0, "zhangfei", { formation, heroMap: HERO_MAP, data });
  assert(replaced.ok);
  assist = replaced.assist;
  assertEqual(assist[0], "zhangfei");
  const removed = removeAssist(assist, 0);
  assert(removed.ok);
  assertEqual(removed.assist[0], null);
});

test("助战", "助战武将激活同阵缘分并提升战斗属性，且不会生成参战单位", () => {
  const data = normalizeTraining({ owned: ["guanyu", "liubei", "zhangfei"], playerXP: 1900 });
  const map = trainingMap(data);
  const formation = teamOf("guanyu");
  const enemy = teamOf("guanyu");
  assertEqual(resolveBonds(map.guanyu, formationIds(formation)).totals.command || 0, 0);
  const ids = formationIds(formation, ["liubei", "zhangfei"]);
  const bonded = resolveBonds(map.guanyu, ids, ["liubei", "zhangfei"]);
  assertEqual(bonded.totals.troops, 15);
  assert(bonded.bonds.find(b => b.title === "桃园结义").active);
  const plain = runBattle({
    playerFormation: formation, enemyFormation: enemy, heroMap: map, enemyHeroMap: HERO_MAP, maxRounds: 1
  });
  const helped = runBattle({
    playerFormation: formation, enemyFormation: enemy, heroMap: map, enemyHeroMap: HERO_MAP, maxRounds: 1,
    assist: ["liubei", "zhangfei"]
  });
  const guanPlain = plain.initialUnits.find(u => u.side === "player" && u.heroId === "guanyu");
  const guanHelp = helped.initialUnits.find(u => u.side === "player" && u.heroId === "guanyu");
  assertEqual(guanHelp.maxHp, bonded.stats.troops);
  assert(guanHelp.maxHp > guanPlain.maxHp);
  assertEqual(helped.initialUnits.filter(u => u.side === "player").length, 1);
  assert(!helped.initialUnits.some(u => u.side === "player" && u.heroId === "liubei"));
  assert(!helped.allFinalUnits.some(u => u.side === "player" && u.heroId === "liubei"));
  assert(!helped.events.some(e => e.unit?.heroId === "liubei" && e.unit?.side === "player"));
});

test("助战", "旧存档无助战字段时安全初始化，保存后可完整恢复", () => {
  const storage = memory();
  const formation = teamOf("guanyu");
  storage.setItem(STORAGE_KEY, JSON.stringify({
    version: 2, seed: 20261212, formation
  }));
  const loaded = loadFormation({ storage, heroMap: HERO_MAP });
  assert(loaded.restored);
  assertDeepEqual(loaded.assist, createEmptyAssist());
  const assist = createEmptyAssist();
  assist[0] = "liubei";
  assist[2] = "zhangfei";
  assert(saveFormation(formation, { storage, seed: 77, heroMap: HERO_MAP, assist }).ok);
  const restored = loadFormation({ storage, heroMap: HERO_MAP });
  assertEqual(restored.assist[0], "liubei");
  assertEqual(restored.assist[2], "zhangfei");
  const dirty = normalizeAssist(["guanyu", "liubei", "liubei", "nobody", 3], { formation, heroMap: HERO_MAP });
  assertEqual(dirty[0], null);
  assertEqual(dirty[1], "liubei");
  assertEqual(dirty[2], null);
});

test("助战", "导入导出保留助战名单，旧备份无助战字段仍可导入", () => {
  const source = profiles(memory());
  const slot = source.create(0, "云舒");
  const first = source.open(0, slot.id);
  saveTraining(normalizeTraining({ owned: ["guanyu", "liubei"], playerXP: 1900 }), first);
  const formation = teamOf("guanyu");
  const assist = createEmptyAssist();
  assist[0] = "liubei";
  assert(saveFormation(formation, { storage: first, seed: 919, heroMap: HERO_MAP, assist }).ok);
  const file = source.exportFile(0, slot.id);
  const destination = profiles(memory());
  const saved = destination.importFile(1, file);
  const target = destination.open(1, saved.id);
  assertEqual(loadFormation({ storage: target }).assist[0], "liubei");

  const legacy = profiles(memory());
  const old = legacy.create(0, "旧档");
  const opened = legacy.open(0, old.id);
  saveTraining(normalizeTraining({ owned: ["guanyu"] }), opened);
  opened.setItem(STORAGE_KEY, JSON.stringify({ version: 2, seed: 1, formation }));
  const exported = legacy.exportFile(0, old.id);
  const imported = profiles(memory());
  imported.importFile(0, exported);
  const again = imported.open(0, imported.list()[0].id);
  assertDeepEqual(loadFormation({ storage: again }).assist, createEmptyAssist());
});

test("助战", "编队页展示八个方块槽位，上阵后缘分立即高亮", () => {
  if (typeof document === "undefined") return;
  const root = document.createElement("div");
  document.body.append(root);
  const view = createFormationView(
    root,
    {
      onAssign() {},
      onRemove() {},
      onAssistAssign() {},
      onAssistRemove() {},
      onHome() {}
    },
    { basePath: "../", getData: () => ({ playerXP: 1900, owned: ["guanyu", "liubei", "zhangfei"] }) }
  );
  view.setState({
    formation: teamOf("guanyu"),
    assist: createEmptyAssist()
  });
  assertEqual(root.querySelector("[data-cmd=assist]").textContent.trim(), "助战");
  assertEqual(root.querySelector("[data-bond='桃园结义']").dataset.active, "0");
  root.querySelector("[data-cmd=assist]").click();
  const dialog = document.querySelector(".assist-modal");
  assert(dialog, "点击助战后应打开助战面板");
  const slots = dialog.querySelectorAll("[data-assist]");
  assertEqual(slots.length, 8);
  assert(slots[0].textContent.includes("＋") || slots[0].querySelector("span"));
  assert(slots[1].textContent.includes("Lv.25"));
  assert(slots[7].textContent.includes("Lv.55"));
  dialog.close();

  const assist = createEmptyAssist();
  assist[0] = "liubei";
  view.setState({ formation: teamOf("guanyu"), assist });
  assertEqual(root.querySelector("[data-bond='桃园结义']").dataset.active, "0");
  assist[1] = "zhangfei";
  view.setState({ formation: teamOf("guanyu"), assist });
  assertEqual(root.querySelector("[data-bond='桃园结义']").dataset.active, "1");
  assert(root.querySelector("[data-bond='桃园结义']").classList.contains("is-on"));
  root.remove();
  document.querySelectorAll(".assist-modal").forEach(el => el.remove());
});

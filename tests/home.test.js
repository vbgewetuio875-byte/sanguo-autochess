import { test, assert, assertEqual, assertDeepEqual } from "./runner.js";
import { HERO_MAP } from "../src/core/heroes.js";
import {
  DEFAULT_HOME_HERO,
  homeHeroChoices,
  normalizeTraining,
  resolveHomeHero,
  setHomeHero
} from "../src/core/training.js";
import { profiles } from "../src/storage/profiles.js";
import { TRAINING_KEY, loadTraining, saveTraining } from "../src/storage/training.js";
import { createHome, homePortraitArt } from "../src/ui/home.js";
import { setAffectionPortraitTiers } from "../src/ui/portraits.js";

function memory() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  };
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function pointer(target, type, extra = {}) {
  target.dispatchEvent(new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: 1,
    pointerType: extra.pointerType || "mouse",
    button: extra.button ?? 0,
    clientX: extra.clientX ?? 40,
    clientY: extra.clientY ?? 40
  }));
}

test("主页立绘", "新存档默认展示卢植，heroId 为 luzhi", () => {
  assertEqual(DEFAULT_HOME_HERO, "luzhi");
  assertEqual(HERO_MAP.luzhi.name, "卢植");
  assertEqual(HERO_MAP.luzhi.stars, 4);
  const fresh = normalizeTraining();
  assertEqual(fresh.homeHero, "luzhi");
  assertEqual(resolveHomeHero(fresh), "luzhi");
  const saves = profiles(memory());
  const storage = saves.open(0, saves.create(0, "云舒").id);
  assertEqual(loadTraining(storage).homeHero, "luzhi");
});

test("主页立绘", "旧存档缺少字段或写入非法值时安全回退卢植", () => {
  const legacy = normalizeTraining({ owned: ["guanyu"], gear: {}, silver: 42 });
  assertEqual(legacy.homeHero, "luzhi");
  assertEqual(legacy.silver, 42);
  assertEqual(normalizeTraining({ homeHero: "yellowchief", owned: ["yellowchief"], gear: {} }).homeHero, "luzhi");
  assertEqual(normalizeTraining({ homeHero: "missing", owned: [], gear: {} }).homeHero, "luzhi");
  assertEqual(normalizeTraining({ homeHero: 12, owned: [], gear: {} }).homeHero, "luzhi");
  assertEqual(normalizeTraining({ homeHero: "guanyu", owned: ["guanyu"], gear: {} }).homeHero, "guanyu");
});

test("主页立绘", "更换列表只包含已拥有的四星或五星武将", () => {
  const data = normalizeTraining({
    owned: ["yellowchief", "luzhi", "panfeng", "guanyu", "dongbai"],
    gear: {}
  });
  assertDeepEqual(homeHeroChoices(data).map(hero => hero.id), ["guanyu", "luzhi", "dongbai"]);
  assertEqual(homeHeroChoices(normalizeTraining({ owned: ["yellowchief", "panfeng"], gear: {} })).length, 0);
  assertEqual(homeHeroChoices(normalizeTraining({ owned: [], gear: {} })).length, 0);
  assert(setHomeHero(data, "guanyu") !== data);
  assertEqual(setHomeHero(data, "guanyu").homeHero, "guanyu");
  assert(setHomeHero(data, "zhangfei") === data);
  assert(setHomeHero(data, "yellowchief") === data);
  assert(setHomeHero(data, "panfeng") === data);
});

test("主页立绘", "切换后写入本地存档，刷新与 JSON 导入导出保持不变", () => {
  const store = memory();
  const saves = profiles(store);
  const slot = saves.create(0, "青禾");
  const storage = saves.open(0, slot.id);
  let data = loadTraining(storage);
  data = normalizeTraining({ ...data, owned: ["luzhi", "guanyu", "diaochan"], homeHero: "luzhi" });
  const switched = setHomeHero(data, "diaochan");
  assertEqual(switched.homeHero, "diaochan");
  assert(saveTraining(switched, storage));
  assertEqual(loadTraining(storage).homeHero, "diaochan");
  assertEqual([...loadTraining(storage).owned].sort().join(), "diaochan,guanyu,luzhi");

  const file = saves.exportFile(0, slot.id);
  const inspected = saves.inspect(file);
  assertEqual(inspected.training.homeHero, "diaochan");
  saves.create(1, "乙");
  const imported = saves.importFile(2, file);
  const loaded = loadTraining(saves.open(2, imported.id));
  assertEqual(loaded.homeHero, "diaochan");
  const raw = JSON.parse(saves.open(2, imported.id).getItem(TRAINING_KEY));
  assertEqual(raw.homeHero, "diaochan");
});

test("主页立绘", "好感立绘切换后主页全身图与现有立绘逻辑一致", () => {
  setAffectionPortraitTiers({});
  const luzhi = homePortraitArt("luzhi");
  assertEqual(luzhi.id, "luzhi");
  assertEqual(luzhi.full, true);
  assert(luzhi.src.endsWith("/assets/story/luzhi-full.png"));

  const plain = homePortraitArt("diaochan");
  assertEqual(plain.full, true);
  assert(plain.src.endsWith("/assets/story/diaochan-full.png"));

  setAffectionPortraitTiers({ diaochan: 2 });
  const dressed = homePortraitArt("diaochan");
  assertEqual(dressed.full, false);
  assert(dressed.src.endsWith("/assets/portraits/diaochan_affection_2.png"));
  assertEqual(homePortraitArt("luzhi").full, true);

  setAffectionPortraitTiers({ diaochan: 0 });
  assertEqual(homePortraitArt("diaochan").full, true);
  setAffectionPortraitTiers({});
});

test("主页立绘", "长按立绘弹出更换面板，短按不会打开", async () => {
  const shell = document.createElement("div");
  shell.className = "app-shell";
  document.body.append(shell);
  let training = normalizeTraining({ owned: ["luzhi", "guanyu", "yellowchief"], gear: {}, homeHero: "luzhi" });
  const home = createHome({
    name: "测试",
    avatar: "",
    profileId: "home-hero",
    data: () => training,
    today: () => "2026-12-19",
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
  const showcase = root.querySelector("[data-home-hero]");
  assertEqual(showcase.dataset.hero, "luzhi");
  assert(showcase.querySelector("img").src.includes("luzhi-full.png"));

  const menu = new Event("contextmenu", { bubbles: true, cancelable: true });
  showcase.dispatchEvent(menu);
  assertEqual(menu.defaultPrevented, true);

  pointer(showcase, "pointerdown");
  pointer(showcase, "pointerup");
  await wait(450);
  assert(!document.querySelector("dialog[aria-label='更换主页武将']"), "短按不应打开更换面板");

  pointer(showcase, "pointerdown");
  await wait(450);
  const dialog = document.querySelector("dialog[aria-label='更换主页武将']");
  assert(dialog, "长按后应弹出更换主页武将面板");
  const ids = [...dialog.querySelectorAll("[data-pick]")].map(button => button.dataset.pick);
  assertDeepEqual(ids, ["guanyu", "luzhi"]);
  assertEqual(dialog.querySelector("[data-pick=luzhi]").getAttribute("aria-pressed"), "true");
  assert(dialog.querySelector("[data-pick=luzhi]").textContent.includes("展示中"));
  dialog.querySelector("[data-pick=guanyu]").click();
  assertEqual(training.homeHero, "guanyu");
  assertEqual(root.querySelector("[data-home-hero]").dataset.hero, "guanyu");
  pointer(showcase, "pointerup");

  home.hide();
  root.remove();
  shell.remove();
});

test("主页立绘", "未拥有四星或五星武将时给出清晰提示", async () => {
  const shell = document.createElement("div");
  shell.className = "app-shell";
  document.body.append(shell);
  const training = normalizeTraining({ owned: ["yellowchief"], gear: {} });
  const home = createHome({
    name: "测试",
    avatar: "",
    profileId: "home-hero-empty",
    data: () => training,
    today: () => "2026-12-19",
    sfx: { getState: () => ({ muted: false, volume: 1 }), setMuted() {}, setVolume() {} },
    save: () => "测试",
    commit() { return true; },
    story() {},
    formation() {},
    train() {},
    recruit() {},
    claim() {},
    craft() {},
    salvage() { return false; }
  });
  home.show();
  const showcase = document.querySelector("#capital [data-home-hero]");
  pointer(showcase, "pointerdown");
  await wait(450);
  const dialog = document.querySelector("dialog[aria-label='更换主页武将']");
  assert(dialog);
  assert(dialog.textContent.includes("尚未拥有四星或五星武将"));
  assertEqual(dialog.querySelectorAll("[data-pick]").length, 0);
  dialog.close();
  home.hide();
  document.getElementById("capital")?.remove();
  shell.remove();
});

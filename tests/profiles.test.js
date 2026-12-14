import { ownedHeroes, ownedItems } from "../src/ui/home.js";
import { test, assert, assertEqual, assertThrows } from "./runner.js";
import { profiles } from "../src/storage/profiles.js";
import { TRAINING_KEY, saveTraining, loadTraining } from "../src/storage/training.js";
import { saveFormation, loadFormation } from "../src/storage/save.js";
import { DEFAULT_PLAYER_FORMATION } from "../src/core/heroes.js";

function memory() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  };
}

test("本地存档", "姓名必填、去除首尾空格、拒绝超长", () => {
  const saves = profiles(memory());
  assertThrows(() => saves.create(0, "   "));
  assertThrows(() => saves.create(0, "甲".repeat(13)));
  assertEqual(saves.create(0, "  阿青 ").name, "阿青");
});

test("本地存档", "限制三个位置，满档禁止覆盖", () => {
  const store = memory();
  const saves = profiles(store);
  for (let i = 0; i < 3; i++) saves.create(i, "主角" + i);
  assertThrows(() => saves.create(3, "第四"));
  assertThrows(() => saves.create(1, "覆盖"));
  assertEqual(profiles(store).list().map(s => s.name).join(), "主角0,主角1,主角2");
});

test("本地存档", "编队、货币、招募、关卡和碎片隔离", () => {
  const store = memory();
  const saves = profiles(store);
  const a = saves.create(0, "甲");
  const b = saves.create(1, "乙");
  const first = saves.open(0, a.id);
  const second = saves.open(1, b.id);
  assert(saveTraining({ yuanbao: 123, pity5: 78, freeAt: 99, shards: { luzhi: 20 }, prologueCleared: true }, first));
  assert(saveFormation(DEFAULT_PLAYER_FORMATION, { storage: first, seed: 321 }).ok);
  assertEqual(loadFormation({ storage: first }).seed, 321);
  assert(!loadFormation({ storage: second }).restored);
  const data = loadTraining(profiles(store).open(0, a.id));
  assertEqual(data.shards.luzhi, 20);
  assertEqual(data.pity5, 78);
  assertEqual(data.yuanbao, 123);
  const other = loadTraining(second);
  assert(!other.prologueCleared && !other.freeAt && !other.pity5 && !other.yuanbao);
});

test("本地存档", "旧档自动迁入第一格，删除后不复活", () => {
  const store = memory();
  store.setItem(TRAINING_KEY, JSON.stringify({ silver: 321 }));
  saveFormation(DEFAULT_PLAYER_FORMATION, { storage: store, seed: 88 });
  const saves = profiles(store);
  const slot = saves.list()[0];
  const storage = saves.open(0, slot.id);
  assertEqual(loadTraining(storage).silver, 321);
  assertEqual(loadFormation({ storage }).seed, 88);
  saves.remove(0, slot.id);
  assert(!profiles(store).list()[0]);
});

test("本地存档", "删除重建后，旧页面不能写入或删除同名新档", () => {
  const saves = profiles(memory());
  const a = saves.create(0, "甲");
  const storage = saves.open(0, a.id);
  saves.remove(0, a.id);
  const b = saves.create(0, "甲");
  assert(!saveTraining({ silver: 0 }, storage));
  assertThrows(() => saves.remove(0, a.id));
  assertEqual(loadTraining(saves.open(0, b.id)).silver, 5000);
});

test("本地存档", "单档损坏不覆盖原数据，不阻塞其他位置", () => {
  const store = memory();
  store.setItem("sanguo.profile.v1.1", "{");
  const saves = profiles(store);
  assert(saves.list()[0].damaged);
  saves.create(1, "乙");
  assertEqual(saves.list()[1].name, "乙");
  assertEqual(store.getItem("sanguo.profile.v1.1"), "{");
});

test("本地存档", "更名和头像随档保存，不影响养成及其他存档", () => {
  const store = memory();
  const saves = profiles(store);
  const a = saves.create(0, "甲");
  saves.create(1, "乙");
  const storage = saves.open(0, a.id);
  saveTraining({ silver: 123 }, storage);
  assertThrows(() => storage.editProfile("  ", ""));
  storage.editProfile(" 青禾 ", "zhugeliang");
  const slots = profiles(store).list();
  assertEqual(slots[0].name, "青禾");
  assertEqual(slots[0].avatar, "zhugeliang");
  assertEqual(slots[1].name, "乙");
  assertEqual(loadTraining(storage).silver, 123);
});

test("主页", "图鉴只列出当前存档已获得的武将和装备", () => {
  const data = { owned: ["luzhi"], gear: { mount1: {} } };
  assertEqual(ownedHeroes(data).map(h => h.id).join(), "luzhi");
  assertEqual(ownedItems(data).map(h => h.id).join(), "mount1");
});

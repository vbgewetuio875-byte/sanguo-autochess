import { guideDraw } from "../src/core/recruit.js";
import { equip, enhance } from "../src/core/equipment.js";
import { pursuitEncounter } from "../src/core/prologue.js";
import { trainingMap } from "../src/core/training.js";
import { beginStage, settleBattle, PROLOGUE, PURSUIT } from "../src/core/stages.js";
import { createEmptyFormation } from "../src/core/rules.js";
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

test("序章引导", "新存档没有武将或装备，重新读取及首胜不补齐库存", () => {
  const saves = profiles(memory());
  const storage = saves.open(0, saves.create(0, "云舒").id);
  const fresh = loadTraining(storage);
  assertEqual(fresh.guide, "first");
  assertEqual(fresh.owned.length, 0);
  assertEqual(ownedItems(fresh).length, 0);
  assert(beginStage(fresh, PURSUIT, "day") === fresh);
  assert(guideDraw(fresh) === null);
  const first = beginStage(fresh, PROLOGUE, "day");
  assertEqual(settleBattle(first, "enemy", PROLOGUE).next.guide, "first");
  assert(saveTraining(settleBattle(first, "player", PROLOGUE).next, storage));
  const saved = loadTraining(storage);
  assertEqual(saved.guide, "victory");
  assertEqual(Object.keys(trainingMap(saved)).length, 0);
  assertEqual(ownedItems(saved).length, 0);
});

test("序章引导", "卢植仅送一次，保留双保底、免费时间及余额，空装可过第二关", () => {
  const saves = profiles(memory());
  const storage = saves.open(0, saves.create(0, "青禾").id);
  const before = { ...loadTraining(storage), prologueCleared:true, guide:"draw",
    pity4:9, pity5:79, freeAt:123456, yuanbao:20 };
  const gift = guideDraw(before);
  assertEqual(gift.draws.length, 1);
  assertEqual(gift.draws[0].id, "luzhi");
  assert(saveTraining(gift.state, storage));
  const saved = loadTraining(storage);
  assertEqual(saved.owned.join(), "luzhi");
  assertEqual(saved.shards.luzhi, 0);
  for (const key of ["pity4","pity5","freeAt","yuanbao","silver"]) assertEqual(saved[key], before[key]);
  assert(!guideDraw(saved) && !guideDraw({ ...saved, guide:"draw" }));
  assert(enhance(saved, "weapon0") === saved && equip(saved, "luzhi", "weapon0") === saved);
  const team = createEmptyFormation();
  team.starters[0].mainId = "luzhi";
  const battle = pursuitEncounter(trainingMap(saved), team);
  assertEqual(battle.events[0].units[0].heroId, "luzhi");
  assertEqual(battle.winner, "player");
  const second = settleBattle(beginStage(saved, PURSUIT, "day"), battle.winner, PURSUIT).next;
  assert(second.stages[PURSUIT].cleared && second.stages[PROLOGUE].cleared);
  assertEqual(second.yuanbao, 40);
});

test("存档迁移","跨存储迁移保留头像、编队、签到、养成、体力和装备副本",()=>{
  const source=profiles(memory()), slot=source.create(0,"云舒");
  const first=source.open(0,slot.id);
  first.editProfile("秋水","guanyu");
  saveTraining({owned:["guanyu"], gear:{"weapon3-2":{level:7,owner:"guanyu"}},
    ranks:{guanyu:{tier:3,level:42,skill:8}}, checkin:{count:3,last:"2026-12-01"},
    silver:123,yuanbao:567,pity5:77,playerXP:890,shards:{guanyu:23},stamina:{value:81,at:123456},
    stages:{"yellow-1":{cleared:true,day:"2026-12-01",attempts:4}}},first);
  const f=createEmptyFormation();
  f.starters[0].mainId="guanyu";
  assert(saveFormation(f,{storage:first,seed:919,assist:["liubei"]}).ok);
  const file=source.exportFile(0,slot.id);
  const other=memory(), destination=profiles(other);
  assertEqual(destination.inspect(file).name,"秋水");
  assertEqual(destination.list()[2],null);
  const saved=destination.importFile(2,file);
  assert(saved.id!==slot.id);
  const target=profiles(other).open(2,saved.id);
  assertEqual(destination.list()[2].avatar,"guanyu");
  assertEqual(JSON.stringify(loadTraining(target)),JSON.stringify(loadTraining(first)));
  assertEqual(loadFormation({storage:target}).seed,919);
  assertEqual(loadFormation({storage:target}).formation.starters[0].mainId,"guanyu");
  assertEqual(loadFormation({storage:target}).assist[0],"liubei");
});

test("存档迁移","空白开局、坏文件、版本错误、预览后被占用均不覆盖",()=>{
  const saves=profiles(memory()), a=saves.create(0,"初见");
  const raw=saves.exportFile(0,a.id);
  for(const file of ["{","{}",raw.replace("初见","篡改"),raw.replace('"version":1','"version":9'),"x".repeat(1048577)]){
    assertThrows(()=>saves.importFile(1,file));
    assertEqual(saves.list()[1],null);
  }
  assertEqual(saves.inspect(raw).training.owned.length,0);
  saves.create(1,"保留");
  const b=saves.importFile(2,raw);
  assertEqual(loadTraining(saves.open(2,b.id)).guide,"first");
  assertThrows(()=>saves.importFile(1,raw));
  assertEqual(saves.list()[1].name,"保留");
});

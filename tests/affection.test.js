import { test, assert, assertEqual, assertDeepEqual } from "./runner.js";
import { createRng } from "../src/core/rng.js";
import { normalizeTraining } from "../src/core/training.js";
import { profiles } from "../src/storage/profiles.js";
import { TRAINING_KEY, loadTraining, saveTraining } from "../src/storage/training.js";
import { getPortraitUrl, renderPortraitMarkup, setAffectionPortraitTiers } from "../src/ui/portraits.js";
import { BOND_CHAPTERS, DATE_STORIES } from "../src/core/affection-stories.js";
import {
  AFFECTION_HERO_IDS,
  AFFECTION_TIERS,
  DAILY_DATE_LIMIT,
  FAVORITE_GIFTS,
  GIFTS,
  MAX_AFFECTION_XP,
  TIER_NAMES,
  affectionProgress,
  affectionTier,
  buyGift,
  completeDate,
  dateOpportunity,
  dateState,
  giveGift,
  normalizeAffection,
  pickDateStory,
  portraitTierMap,
  rollAffectionDay,
  selectPortraitTier
} from "../src/core/affection.js";

function memory() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  };
}

function save(extra = {}) {
  return normalizeTraining({ owned: [...AFFECTION_HERO_IDS], silver: 20000, yuanbao: 2000, gear: {}, ...extra });
}

test("好感等级", "五档阈值按 0 / 100 / 300 / 600 / 1000 划分，满级封顶", () => {
  assertDeepEqual([...AFFECTION_TIERS], [0, 100, 300, 600, 1000]);
  assertEqual(MAX_AFFECTION_XP, 1000);
  assertDeepEqual([...TIER_NAMES], ["陌生", "亲近", "熟悉", "亲密", "至死不渝"]);
  const samples = [[-1, 0], [0, 0], [99, 0], [100, 1], [299, 1], [300, 2], [599, 2], [600, 3], [999, 3], [1000, 4], [5000, 4]];
  for (const [xp, tier] of samples) assertEqual(affectionTier(xp), tier, "xp " + xp);
  assertEqual(affectionTier(99.5), 0);
  const full = affectionProgress(1000);
  assertEqual(full.name, "至死不渝");
  assertEqual(full.ratio, 1);
  assert(full.maxed);
  const near = affectionProgress(100);
  assertEqual(near.tier, 1);
  assertEqual(near.ceil, 300);
  assertEqual(near.ratio, 0);
});

test("好感存档", "旧档补初次礼包，脏数据被钳制且不丢其他养成", () => {
  const legacy = normalizeTraining({ owned: ["luzhi"], silver: 42, yuanbao: 7, gear: {}, ranks: { luzhi: { level: 9, skill: 3 } } });
  assertEqual(legacy.silver, 42);
  assertEqual(legacy.yuanbao, 7);
  assertEqual(legacy.ranks.luzhi.level, 9);
  assertEqual(legacy.ranks.luzhi.skill, 3);
  assertEqual(legacy.affection.gifts.tea_cake, 2);
  assertEqual(legacy.affection.gifts.silk_fan, 1);
  assertEqual(legacy.affection.gifts.eternal_ring, 0);
  assertEqual(legacy.affection.heroes.xiaoqiao.xp, 0);
  assertEqual(legacy.affection.heroes.xiaoqiao.selectedTier, 0);
  assertDeepEqual(normalizeTraining(JSON.parse(JSON.stringify(legacy))), legacy);

  const messy = normalizeAffection({
    heroes: { diaochan: { xp: 5000, selectedTier: 9 }, zhenji: { xp: 50, selectedTier: 3 }, stranger: { xp: 10 } },
    gifts: { tea_cake: -5, eternal_ring: 3.5, silk_fan: 4, extra: 9 },
    dateDay: "yesterday",
    datedToday: ["diaochan", "diaochan", "guanyu", "xiaoqiao", "zhenji", "daqiao", "hetaihou"],
    seenStories: { diaochan: ["diaochan_1", "nope", "diaochan_1", "diaochan_3"], luzhi: ["dongbai_1"] }
  });
  assertEqual(messy.heroes.diaochan.xp, 1000);
  assertEqual(messy.heroes.diaochan.selectedTier, 4);
  assertEqual(messy.heroes.zhenji.xp, 50);
  assertEqual(messy.heroes.zhenji.selectedTier, 0);
  assertEqual(messy.gifts.tea_cake, 0);
  assertEqual(messy.gifts.silk_fan, 4);
  assertEqual(messy.gifts.eternal_ring, 0);
  assertEqual(messy.dateDay, "");
  assertEqual(messy.datedToday.length, 0);
  assertDeepEqual(messy.seenStories.diaochan, ["diaochan_1", "diaochan_3"]);
  assert(!messy.seenStories.luzhi);

  const kept = normalizeAffection({
    heroes: { daqiao: { xp: 300, selectedTier: 2 } },
    gifts: { tea_cake: 0 },
    dateDay: "2026-12-18",
    datedToday: ["daqiao", "daqiao", "guanyu", "xiaoqiao", "zhenji", "dongbai"]
  });
  assertEqual(kept.heroes.daqiao.selectedTier, 2);
  assertEqual(kept.gifts.tea_cake, 0);
  assertEqual(kept.gifts.silk_fan, 0);
  assertDeepEqual(kept.datedToday, ["daqiao", "xiaoqiao", "zhenji"]);
});

test("好感礼物", "购买扣对应货币，心仪礼物加五成，满级不扣礼物", () => {
  const fresh = save();
  const poor = buyGift({ ...fresh, yuanbao: 0 }, "phoenix_brooch");
  assert(!poor.ok);
  assertEqual(poor.message, "元宝不足");
  assertEqual(fresh.yuanbao, 2000);
  const bought = buyGift({ ...fresh, yuanbao: 60 }, "west_perfume");
  assert(bought.ok);
  assertEqual(bought.next.yuanbao, 0);
  assertEqual(bought.next.affection.gifts.west_perfume, 1);
  assert(!buyGift(fresh, "tea_cake", 0).ok);
  assert(!buyGift(fresh, "unknown").ok);

  const dong = giveGift(fresh, "dongbai", "tea_cake");
  assert(dong.ok && !dong.favorite);
  assertEqual(dong.gained, 15);
  assertEqual(dong.next.affection.gifts.tea_cake, 1);
  assertEqual(fresh.affection.gifts.tea_cake, 2);
  assertEqual(dong.reaction, "……收下了。别以为这样本小姐就会轻易领情。");

  const loved = giveGift(bought.next, "dongbai", "west_perfume");
  assert(loved.favorite);
  assertEqual(loved.gained, 135);
  assertEqual(loved.reaction, "哼，算你还有点眼光……这般成色，本小姐就勉为其难收下了。");
  assertEqual(Math.round(15 * 1.5), 23);
  const zhen = giveGift({ ...fresh, owned: ["zhenji"] }, "zhenji", "tea_cake");
  assertEqual(zhen.gained, 23);

  let stocked = fresh;
  stocked = { ...stocked, affection: { ...stocked.affection, gifts: { ...stocked.affection.gifts, eternal_ring: 1 } } };
  const leap = giveGift(stocked, "diaochan", "eternal_ring");
  assert(leap.favorite);
  assertEqual(leap.gained, 390);
  assertEqual(leap.next.affection.heroes.diaochan.xp, 390);
  assertEqual(leap.next.affection.heroes.diaochan.selectedTier, 2);
  assert(leap.tierUp && leap.breakthrough);

  const maxed = {
    ...fresh,
    affection: {
      ...fresh.affection,
      heroes: { ...fresh.affection.heroes, diaochan: { xp: 1000, selectedTier: 4 } }
    }
  };
  const blocked = giveGift(maxed, "diaochan", "tea_cake");
  assert(!blocked.ok);
  assertEqual(blocked.message, "好感已满（至死不渝）");
  assertEqual(maxed.affection.gifts.tea_cake, 2);
  assert(!giveGift(fresh, "guanyu", "tea_cake").ok);
  assertEqual(giveGift({ ...fresh, owned: ["luzhi"] }, "dongbai", "tea_cake").message, "尚未结识，招募后方可赠礼");
  for (const id of AFFECTION_HERO_IDS) assertEqual(FAVORITE_GIFTS[id].length, 2);
  assertEqual(GIFTS.length, 6);
});

test("好感约会", "每日三次、每人一次，跨日重置，三选一按 60 / 40 / 25 加好感", () => {
  assertEqual(DATE_STORIES.length, 27);
  for (const id of AFFECTION_HERO_IDS) {
    const stories = DATE_STORIES.filter(item => item.heroId === id);
    assertEqual(stories.length, 3, id);
    for (const item of stories) assertDeepEqual(item.choices.map(choice => choice.xp), [60, 40, 25]);
  }
  const data = save();
  assertEqual(pickDateStory(data.affection, "xiaoqiao").id, "xiaoqiao_1");
  const second = pickDateStory({ ...data.affection, seenStories: { xiaoqiao: ["xiaoqiao_1"] } }, "xiaoqiao");
  assertEqual(second.id, "xiaoqiao_2");
  const cycle = pickDateStory({
    ...data.affection,
    seenStories: { xiaoqiao: ["xiaoqiao_1", "xiaoqiao_2", "xiaoqiao_3"] }
  }, "xiaoqiao");
  assertEqual(cycle.id, "xiaoqiao_1");
  const rng = createRng(7);
  const rolled = pickDateStory(data.affection, "daqiao", { next: () => 0.99 });
  assertEqual(rolled.id, "daqiao_3");
  assertEqual(rng.seed, 7);

  let next = data;
  const day = "2026-12-18";
  const first = completeDate(next, "diaochan", 0, day, "diaochan_1");
  assert(first.ok);
  assertEqual(first.gained, 60);
  assertEqual(first.next.affection.heroes.diaochan.xp, 60);
  assertEqual(first.next.affection.heroes.diaochan.selectedTier, 0);
  assertDeepEqual(first.next.affection.datedToday, ["diaochan"]);
  assertEqual(first.choice.reply.includes("月神"), true);
  next = first.next;
  assert(!completeDate(next, "diaochan", 1, day, "diaochan_2").ok);
  next = completeDate(next, "zhenji", 1, day, "zhenji_2").next;
  next = completeDate(next, "daqiao", 2, day, "daqiao_1").next;
  assertEqual(next.affection.datedToday.length, DAILY_DATE_LIMIT);
  assertEqual(dateState(next.affection, day).remaining, 0);
  assert(!completeDate(next, "xiaoqiao", 0, day, "xiaoqiao_1").ok);
  assertEqual(dateState(next.affection, "2026-12-17", "xiaoqiao").available, false);
  const tomorrow = dateState(next.affection, "2026-12-19", "diaochan");
  assert(tomorrow.available);
  assertEqual(tomorrow.remaining, 3);
  assertEqual(next.affection.datedToday.length, 3);
  const rolledDay = rollAffectionDay(next, "2026-12-19");
  assert(rolledDay.changed);
  assertEqual(rolledDay.next.affection.dateDay, "2026-12-19");
  assertEqual(rolledDay.next.affection.datedToday.length, 0);
  const again = completeDate(rolledDay.next, "diaochan", 0, "2026-12-19", "diaochan_2");
  assertEqual(again.next.affection.heroes.diaochan.xp, 120);
  assertEqual(again.next.affection.heroes.diaochan.selectedTier, 1);
  assert(again.tierUp);
  assert(!dateOpportunity({ ...again.next, owned: [] }, "2026-12-19").ready);
  assert(dateOpportunity(again.next, "2026-12-19").ready);
  const capped = completeDate({
    ...data,
    affection: {
      ...data.affection,
      heroes: { ...data.affection.heroes, xiaoqiao: { xp: 980, selectedTier: 3 } }
    }
  }, "xiaoqiao", 0, day, "xiaoqiao_1");
  assertEqual(capped.gained, 20);
  assertEqual(capped.next.affection.heroes.xiaoqiao.xp, 1000);
  assertEqual(capped.next.affection.heroes.xiaoqiao.selectedTier, 4);
  assert(capped.breakthrough.bridal);
  assertEqual(completeDate(capped.next, "xiaoqiao", 0, "2026-12-20", "xiaoqiao_2").message, "好感已满（至死不渝）");
});

test("好感立绘", "可选已解锁档位，36 张路径独立，敌方镜像保持原画", () => {
  const data = save();
  assert(!selectPortraitTier(data, "diaochan", 1).ok);
  const raised = {
    ...data,
    affection: {
      ...data.affection,
      heroes: { ...data.affection.heroes, zhenji: { xp: 120, selectedTier: 1 } }
    }
  };
  assert(selectPortraitTier(raised, "zhenji", 0).ok);
  assert(!selectPortraitTier(raised, "zhenji", 2).ok);
  const back = selectPortraitTier(raised, "zhenji", 1);
  assertEqual(portraitTierMap(back.next.affection).zhenji, 1);
  assert(!portraitTierMap(data.affection).zhenji);

  try {
    setAffectionPortraitTiers({ diaochan: 4, guanyu: 3, hetaihou: 1, zhenji: 0, daqiao: 9 });
    assertEqual(getPortraitUrl("diaochan"), "./assets/portraits/diaochan_affection_4.png");
    assertEqual(getPortraitUrl("hetaihou", "../"), "../assets/portraits/hetaihou_affection_1.png");
    assertEqual(getPortraitUrl("guanyu"), "./assets/portraits/guanyu.png");
    assertEqual(getPortraitUrl("zhenji"), "./assets/portraits/zhenji.png");
    assertEqual(getPortraitUrl("diaochan_b"), "./assets/portraits/diaochan.png");
    assertEqual(getPortraitUrl("diaochan", "./", 0), "./assets/portraits/diaochan.png");
    assertEqual(getPortraitUrl("diaochan", "./", 2), "./assets/portraits/diaochan_affection_2.png");
    const ally = renderPortraitMarkup({ heroId: "diaochan", name: "貂蝉", emblem: "离" });
    assert(ally.includes('src="./assets/portraits/diaochan_affection_4.png"'));
    const enemy = renderPortraitMarkup({ heroId: "diaochan", name: "貂蝉", emblem: "离", explicitTier: 0 });
    assert(enemy.includes('src="./assets/portraits/diaochan.png"'));
    assert(!enemy.includes("affection"));
    for (const id of AFFECTION_HERO_IDS) {
      for (let tier = 1; tier <= 4; tier += 1) {
        assertEqual(getPortraitUrl(id, "../", tier), `../assets/portraits/${id}_affection_${tier}.png`);
      }
      assertEqual(getPortraitUrl(id, "../", 0), `../assets/portraits/${id}.png`);
    }
  } finally {
    setAffectionPortraitTiers({});
  }
  assertEqual(getPortraitUrl("diaochan"), "./assets/portraits/diaochan.png");
});

test("好感立绘", "36 张好感立绘文件均可读取", async () => {
  for (const id of AFFECTION_HERO_IDS) {
    for (let tier = 1; tier <= 4; tier += 1) {
      const url = getPortraitUrl(id, "../", tier);
      const response = await fetch(url);
      assert(response.ok, url + " HTTP " + response.status);
      const blob = await response.blob();
      assert(blob.size > 1000, url + " 体积异常");
      const image = await createImageBitmap(blob);
      assert(image.width >= 512 && image.height===image.width,url);
      image.close();
    }
  }
});

test("好感存档", "三档读写与 JSON 导入导出保留好感进度", () => {
  const store = memory();
  const saves = profiles(store);
  const slot = saves.create(0, "阿青");
  const storage = saves.open(0, slot.id);
  let data = save({ owned: ["diaochan"] });
  data = giveGift(data, "diaochan", "silk_fan").next;
  assert(saveTraining(data, storage));
  assertEqual(loadTraining(storage).affection.heroes.diaochan.xp, 45);
  assertEqual(loadTraining(storage).affection.gifts.silk_fan, 0);
  const file = saves.exportFile(0, slot.id);
  const incoming = profiles(memory());
  const imported = incoming.importFile(0, file);
  const loaded = loadTraining(incoming.open(0, imported.id));
  assertEqual(loaded.affection.heroes.diaochan.xp, 45);
  assertEqual(loaded.affection.heroes.diaochan.selectedTier, 0);
  assertEqual(loaded.silver, data.silver);
  const raw = JSON.parse(storage.getItem(TRAINING_KEY));
  assertEqual(raw.affection.gifts.tea_cake, 2);
});

test("红颜阁","三位新增红颜各有三次独立约会和四段阶级剧情",()=>{
  for(const id of ["huangyueying","caiwenji","lvlingqi"]){
    const chapters=BOND_CHAPTERS[id];
    assertEqual(chapters.length,4);
    assertEqual(new Set(chapters.map(([title])=>title)).size,4);
    const day="2026-12-19";
    let data=save();
    for(let n=1;n<=3;n++){
      const visit=completeDate(data,id,0,day.slice(0,8)+(18+n),id+"_"+n);
      assert(visit.ok && visit.gained===60);
      data=visit.next;
    }
    assertEqual(data.affection.heroes[id].xp,180);
    assertEqual(data.affection.heroes[id].selectedTier,1);
    assert(!selectPortraitTier(data,id,2).ok);
  }
});

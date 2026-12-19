import { ALLY_PERCENT, BONDS, bondConditionText, bondMemberText, formationIds, resolveBonds } from "../src/core/bonds.js";
import { ITEMS } from "../src/core/equipment.js";
import { HEROES, HERO_MAP } from "../src/core/heroes.js";
import { runBattle } from "../src/core/battle.js";
import { createEmptyFormation } from "../src/core/rules.js";
import { normalizeTraining, trainingMap, STATS } from "../src/core/training.js";
import { equip } from "../src/core/equipment.js";
import { campBondDetail } from "../src/ui/formation.js";
import { assert, assertEqual, test } from "./runner.js";

const teamOf = (...ids) => {
  const formation = createEmptyFormation();
  formation.starters[0] = { mainId: ids[0] || null, deputyIds: ids.slice(1, 3) };
  formation.reserves = ids.slice(3).map((mainId) => ({ mainId, deputyIds: [] }));
  return formation;
};

test("缘分", "关羽桃园结义、五虎上将、义释华容与三件装备缘分", () => {
  const bonds = BONDS.guanyu;
  const byTitle = Object.fromEntries(bonds.map((bond) => [bond.title, bond]));
  assertEqual(byTitle["桃园结义"].size, 3);
  assertEqual(byTitle["桃园结义"].percent, 15);
  assertEqual(byTitle["桃园结义"].stat, "troops");
  assertEqual(byTitle["桃园结义"].partners.map((p) => p.name).join(","), "刘备,张飞");
  assertEqual(byTitle["五虎上将"].size, 5);
  assertEqual(byTitle["五虎上将"].percent, 25);
  assertEqual(byTitle["五虎上将"].stat, "might");
  assertEqual(byTitle["五虎上将"].partners.map((p) => p.name).join(","), "黄忠,马超,张飞,赵云");
  assertEqual(byTitle["义释华容"].size, 2);
  assertEqual(byTitle["义释华容"].partners[0].name, "曹操");
  assertEqual(byTitle["青龙铠"].gear.name, "青龙铠");
  assertEqual(byTitle["赤兔"].gear.name, "赤兔");
  assertEqual(byTitle["青龙偃月刀"].gear.name, "青龙偃月刀");

  const data = normalizeTraining({
    owned: ["guanyu", "liubei", "zhangfei", "zhaoyun", "caocao"],
    gear: { weapon3: { level: 1 }, armor3: { level: 1 }, mount3: { level: 1 } }
  });
  let worn = equip(data, "guanyu", "weapon3");
  worn = equip(worn, "guanyu", "armor3");
  worn = equip(worn, "guanyu", "mount3");
  const map = trainingMap(worn);
  const partial = resolveBonds(map.guanyu, formationIds(teamOf("guanyu", "liubei")));
  assertEqual(partial.bonds.find((b) => b.title === "桃园结义").active, false);
  const full = resolveBonds(map.guanyu, formationIds(teamOf("guanyu", "liubei"), ["zhangfei"]));
  assertEqual(full.bonds.find((b) => b.title === "桃园结义").active, true);
  assertEqual(full.totals.troops, 30);
  const huang = resolveBonds(map.guanyu, formationIds(teamOf("guanyu", "zhangfei", "zhaoyun"), ["caocao"]));
  assertEqual(huang.bonds.find((b) => b.title === "五虎上将").active, false);
  assertEqual(huang.bonds.find((b) => b.title === "义释华容").active, true);
  assertEqual(huang.bonds.find((b) => b.title === "青龙偃月刀").active, true);
  assertEqual(huang.bonds.find((b) => b.title === "青龙铠").active, true);
  assertEqual(huang.bonds.find((b) => b.title === "赤兔").active, true);
});

test("缘分", "多人缘分部分到齐不激活，正式编队与助战齐阵才激活", () => {
  const data = normalizeTraining({ owned: ["liubei", "guanyu", "zhangfei", "zhugeliang"] });
  const map = trainingMap(data);
  const onlyLiu = resolveBonds(map.liubei, formationIds(teamOf("liubei", "guanyu")));
  assertEqual(onlyLiu.bonds.find((b) => b.title === "桃园结义").active, false);
  const mixed = formationIds(teamOf("liubei", "guanyu"), ["zhangfei"]);
  const ready = resolveBonds(map.liubei, mixed, ["zhangfei"]);
  assertEqual(ready.bonds.find((b) => b.title === "桃园结义").active, true);
  assertEqual(ready.totals.troops, 15);
  const battle = runBattle({
    playerFormation: teamOf("liubei", "guanyu"),
    enemyFormation: teamOf("liubei"),
    heroMap: map,
    enemyHeroMap: HERO_MAP,
    assist: ["zhangfei"],
    maxRounds: 1
  });
  const unit = battle.initialUnits.find((u) => u.side === "player" && u.heroId === "liubei");
  assertEqual(unit.maxHp, ready.stats.troops);
  assert(!battle.initialUnits.some((u) => u.side === "player" && u.heroId === "zhangfei"));
});

test("缘分", "未实装武将与装备安全判定且详情标出待实装", () => {
  const hero = { ...HERO_MAP.guanyu, worn: [] };
  const view = resolveBonds(hero, new Set(["guanyu", "zhangfei", "zhaoyun"]));
  const tigers = view.bonds.find((b) => b.title === "五虎上将");
  assertEqual(tigers.active, false);
  assertEqual(tigers.pending, true);
  assert(tigers.members.some((m) => m.name === "黄忠" && m.status === "待实装"));
  assert(tigers.members.some((m) => m.name === "马超" && m.status === "待实装"));
  const pang = resolveBonds({ ...HERO_MAP.zhugeliang, worn: [] }, new Set(["zhugeliang"]));
  const futureGear = resolveBonds({ ...HERO_MAP.zhaoyun, worn: [] }, new Set(["zhaoyun"]));
  assertEqual(pang.bonds.find((b) => b.title === "卧龙凤雏").pending, true);
  assertEqual(futureGear.bonds.find((b) => b.title === "青釭剑").pending, false);
  assertEqual(futureGear.bonds.find((b) => b.title === "青釭剑").active, false);
  assertEqual(futureGear.bonds.find((b) => b.title === "青釭剑").gear.key, "weapon2_qinggang");
  const detail = campBondDetail({ name: "关羽", bonds: view.bonds });
  assert(detail.includes("五虎上将"));
  assert(detail.includes("黄忠"));
  assert(detail.includes("待实装"));
  assert(detail.includes("武力 +25%"));
  assert(bondConditionText(tigers).includes("待实装"));
  assert(bondMemberText(tigers).includes("黄忠 待实装"));
});

test("缘分", "全量武将缘分数据完整且百分比加成在预览与战斗中生效", () => {
  const gearNames = new Set(ITEMS.map((item) => item.name));
  const heroNames = new Set(HEROES.map((hero) => hero.name));
  let bondCount = 0;
  for (const hero of HEROES) {
    const bonds = BONDS[hero.id];
    assert(Array.isArray(bonds) && bonds.length > 0, hero.name);
    bondCount += bonds.length;
    const titles = new Set();
    for (const bond of bonds) {
      assert(bond.title && !titles.has(bond.title), hero.name + bond.title);
      titles.add(bond.title);
      assert(bond.stat in STATS, bond.stat);
      assert(Number.isInteger(bond.percent) && bond.percent > 0, String(bond.percent));
      if (bond.equipment) {
        assert(bond.gear.name);
        if (bond.gear.ready) {
          assert(gearNames.has(bond.gear.name));
          assert(bond.percent >= 8 && bond.percent <= 15);
        } else {
          assertEqual(bond.percent, 15);
        }
      } else {
        assertEqual(bond.size, bond.partners.length + 1);
        if (bond.size === 2) assert(bond.percent >= 8 && bond.percent <= 10);
        else assertEqual(bond.percent, ALLY_PERCENT[bond.size]);
        for (const partner of bond.partners) {
          if (partner.ready) assert(heroNames.has(partner.name));
        }
      }
    }
    const data = normalizeTraining({ owned: HEROES.map((h) => h.id) });
    const map = trainingMap(data);
    const ids = new Set(HEROES.map((h) => h.id));
    const preview = resolveBonds(map[hero.id], ids);
    for (const bond of preview.bonds) {
      if (bond.pending) assertEqual(bond.active, false);
    }
    const readyBond = bonds.find((bond) => !bond.equipment && !bond.pending);
    const partners = readyBond ? readyBond.partners.map((partner) => partner.key) : [];
    const formation = createEmptyFormation();
    formation.starters[0] = { mainId: hero.id, deputyIds: [] };
    formation.reserves = partners.map((mainId) => ({ mainId, deputyIds: [] }));
    const battle = runBattle({
      playerFormation: formation,
      enemyFormation: teamOf("huangfusong"),
      heroMap: map,
      enemyHeroMap: HERO_MAP,
      maxRounds: 1
    });
    const battleView = resolveBonds(map[hero.id], formationIds(formation));
    const unit = battle.initialUnits.find((u) => u.side === "player" && u.heroId === hero.id);
    assertEqual(unit.baseStats.might, battleView.stats.might);
    assertEqual(unit.baseStats.intellect, battleView.stats.intellect);
    assertEqual(unit.baseStats.command, battleView.stats.command);
    assertEqual(unit.baseStats.troops, battleView.stats.troops);
    if (readyBond) assertEqual(battleView.bonds.find((bond) => bond.title === readyBond.title).active, true);
  }
  assertEqual(HEROES.filter(h => h.stars === 5).length, 26);
  assertEqual(HEROES.filter(h => h.stars === 4).length, 20);
  assertEqual(HEROES.filter(h => h.stars === 3).length, 6);
  assertEqual(bondCount, 26 * 6 + 20 * 4 + 6 * 3);
});

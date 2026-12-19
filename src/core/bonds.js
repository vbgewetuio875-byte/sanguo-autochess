import { HEROES } from "./heroes.js";
import { ITEMS } from "./equipment.js";

// 同阵缘分按总人数（含本人）计难度；装备缘分按品级计难度。数值为暂定平衡。
export const ALLY_PERCENT = Object.freeze({ 2: 9, 3: 15, 4: 20, 5: 25 });
export const GEAR_PERCENT = Object.freeze({ 0: 8, 1: 9, 2: 11, 3: 13 });
export const SIGNATURE_GEAR_PERCENT = 15;

const STATS = { 武: "might", 智: "intellect", 统: "command", 兵: "troops" };
const heroes = new Map(HEROES.map((hero) => [hero.name, hero]));
const gear = new Map(ITEMS.map((item) => [item.name, item]));

const ally = (title, partners, stat, percent) => ({ title, partners, stat, percent });
const wear = (title, gearName, stat, percent) => ({ title, gearName, stat, percent });

// 每名武将：多人/双人同阵缘分 + 装备缘分。partners / gearName 允许尚未实装的名称。
const roster = {
  关羽: [
    ally("桃园结义", ["刘备", "张飞"], "兵", 15),
    ally("五虎上将", ["黄忠", "马超", "张飞", "赵云"], "武", 25),
    ally("义释华容", ["曹操"], "统", 9),
    wear("青龙铠", "青龙铠", "统", 13),
    wear("赤兔", "赤兔", "兵", 15),
    wear("青龙偃月刀", "青龙偃月刀", "武", 15)
  ],
  张飞: [
    ally("桃园结义", ["刘备", "关羽"], "兵", 15),
    ally("五虎上将", ["关羽", "黄忠", "马超", "赵云"], "武", 25),
    ally("长坂断喝", ["赵云"], "统", 10),
    ally("义释严颜", ["严颜"], "兵", 8),
    wear("丈八蛇矛", "丈八蛇矛", "武", 15),
    wear("白虎胄", "白虎胄", "统", 13)
  ],
  刘备: [
    ally("桃园结义", ["关羽", "张飞"], "兵", 15),
    ally("三顾茅庐", ["诸葛亮"], "智", 10),
    ally("白帝托孤", ["赵云"], "统", 9),
    wear("雌雄双股剑", "雌雄双股剑", "武", 15),
    wear("的卢", "的卢", "兵", 13),
    wear("仁德锦囊", "桃园结义", "智", 13)
  ],
  诸葛亮: [
    ally("三顾茅庐", ["刘备"], "智", 10),
    ally("卧龙凤雏", ["庞统"], "兵", 10),
    ally("赤壁东风", ["周瑜", "黄盖"], "智", 15),
    wear("朱雀羽扇", "朱雀羽扇", "智", 15),
    wear("八卦阵", "八卦阵", "统", 13),
    wear("观星囊", "观星囊", "智", 11)
  ],
  赵云: [
    ally("五虎上将", ["关羽", "张飞", "黄忠", "马超"], "武", 25),
    ally("长坂救主", ["刘备"], "兵", 10),
    ally("长坂断喝", ["张飞"], "统", 10),
    wear("照夜玉狮", "照夜玉狮", "兵", 15),
    wear("青釭剑", "青釭剑", "武", 11),
    wear("银鳞甲", "银鳞甲", "统", 9)
  ],
  曹操: [
    ally("帐下虎卫", ["典韦", "夏侯惇"], "兵", 15),
    ally("官渡争锋", ["袁绍"], "统", 9),
    ally("义释华容", ["关羽"], "统", 9),
    wear("倚天剑", "倚天剑", "武", 15),
    wear("绝影", "绝影", "兵", 13),
    wear("爪黄飞电", "爪黄飞电", "兵", 13)
  ],
  典韦: [
    ally("古之恶来", ["曹操"], "兵", 10),
    ally("虎卫双雄", ["许褚"], "武", 10),
    ally("宛城死守", ["曹昂"], "兵", 8),
    wear("双铁戟", "双铁戟", "武", 11),
    wear("仁王盾", "仁王盾", "统", 13),
    wear("赤霄", "赤霄", "武", 11)
  ],
  郭嘉: [
    ally("鬼才知遇", ["曹操"], "智", 10),
    ally("十胜十败", ["袁绍"], "统", 9),
    ally("颍川同道", ["荀彧"], "智", 10),
    wear("观星囊", "观星囊", "智", 11),
    wear("爪黄飞电", "爪黄飞电", "兵", 13),
    wear("闪电", "闪电", "智", 13)
  ],
  夏侯惇: [
    ally("元从宿将", ["曹操"], "统", 10),
    ally("夏侯双杰", ["夏侯渊"], "武", 10),
    ally("濮阳血战", ["典韦"], "兵", 9),
    wear("玄武盾", "玄武盾", "统", 13),
    wear("踏雪", "踏雪", "兵", 9),
    wear("金麟铠", "金麟铠", "统", 11)
  ],
  甄姬: [
    ally("洛水赋", ["曹植"], "智", 10),
    ally("魏宫深秋", ["曹丕"], "统", 9),
    ally("邺城旧缘", ["袁绍"], "兵", 8),
    wear("踏雪", "踏雪", "兵", 9),
    wear("观星囊", "观星囊", "智", 11),
    wear("听风囊", "听风囊", "智", 9)
  ],
  周瑜: [
    ally("曲有误", ["小乔"], "智", 10),
    ally("赤壁火攻", ["黄盖", "诸葛亮"], "智", 15),
    ally("江东都督", ["孙权"], "统", 10),
    wear("朱雀羽扇", "朱雀羽扇", "智", 15),
    wear("青龙铠", "青龙铠", "统", 13),
    wear("照夜白", "照夜白", "兵", 11)
  ],
  黄盖: [
    ally("苦肉连环", ["周瑜"], "武", 10),
    ally("赤壁火攻", ["周瑜", "诸葛亮"], "智", 15),
    ally("江东三世", ["孙坚", "孙策", "孙权"], "统", 20),
    wear("赤霄", "赤霄", "武", 11),
    wear("仁王盾", "仁王盾", "兵", 13),
    wear("照夜白", "照夜白", "兵", 11)
  ],
  孙权: [
    ally("兄业相承", ["孙策"], "武", 10),
    ally("江东柱石", ["周瑜", "黄盖"], "统", 15),
    ally("吴蜀结盟", ["刘备"], "智", 9),
    wear("玄武盾", "玄武盾", "统", 13),
    wear("爪黄飞电", "爪黄飞电", "兵", 13),
    wear("金麟铠", "金麟铠", "统", 11)
  ],
  大乔: [
    ally("江东二乔", ["小乔"], "智", 10),
    ally("江东姻缘", ["孙策"], "兵", 10),
    ally("托付江东", ["孙权"], "统", 9),
    wear("金麟铠", "金麟铠", "统", 11),
    wear("听风囊", "听风囊", "智", 9),
    wear("照夜白", "照夜白", "兵", 11)
  ],
  黄月英: [
    ally("琴瑟和鸣", ["诸葛亮"], "智", 9),
    ally("隆中献策", ["刘备"], "统", 9),
    ally("木牛流马", ["赵云"], "兵", 9),
    wear("朱雀羽扇", "朱雀羽扇", "智", 13),
    wear("八卦阵", "八卦阵", "统", 13),
    wear("顺手牵羊", "顺手牵羊", "兵", 13)
  ],
  甘宁: [
    ally("百骑劫营", ["孙权"], "武", 9),
    ally("赤壁扬帆", ["周瑜"], "统", 9),
    ally("夷陵破阵", ["陆逊"], "兵", 9),
    wear("古锭刀", "古锭刀", "武", 11),
    wear("赤兔", "赤兔", "统", 13),
    wear("过河拆桥", "过河拆桥", "兵", 13)
  ],
  陆逊: [
    ally("江东柱石", ["孙权"], "智", 9),
    ally("两代都督", ["周瑜"], "统", 9),
    ally("夷陵合击", ["甘宁"], "兵", 9),
    wear("朱雀羽扇", "朱雀羽扇", "智", 13),
    wear("八卦阵", "八卦阵", "统", 13),
    wear("火烧连营", "火烧连营", "兵", 13)
  ],
  张辽: [
    ally("白狼突骑", ["曹操"], "武", 9),
    ally("合肥守将", ["夏侯惇"], "统", 9),
    ally("魏武锋刃", ["典韦"], "兵", 9),
    wear("方天画戟", "方天画戟", "武", 13),
    wear("绝影", "绝影", "统", 13),
    wear("暗度陈仓", "暗度陈仓", "兵", 13)
  ],
  司马懿: [
    ally("魏廷隐忍", ["曹操"], "智", 9),
    ally("鬼谋相继", ["郭嘉"], "统", 9),
    ally("棋逢敌手", ["诸葛亮"], "兵", 9),
    wear("倚天剑", "倚天剑", "智", 13),
    wear("玄武盾", "玄武盾", "统", 13),
    wear("闪电", "闪电", "兵", 13)
  ],
  关平: [
    ally("关羽同阵", ["关羽"], "武", 9),
    ally("刘备同阵", ["刘备"], "统", 9),
    ally("赵云同阵", ["赵云"], "智", 9),
    wear("青龙偃月刀", "青龙偃月刀", "兵", 13)
  ],
  吕玲绮: [
    ally("貂蝉同阵", ["貂蝉"], "武", 9),
    ally("董白同阵", ["董白"], "统", 9),
    ally("张辽同阵", ["张辽"], "智", 9),
    wear("方天画戟", "方天画戟", "兵", 13)
  ],
  诸葛瞻: [
    ally("诸葛亮同阵", ["诸葛亮"], "智", 9),
    ally("黄月英同阵", ["黄月英"], "统", 9),
    ally("刘禅同阵", ["刘禅"], "智", 9),
    wear("八卦阵", "八卦阵", "兵", 13)
  ],
  刘禅: [
    ally("刘备同阵", ["刘备"], "智", 9),
    ally("赵云同阵", ["赵云"], "统", 9),
    ally("诸葛瞻同阵", ["诸葛瞻"], "智", 9),
    wear("桃园结义", "桃园结义", "兵", 13)
  ],
  蜀军统领: [
    ally("关羽同阵", ["关羽"], "武", 9),
    ally("刘备同阵", ["刘备"], "统", 9),
    wear("青龙铠", "青龙铠", "智", 13)
  ],
  吴军统领: [
    ally("孙权同阵", ["孙权"], "武", 9),
    ally("甘宁同阵", ["甘宁"], "统", 9),
    wear("古锭刀", "古锭刀", "智", 11)
  ],
  魏军统领: [
    ally("曹操同阵", ["曹操"], "统", 9),
    ally("张辽同阵", ["张辽"], "统", 9),
    wear("玄武盾", "玄武盾", "智", 13)
  ],
  曹丕: [
    ally("曹操同阵", ["曹操"], "统", 9),
    ally("甄姬同阵", ["甄姬"], "统", 9),
    ally("司马懿同阵", ["司马懿"], "智", 9),
    wear("倚天剑", "倚天剑", "兵", 13),
    wear("仁王盾", "仁王盾", "武", 13),
    wear("暗度陈仓", "暗度陈仓", "统", 13)
  ],
  蔡文姬: [
    ally("曹操同阵", ["曹操"], "智", 9),
    ally("貂蝉同阵", ["貂蝉"], "统", 9),
    ally("甄姬同阵", ["甄姬"], "智", 9),
    wear("朱雀羽扇", "朱雀羽扇", "兵", 13),
    wear("八卦阵", "八卦阵", "武", 13),
    wear("的卢", "的卢", "统", 13)
  ],
  小乔: [
    ally("江东二乔", ["大乔"], "智", 10),
    ally("周郎顾曲", ["周瑜"], "智", 10),
    ally("江东同心", ["孙权"], "统", 9),
    wear("照夜白", "照夜白", "兵", 11),
    wear("顺手牵羊", "顺手牵羊", "智", 13),
    wear("听风囊", "听风囊", "智", 9)
  ],
  张角: [
    ally("黄天三公", ["张宝", "张梁"], "智", 15),
    ally("黄天部曲", ["张曼成", "黄巾统领"], "兵", 15),
    ally("广宗死敌", ["皇甫嵩"], "统", 9),
    wear("闪电", "闪电", "智", 13),
    wear("太平要术", "太平要术", "统", 11),
    wear("金麟铠", "金麟铠", "统", 11)
  ],
  董卓: [
    ally("西凉幕府", ["李儒", "牛辅"], "智", 15),
    ally("凤仪亭", ["貂蝉"], "武", 9),
    ally("废立天子", ["刘辩", "刘协"], "统", 15),
    wear("金麟铠", "金麟铠", "统", 11),
    wear("赤兔", "赤兔", "兵", 15),
    wear("方天画戟", "方天画戟", "武", 13)
  ],
  袁绍: [
    ally("官渡对垒", ["曹操"], "智", 9),
    ally("讨董盟主", ["董卓"], "兵", 8),
    ally("河北四庭", ["甄姬", "潘凤"], "统", 15),
    wear("观星囊", "观星囊", "智", 11),
    wear("青龙铠", "青龙铠", "统", 13),
    wear("金麟铠", "金麟铠", "统", 11)
  ],
  貂蝉: [
    ally("连环妙计", ["王允"], "智", 10),
    ally("凤仪亭", ["董卓"], "统", 9),
    ally("辕门射戟", ["吕布"], "兵", 10),
    wear("决斗", "决斗", "智", 13),
    wear("七星宝刀", "七星宝刀", "兵", 11),
    wear("听风囊", "听风囊", "智", 9)
  ],
  卢植: [
    ally("平乱三杰", ["皇甫嵩", "朱儁"], "统", 15),
    ally("涿郡师徒", ["刘备"], "智", 10),
    wear("行策囊", "行策囊", "智", 8),
    wear("金麟铠", "金麟铠", "统", 11)
  ],
  张曼成: [
    ally("黄天部曲", ["张角", "黄巾统领"], "统", 15),
    ally("南阳同道", ["张梁"], "武", 9),
    wear("赤霄", "赤霄", "武", 11),
    wear("白虎胄", "白虎胄", "统", 13)
  ],
  张梁: [
    ally("黄天三公", ["张角", "张宝"], "统", 15),
    ally("广宗守军", ["黄巾统领"], "武", 8),
    wear("白虎胄", "白虎胄", "武", 13),
    wear("霜华", "霜华", "武", 9)
  ],
  张宝: [
    ally("黄天三公", ["张角", "张梁"], "智", 15),
    ally("符兵列阵", ["张曼成"], "兵", 8),
    wear("闪电", "闪电", "智", 13),
    wear("听风囊", "听风囊", "智", 9)
  ],
  朱儁: [
    ally("平乱三杰", ["卢植", "皇甫嵩"], "统", 15),
    ally("长社火攻", ["皇甫嵩"], "武", 10),
    wear("霜华", "霜华", "武", 9),
    wear("汉军袍", "行军袍", "统", 8)
  ],
  皇甫嵩: [
    ally("平乱三杰", ["卢植", "朱儁"], "武", 15),
    ally("长社火攻", ["朱儁"], "统", 10),
    wear("金麟铠", "金麟铠", "统", 11),
    wear("赤霄", "赤霄", "武", 11)
  ],
  何进: [
    ally("外戚专权", ["何太后", "刘辩"], "统", 15),
    ally("诛宦之谋", ["袁绍"], "武", 9),
    wear("青龙铠", "青龙铠", "统", 13),
    wear("金麟铠", "金麟铠", "统", 11)
  ],
  刘宏: [
    ally("汉宫倾颓", ["何太后", "张让"], "统", 15),
    ally("西园新军", ["曹操"], "兵", 8),
    wear("爪黄飞电", "爪黄飞电", "统", 13),
    wear("观星囊", "观星囊", "智", 11)
  ],
  何太后: [
    ally("临朝称制", ["刘宏", "刘辩"], "智", 15),
    ally("兄妹掌朝", ["何进"], "统", 10),
    wear("听风囊", "听风囊", "智", 9),
    wear("金麟铠", "金麟铠", "统", 11)
  ],
  张让: [
    ally("十常侍乱政", ["刘宏", "何进"], "智", 15),
    ally("北邙出逃", ["刘辩"], "统", 8),
    wear("顺手牵羊", "顺手牵羊", "智", 13),
    wear("听风囊", "听风囊", "智", 9)
  ],
  李儒: [
    ally("西凉幕府", ["董卓", "牛辅"], "智", 15),
    ally("弘农旧案", ["刘辩"], "兵", 8),
    wear("暗度陈仓", "暗度陈仓", "智", 13),
    wear("观星囊", "观星囊", "智", 11)
  ],
  牛辅: [
    ally("西凉幕府", ["董卓", "李儒"], "武", 15),
    ally("河东驻军", ["董白"], "兵", 8),
    wear("青骢", "青骢", "武", 8),
    wear("白虎胄", "白虎胄", "统", 13)
  ],
  刘辩: [
    ally("少帝播迁", ["何太后", "刘协"], "智", 15),
    ally("外戚拥立", ["何进"], "兵", 8),
    wear("踏雪", "踏雪", "兵", 9),
    wear("听风囊", "听风囊", "智", 9)
  ],
  刘协: [
    ally("北邙同行", ["刘辩"], "兵", 9),
    ally("奉迎天子", ["曹操"], "统", 10),
    ally("汉室忠臣", ["王允"], "智", 9),
    wear("暗度陈仓", "暗度陈仓", "智", 13)
  ],
  董白: [
    ally("郿坞亲族", ["董卓", "牛辅"], "统", 15),
    ally("相府密谋", ["李儒"], "智", 9),
    wear("银鳞甲", "银鳞甲", "统", 9),
    wear("青骢", "青骢", "兵", 8)
  ],
  王允: [
    ally("连环妙计", ["貂蝉"], "智", 10),
    ally("诛董之谋", ["董卓"], "统", 9),
    ally("匡扶汉室", ["刘协"], "兵", 8),
    wear("七星宝刀", "七星宝刀", "智", 11)
  ],
  黄巾统领: [
    ally("黄天号令", ["张角"], "统", 8),
    ally("南阳同袍", ["张曼成"], "兵", 8),
    wear("行军袍", "行军袍", "统", 8)
  ],
  潘凤: [
    ally("冀州上将", ["袁绍"], "武", 8),
    ally("汜水关前", ["董卓"], "武", 8),
    wear("青锋", "青锋", "武", 8)
  ],
  汉军统领: [
    ally("平乱汉军", ["皇甫嵩"], "统", 8),
    ally("长社同袍", ["朱儁"], "兵", 8),
    wear("行军袍", "行军袍", "统", 8)
  ]
};

function resolvePartner(name) {
  const hero = heroes.get(name);
  return { name, key: hero?.id || null, ready: !!hero };
}

function resolveGear(name) {
  const item = gear.get(name);
  return { name, key: item?.id || null, ready: !!item, tier: item?.tier ?? null };
}

function compileBond(entry) {
  const equipment = !!entry.gearName;
  const partners = equipment ? [] : (entry.partners || []).map(resolvePartner);
  const item = equipment ? resolveGear(entry.gearName) : null;
  const pending = equipment ? !item.ready : partners.some((partner) => !partner.ready);
  const names = equipment ? [item.name] : partners.map((partner) => partner.name);
  return {
    title: entry.title,
    equipment,
    partners,
    gear: item,
    names,
    name: names.join("、"),
    key: equipment ? item.key : partners[0]?.key || null,
    pending,
    size: equipment ? 1 : partners.length + 1,
    stat: STATS[entry.stat],
    percent: entry.percent
  };
}

export const BONDS = Object.fromEntries(Object.entries(roster).map(([owner, entries]) => {
  const hero = heroes.get(owner);
  return [hero.id, entries.map(compileBond)];
}));

export function formationIds(formation, assist = []) {
  const squads = [...(formation?.starters || []), ...(formation?.reserves || [])];
  const ids = new Set(squads.filter((squad) => squad?.mainId).flatMap((squad) => [squad.mainId, ...(squad.deputyIds || [])]));
  for (const id of Array.isArray(assist) ? assist : []) {
    if (typeof id === "string" && id) ids.add(id);
  }
  return ids;
}

function memberStatus(partner, ids, helping) {
  if (!partner.ready) return "待实装";
  if (helping.has(partner.key)) return "助战";
  if (ids.has(partner.key)) return "已到位";
  return "缺少";
}

export function resolveBonds(hero, ids, assist = []) {
  const present = ids instanceof Set ? ids : new Set(ids || []);
  const helping = new Set((Array.isArray(assist) ? assist : []).filter(Boolean));
  const totals = {};
  const stats = { ...hero.stats };
  const bonds = (BONDS[hero.id] || []).map((bond) => {
    const members = bond.equipment
      ? [{
          name: bond.gear.name,
          key: bond.gear.key,
          ready: bond.gear.ready,
          status: !bond.gear.ready ? "待实装" : hero.worn?.includes(bond.gear.key) ? "已穿戴" : "未穿戴"
        }]
      : bond.partners.map((partner) => ({
          ...partner,
          status: memberStatus(partner, present, helping)
        }));
    const active = !bond.pending && (bond.equipment
      ? hero.worn?.includes(bond.gear.key) === true
      : present.has(hero.id) && bond.partners.every((partner) => partner.key && present.has(partner.key)));
    if (active) totals[bond.stat] = (totals[bond.stat] || 0) + bond.percent;
    return { ...bond, members, active };
  });
  for (const [stat, pct] of Object.entries(totals)) stats[stat] = Math.round(stats[stat] * (100 + pct) / 100);
  return { bonds, totals, stats };
}

export function bondConditionText(bond) {
  if (bond.equipment) return "穿戴 · " + bond.gear.name + (bond.pending ? "（待实装）" : "");
  return bond.size + "人同阵 · " + bond.partners.map((partner) => partner.name + (partner.ready ? "" : "（待实装）")).join("、");
}

export function bondMemberText(bond) {
  return (bond.members || []).map((member) => member.name + " " + member.status).join(" · ");
}

// 仅处理玩家养成表，固定敌人和测试基础模板不变。援军替换完成后按最终编队计算。
export function battleRoster(map, formation, assist = []) {
  const ids = formationIds(formation, assist);
  const result = { ...map };
  for (const id of ids) {
    const hero = map[id];
    if (hero?.worn && BONDS[id]) result[id] = { ...hero, stats: resolveBonds(hero, ids, assist).stats };
  }
  return result;
}

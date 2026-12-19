import { HEROES } from "./heroes.js";
import { ITEMS } from "./equipment.js";

// 每项依次为缘分名、同阵武将或本人穿戴的装备、加成属性。
const roster = {
  关羽: ["桃园同心 刘备统","并马当阳 张飞武","五虎联锋 赵云兵","华容旧义 曹操统","冷艳锯 青龙偃月刀武","千里单骑 赤兔兵"],
  张飞: ["桃园结义 刘备兵","万人之敌 关羽武","长坂断后 赵云统","义释严颜 严颜兵","燕人长矛 丈八蛇矛武","虎威 白虎胄统"],
  刘备: ["义薄云天 关羽统","涿郡旧交 张飞兵","三顾茅庐 诸葛亮智","白帝托孤 赵云统","双剑齐鸣 雌雄双股剑武","跃马檀溪 的卢兵"],
  诸葛亮: ["隆中对 刘备智","子龙听令 赵云统","赤壁借风 周瑜智","卧龙凤雏 庞统兵","羽扇纶巾 朱雀羽扇智","石兵八阵 八卦阵统"],
  赵云: ["长坂救主 刘备兵","蜀汉双璧 关羽武","当阳接应 张飞统","北伐先锋 诸葛亮智","银鞍白马 照夜玉狮兵","青釭夺剑 青釭剑武"],
  曹操: ["帐前恶来 典韦兵","谯沛同乡 夏侯惇统","十胜十败 郭嘉智","官渡争锋 袁绍统","倚天长歌 倚天剑武","宛城脱险 绝影兵"],
  典韦: ["舍身护主 曹操兵","军中比武 许褚武","濮阳突围 夏侯惇统","宛城死守 曹昂兵","古之恶来 双铁戟武","铁壁 仁王盾统"],
  郭嘉: ["知遇之恩 曹操智","辽东遗策 袁绍统","颍川同道 荀彧智","军帐谋锋 夏侯惇兵","奇谋 观星囊智","兵贵神速 爪黄飞电兵"],
  夏侯惇: ["元从宿将 曹操统","同宗骁将 夏侯渊武","濮阳血战 典韦兵","博望交锋 赵云武","刚烈无畏 玄武盾统","驰援 踏雪兵"],
  孙权: ["江东柱石 周瑜统","三世老臣 黄盖兵","兄业相承 孙策武","吴蜀结盟 刘备智","据江 玄武盾统","紫髯御马 爪黄飞电兵"],
  周瑜: ["曲有误 小乔智","江东都督 孙权统","苦肉连环 黄盖智","瑜亮争辉 诸葛亮兵","东风烈焰 朱雀羽扇智","水军统帅 青龙铠统"],
  黄盖: ["愿打愿挨 周瑜武","江东老将 孙权统","赤壁诈降 曹操智","破虏旧部 孙坚兵","烈火焚舟 赤霄武","苦肉护体 仁王盾兵"],
  张角: ["地公护法 张宝智","人公护法 张梁统","神上使 张曼成兵","广宗死敌 皇甫嵩统","苍天已死 闪电智","太平道 太平要术统"],
  董卓: ["毒谋西凉 李儒智","西凉铁骑 牛辅兵","渭阳君 董白统","凤仪亭 貂蝉武","相国威仪 金麟铠统","赤兔赠将 赤兔兵"],
  袁绍: ["官渡对垒 曹操智","外戚谋诛 何进统","讨董盟主 董卓兵","冀州旧缘 甄姬智","四世三公 观星囊智","河北雄师 青龙铠统"],
  貂蝉: ["连环妙计 王允智","凤仪亭 董卓统","辕门情深 吕布兵","月下双姝 甄姬智","借刀离间 决斗智","闭月 七星宝刀兵"],
  甄姬: ["邺城旧梦 袁绍兵","洛水相逢 曹植智","魏宫深秋 曹丕统","沉鱼闭月 貂蝉智","凌波微步 踏雪兵","翩若惊鸿 观星囊智"],
  大乔: ["江东二乔 小乔智","江东姻缘 孙策兵","托付江东 孙权统","吴中雅韵 周瑜智","国色天姿 金麟铠统","锦书 听风囊智"],
  小乔: ["江东二乔 大乔智","周郎顾曲 周瑜智","江东同心 孙权统","赤壁余音 黄盖兵","流芳 照夜白兵","天香引 顺手牵羊智"],
  卢植: ["涿郡师徒 刘备智","平乱三杰 皇甫嵩统","北军同袍 朱儁兵","经学传家 行策囊智"],
  张曼成: ["奉天承命 张角统","南阳同道 张梁武","黄巾先锋 黄巾统领兵","南阳烈火 赤霄武"],
  张梁: ["人公受命 张角统","兄弟齐心 张宝兵","广宗守军 黄巾统领武","黄天战甲 白虎胄武"],
  张宝: ["太平同道 张角智","曲阳援军 张梁统","符兵列阵 张曼成兵","地公法坛 闪电智"],
  朱儁: ["长社火攻 皇甫嵩武","平乱三杰 卢植统","汉军先锋 汉军统领兵","破围 霜华武"],
  皇甫嵩: ["长社火攻 朱儁统","平乱三杰 卢植武","广宗破敌 张角兵","汉军威仪 金麟铠统"],
  何进: ["外戚掌权 何太后统","诛宦之谋 袁绍武","拥立少帝 刘辩兵","大将军 青龙铠统"],
  刘宏: ["中平旧朝 何太后统","十常侍 张让智","西园新军 曹操兵","帝王车驾 爪黄飞电统"],
  何太后: ["垂帘听政 刘辩智","兄妹掌朝 何进统","汉宫旧梦 刘宏兵","深宫密语 听风囊智"],
  张让: ["宫中近侍 刘宏智","宫门之变 何进兵","北邙出逃 刘辩统","窃权 顺手牵羊智"],
  李儒: ["西凉谋主 董卓智","迁都之策 牛辅统","弘农旧案 刘辩兵","暗谋 暗度陈仓智"],
  牛辅: ["西凉悍将 董卓武","西凉同谋 李儒统","河东驻军 董白兵","铁骑冲阵 青骢武"],
  刘辩: ["母仪天下 何太后智","帝位更迭 刘协统","外戚拥立 何进兵","弘农归途 的卢兵"],
  刘协: ["北邙同行 刘辩兵","奉迎天子 曹操统","汉室忠臣 王允智","衣带诏 暗度陈仓智"],
  董白: ["隔代宠爱 董卓统","西凉亲眷 牛辅兵","相府密谋 李儒智","渭阳封赏 银鳞甲统"],
  王允: ["连环妙计 貂蝉智","诛董之谋 董卓统","匡扶汉室 刘协兵","藏锋 七星宝刀智"]
};

const heroes = new Map(HEROES.map(h=>[h.name,h]));
const gear = new Map(ITEMS.map(item=>[item.name,item]));
const stats = {武:"might",智:"intellect",统:"command",兵:"troops"};
export const BONDS = Object.fromEntries(Object.entries(roster).map(([owner, entries]) => {
  const hero = heroes.get(owner);
  return [hero.id, entries.map((entry,i)=>{
    const [title, spec] = entry.split(" ");
    const name = spec.slice(0,-1);
    const equipment = i >= (hero.stars===5 ? 4 : 3);
    const key = (equipment ? gear : heroes).get(name)?.id;
    return {title,name,key,equipment,stat:stats[spec.at(-1)],percent:equipment ? 8 : 5};
  })];
}));

export function formationIds(formation, assist = []) {
  const squads = [...(formation?.starters || []), ...(formation?.reserves || [])];
  const ids = new Set(squads.filter(s=>s?.mainId).flatMap(s=>[s.mainId,...(s.deputyIds || [])]));
  for (const id of Array.isArray(assist) ? assist : []) {
    if (typeof id === "string" && id) ids.add(id);
  }
  return ids;
}

export function resolveBonds(hero, ids) {
  const totals = {};
  const stats = {...hero.stats};
  const bonds = (BONDS[hero.id] || []).map(b=>{
    const active = !!b.key && (b.equipment ? hero.worn?.includes(b.key) === true : ids.has(hero.id) && ids.has(b.key));
    if (active) totals[b.stat] = (totals[b.stat] || 0) + b.percent;
    return {...b,active};
  });
  for (const [stat,pct] of Object.entries(totals)) stats[stat] = Math.round(stats[stat]*(100+pct)/100);
  return {bonds,totals,stats};
}

// 仅处理玩家养成表，固定敌人和测试基础模板不变。援军替换完成后按最终编队计算。
export function battleRoster(map, formation, assist = []) {
  const ids = formationIds(formation, assist);
  const result = {...map};
  for (const id of ids) {
    const hero = map[id];
    if (hero?.worn && BONDS[id]) result[id] = {...hero, stats:resolveBonds(hero,ids).stats};
  }
  return result;
}

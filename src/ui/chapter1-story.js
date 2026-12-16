import { CH1_ROUTE, CH1_ELITE_1, CH1_ELITE_2, CH1_BOSS } from "../core/stages.js";

const ROLES = {
  lin: "主角",
  luzhi: "卢植",
  huangfusong: "皇甫嵩",
  zhujun: "朱儁",
  zhangliang: "张梁",
  zhangbao: "张宝",
  zhangjiao: "张角",
  zhugeliang: "诸葛亮",
  liuhong: "刘宏",
  yellow: "黄巾兵"
};

const SCENES = {
  [CH1_ROUTE[0]]: {
    subtitle: "第一章　·　黄巾之乱",
    title: "第一关　官军会师",
    button: "开始战斗",
    lines: [
      ["旁白", "告别诸葛亮后，你与卢植一路北上追查大贤良师张角的踪迹。甫入颍川地界，远处已是烽烟蔽日。", "lin", "luzhi"],
      ["皇甫嵩", "来者可是卢尚书？没想到会在颍川前线重逢。这位年轻朋友又是何方高人？", "luzhi", "huangfusong"],
      ["卢植", "皇甫将军、朱将军别来无恙。这位是我生死之交，此行专为查明黄巾背后异变而来。", "luzhi", "huangfusong"],
      ["朱儁", "说来也怪。近来黄巾贼势暴涨，排兵布阵竟隐隐透着一股说不出的诡谲，绝非寻常流民可比。", "lin", "zhujun"],
      ["主角", "（连久经沙场的汉廷名帅都察觉到了异常……看来张角那边，果然藏着反贼的线索。）", "lin", "zhujun"],
      ["皇甫嵩", "前方黄巾前哨已逼近营门！既是一路同道，便请随我与朱儁共破贼阵，直取广宗！", "lin", "huangfusong"]
    ]
  },
  [CH1_ELITE_1]: {
    subtitle: "第一章　·　黄巾之乱",
    title: "第四关　广宗外营",
    button: "开始战斗",
    lines: [
      ["旁白", "联军连克颍川、长社，兵锋直逼广宗外营。一声怒喝震落林间尘土，人公将军张梁提拳拦在阵前。", "lin", "zhangliang"],
      ["张梁", "汉室走狗，竟敢一路杀到广宗门前！今日便叫你们见识人公将军的铁拳！", "luzhi", "zhangliang"],
      ["主角", "张梁！你们大贤良师究竟是什么人？为什么黄巾军的实力会突然变得如此反常？", "lin", "zhangliang"],
      ["张梁", "哈哈！大兄得天外奇人指点，参透天机，苍天已死、黄天当立，岂是你们这些凡夫俗子能揣度的！", "lin", "zhangliang"],
      ["主角", "天外奇人？！……卢植，果然有人在暗中指点张角！先拿下张梁，逼问出那人的下落！", "lin", "luzhi"]
    ]
  },
  [CH1_ELITE_2]: {
    subtitle: "第一章　·　黄巾之乱",
    title: "第七关　地公法坛",
    button: "开始战斗",
    lines: [
      ["旁白", "踏破外营，前路忽起浓雾。下曲阳道上符纸漫天飞舞，地公将军张宝立于高坛之上冷冷俯视。", "lin", "zhangbao"],
      ["张宝", "连二哥都未能拦住你们么……也罢，且尝尝我新悟出的地缚妖符！", "luzhi", "zhangbao"],
      ["卢植", "小心！这符阵灵压远胜寻常道术，绝非世间原有的法门。", "luzhi", "zhangbao"],
      ["张宝", "好眼力！昔日那位黑衣异客亲赴广宗献策，助我太平道逆转命数。你们挡不住天命所归！", "lin", "zhangbao"],
      ["主角", "黑衣异客……看来真正搅乱历史的反贼，就在广宗深处！破了这法坛，我们去会会张角！", "lin", "zhangbao"]
    ]
  },
  [CH1_BOSS]: {
    subtitle: "第一章　·　黄巾之乱",
    title: "第九关　广宗决战",
    button: "开始战斗",
    lines: [
      ["旁白", "雷云压城，广宗大营祭坛之上电光游走。张角手持九节杖傲立中央，左右正是重整旗鼓的张梁与张宝。", "lin", "zhangjiao"],
      ["张梁", "大兄，就是他们一路打上来的！今日咱们三兄弟齐心，定叫汉军有来无回！", "zhangliang", "zhangjiao"],
      ["张宝", "地缚已成，天雷将至。谁也休想再前进一步！", "zhangbao", "zhangjiao"],
      ["主角", "张角！你究竟是不是从后世混入这段历史的“反贼”？把一切都说清楚！", "lin", "zhangjiao"],
      ["张角", "后世反贼？可笑！吾本巨鹿医者，行医济世十六载，眼见汉室腐朽、饿殍遍野，方才振臂一呼！", "lin", "zhangjiao"],
      ["张角", "纵使那位神秘来客曾予我异术与奇策，那也是天借我手倾覆腐汉！废话少说，接我苍天雷罚！", "lin", "zhangjiao"]
    ]
  },
  "yellow-9-end": {
    subtitle: "第一章　·　黄巾之乱",
    title: "尾声　广宗余雷",
    button: "第一章完",
    ending: true,
    lines: [
      ["旁白", "九天惊雷骤歇，祭坛崩裂。张梁、张宝力竭倒地，张角拄着断杖单膝跪在焦土之中，黄巾大旗轰然折断。", "lin", "zhangjiao"],
      ["主角", "结束了……张角，告诉我，你到底是不是孔明口中的那名反贼？", "lin", "zhangjiao"],
      ["张角", "咳咳……我早就说过，我只是巨鹿张角。你口中那个来自异世的人……并不是我。", "lin", "zhangjiao"],
      ["旁白", "你凝视着她的双眼——那里没有丝毫穿越者的熟稔与疏离，只有乱世医者燃尽性命后的不甘与悲凉。", "lin", "zhangjiao"],
      ["张角", "起义前夜，确有一名自称“逆命者”的黑衣人造访广宗。他洞悉汉军动向，又将异界兵策与妖符之力授我……", "lin", "zhangjiao"],
      ["张角", "我明知他另有所图，却仍想借他的力掀翻这座腐朽的江山……到头来，太平道终究只是他搅乱天下的引子么……", "lin", "zhangjiao"],
      ["旁白", "话音落下，张角闭上了双眼。一阵清风拂过焦土，羽扇轻摇，诸葛亮的身影自烟尘中现身。", "lin", "zhugeliang"],
      ["诸葛亮", "看来我来迟了一步，却也证实了最坏的猜测。张角并非反贼本人，只是被反贼暗中影响、催熟的棋子。", "lin", "zhugeliang"],
      ["主角", "她临死前提到了“逆命者”。那家伙利用黄巾之乱牵制住所有人的目光，现在已经逃到哪儿去了？", "lin", "zhugeliang"],
      ["诸葛亮", "祭坛上残留的客星异气早已西去，轨迹直指大汉都城——洛阳！", "lin", "zhugeliang"],
      ["旁白", "话音未落，一骑快马撕破暮色直冲大营，信使翻身滚落马背，高举染尘的八百里加急密报。", "luzhi", "huangfusong"],
      ["皇甫嵩", "什么？！怎么会如此突然……诸位，洛阳急报——", "luzhi", "huangfusong"],
      ["皇甫嵩", "大汉天子刘宏……驾崩了！", "lin", "huangfusong"],
      ["主角", "刘宏驾崩？！等等，历史上汉灵帝明明是在黄巾平定数年后才病逝的，怎么现在就——", "lin", "zhugeliang"],
      ["诸葛亮", "天子骤崩，历史果然被强行加速了。大将军何进、十常侍、还有虎视眈眈的西凉董卓……洛阳顷刻便要大乱。", "lin", "zhugeliang"],
      ["诸葛亮", "那名反贼已经先我们一步落子京师。收拾行装吧——下一站，洛阳！", "lin", "zhugeliang"]
    ]
  }
};

export function hasChapter1Story(sceneKey) {
  return Object.hasOwn(SCENES, sceneKey);
}

export function showChapter1Story(sceneKey, name, done, exit) {
  const scene = SCENES[sceneKey];
  if (!scene) return done();
  const { lines, subtitle, title, button, ending } = scene;
  const d = document.createElement("dialog");
  d.className = "story finale guangzong";
  d.setAttribute("aria-label", subtitle + " · " + title);
  d.innerHTML = `<header><div><small>${subtitle}</small><h2>${title}</h2></div>
    ${ending ? "" : '<button data-exit>返回首页</button>'}</header>
    <img class="actor left" alt=""><img class="actor right" alt="">
    <section class="speech" aria-live="polite"><div><b></b><small></small></div><p></p>
    <footer><button data-prev>上一步</button><button data-skip>跳过剧情</button><button data-next></button></footer></section>`;
  const next = d.querySelector("[data-next]");
  let page = 0;
  function render() {
    const [speaker, text, ...ids] = lines[page];
    d.querySelectorAll(".actor").forEach((img, i) => {
      const id = ids[i];
      img.src = id === "lin" ? "./assets/story/lin.png"
        : id === "yellow" ? "./assets/story/yellow.png"
        : "./assets/portraits/" + id + ".png";
      const role = ROLES[id];
      img.classList.toggle("quiet", speaker !== "旁白" && speaker !== role);
    });
    d.querySelector("b").textContent = speaker === "主角" ? name : speaker;
    d.querySelector("p").textContent = text;
    d.querySelector(".speech small").textContent = (page + 1) + " / " + lines.length;
    d.querySelector("[data-prev]").disabled = !page;
    next.textContent = page + 1 < lines.length ? "继续　›" : button;
    next.focus({ preventScroll: true });
  }
  function finish(callback) {
    if (!d.open) return;
    d.close();
    d.remove();
    callback();
  }
  d.oncancel = e => { e.preventDefault(); finish(ending ? done : exit); };
  d.onclick = e => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    if (b.hasAttribute("data-exit")) return finish(exit);
    if (b.hasAttribute("data-prev")) page--;
    else if (b.hasAttribute("data-skip") || page + 1 === lines.length) return finish(done);
    else page++;
    render();
  };
  document.body.append(d);
  d.showModal();
  render();
}

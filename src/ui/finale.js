const approach = [
  ["旁白", "山口忽然响起三声鼓。黄巾军从两侧林中涌出，封死了来路。再退一步，就是断崖。", "luzhi", "zhangmancheng"],
  ["张曼成", "连破六关，好本事！怎么不走了？再往前一步，便是万丈深渊。", "luzhi", "zhangmancheng"],
  ["卢植", "别往下看。待会儿我去引开张曼成，你沿着崖边走。", "luzhi", "zhangmancheng"],
  ["主角", "那条小路上也全是黄巾。卢植，我们一起走！", "lin", "luzhi"],
  ["张曼成", "一个也别放走！", "luzhi", "zhangmancheng"],
  ["旁白", "一阵东风卷过山口。黄巾军的大旗猛地倒向一侧，露出旗后一柄轻摇的羽扇。", "lin", "zhugeliang"],
  ["诸葛亮", "两位，久等了。", "lin", "zhugeliang"],
  ["主角", "孔明！你可真会挑时候！", "lin", "zhugeliang"],
  ["诸葛亮", "卢植，照应身后。此阵由我打头，随我冲出去！", "luzhi", "zhugeliang"]
];

const ending = [
  ["旁白", "鼓声戛然而止。张曼成倒在折断的军旗下，气息已绝。余下的黄巾军四散而逃。", "lin", "luzhi"],
  ["主角", "孔明，这回总能告诉我了吧？你把我召来，黄巾军又一路追杀我们……这到底是怎么回事？", "lin", "zhugeliang"],
  ["诸葛亮", "那夜我观星，见一颗客星侵入天枢。再推演时，原本该发生的事，竟一件件变了。", "lin", "zhugeliang"],
  ["诸葛亮", "有人混入了这段历史。自这名反贼现身，天下便偏离了原有的轨迹。", "lin", "zhugeliang"],
  ["主角", "如果一直这样下去呢？", "lin", "zhugeliang"],
  ["诸葛亮", "若不能找到他、将他斩杀，你熟知的历史就会彻底消失。你也再回不了自己的时代。", "lin", "zhugeliang"],
  ["主角", "回不去……那我的家人呢？还有我认识的那些人？", "lin", "zhugeliang"],
  ["诸葛亮", "覆巢之下，焉有完卵。对后世而言，那便是末日。", "lin", "zhugeliang"],
  ["诸葛亮", "这些天我四处追查，始终摸不到他的行踪。你来自后世，想必读过这段历史。依你看，谁最可疑？", "lin", "zhugeliang"],
  ["主角", "黄巾军口口声声说的“大贤良师”……难道是张角？", "lin", "zhugeliang"],
  ["诸葛亮", "张角……有这个可能。眼下只能请你去查清他的底细。若证实是他，务必亲手将他斩杀。", "lin", "zhugeliang"],
  ["主角", "可我连这个时代的路都认不全，为什么偏偏要我动手？", "lin", "zhugeliang"],
  ["诸葛亮", "因为只有来自后世的人，才有能力斩杀这名反贼。纵然我能寻到他，也无力替你做这件事。", "lin", "zhugeliang"],
  ["诸葛亮", "我还得再走一趟，查查客星的来处。等有了眉目，我自会回来与你们会合。", "lin", "zhugeliang"],
  ["主角", "那就说定了。下次见面，你可得告诉我回家的路。", "lin", "zhugeliang"],
  ["旁白", "羽扇轻轻一挥，诸葛亮的身影消失在暮色中。山道尽头，卢植正等着你。", "lin", "luzhi"]
];

export function showFinale(name, won, done, exit) {
  const lines = won ? ending : approach;
  const d = document.createElement("dialog");
  d.className = "story finale";
  d.setAttribute("aria-label", won ? "初临三国 · 尾声" : "初临三国 · 张曼成");
  d.innerHTML = `<header><div><small>序章　·　初临三国</small><h2>${won ? "尾声" : "第七关　张曼成"}</h2></div>
    ${won ? "" : '<button data-exit>返回首页</button>'}</header>
    <img class="actor left" alt=""><img class="actor right" alt="">
    <section class="speech" aria-live="polite"><div><b></b><small></small></div><p></p>
    <footer><button data-prev>上一步</button><button data-skip>跳过剧情</button><button data-next></button></footer></section>`;
  const next = d.querySelector("[data-next]");
  let page = 0;
  function render() {
    const [speaker, text, ...ids] = lines[page];
    d.querySelectorAll(".actor").forEach((img, i) => {
      const id = ids[i];
      img.src = id === "lin" ? "./assets/story/lin.png" : "./assets/portraits/" + id + ".png";
      const role = { lin:"主角", luzhi:"卢植", zhangmancheng:"张曼成", zhugeliang:"诸葛亮" }[id];
      img.classList.toggle("quiet", speaker !== "旁白" && speaker !== role);
    });
    d.querySelector("b").textContent = speaker === "主角" ? name : speaker;
    d.querySelector("p").textContent = text;
    d.querySelector(".speech small").textContent = (page + 1) + " / " + lines.length;
    d.querySelector("[data-prev]").disabled = !page;
    next.textContent = page + 1 < lines.length ? "继续　›" : won ? "序章完" : "开始战斗";
    next.focus({ preventScroll:true });
  }
  function finish(callback) {
    if (!d.open) return;
    d.close();
    d.remove();
    callback();
  }
  d.oncancel = e => { e.preventDefault(); finish(won ? done : exit); };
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

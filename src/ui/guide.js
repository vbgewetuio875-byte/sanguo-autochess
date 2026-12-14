// 每段对白只在用户继续后推进。存档在各段之间记录进度。
export function dialogue(lines, done, reward = "") {
  const d = document.createElement("dialog");
  d.className = "guide-talk";
  d.oncancel = e => e.preventDefault();
  document.body.append(d);
  d.innerHTML = '<img alt=""><section><strong></strong><p></p><small></small><button data-next>继续 ›</button></section>';
  const next = d.querySelector("button");
  let index = 0;
  function render() {
    const [name, text, image] = lines[index];
    const img = d.querySelector("img");
    img.hidden = !image;
    if (image) img.src = image === "yellow" ? "./assets/story/yellow.png" : "./assets/portraits/" + image + ".png";
    d.querySelector("strong").textContent = name;
    d.querySelector("p").textContent = text;
    d.querySelector("small").textContent = index === 0 ? reward : "";
    d.setAttribute("aria-label", name);
  }
  next.onclick = () => {
    if (++index < lines.length) return render();
    d.close();
    d.remove();
    done();
  };
  render();
  d.showModal();
}

// 直接操作游戏原按钮，避免重复实现招募和编队交互。
export function guideButton(root, selector, message) {
  const target = root.querySelector(selector);
  const others = [...root.querySelectorAll("button,input")].filter(el => el !== target && !el.inert);
  for (const el of others) el.inert = true;
  const hint = document.createElement("div");
  hint.className = "guide-hint";
  hint.setAttribute("role", "status");
  hint.textContent = message;
  root.append(hint);
  target.classList.add("guide-target");
  target.focus({preventScroll:true});
  function place() {
    const rect = target.getBoundingClientRect();
    hint.style.top = (rect.top > innerHeight * .45 ? rect.top - hint.offsetHeight - 14 :
      Math.min(innerHeight - hint.offsetHeight - 10, rect.bottom + 14)) + "px";
    hint.style.left = Math.max(8, Math.min(innerWidth - hint.offsetWidth - 8,
      rect.left + (rect.width - hint.offsetWidth)/2)) + "px";
  }
  place();
  window.addEventListener("resize", place);
  target.addEventListener("click", () => {
    for (const el of others) el.inert = false;
    hint.remove();
    target.classList.remove("guide-target");
    window.removeEventListener("resize", place);
  }, { once:true, capture:true });
}

export function stageMenu({ secondOnly, first, second, left, ready, close }) {
  const d = document.createElement("dialog");
  d.className = "training guide-stages";
  d.innerHTML = `<header><h2>序章 · 黄巾追兵</h2>${secondOnly ? "" : "<button aria-label='关闭'>×</button>"}</header>
    ${secondOnly ? "" : '<button data-first>第一关 · 陌路初逢</button>'}
    <button data-second ${!left || !ready ? "disabled" : ""}>第二关 · 追兵再至</button>
    <p>${!ready ? "请先在编队中上阵主将" : "今日剩余挑战 " + left + " 次"}</p>`;
  document.body.append(d);
  d.oncancel = e => { if (secondOnly) e.preventDefault(); };
  d.onclose = () => { d.remove(); if (!d.returnValue) close(); };
  d.onclick = e => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    if (b.hasAttribute("data-first")) { d.close("first"); first(); }
    else if (b.hasAttribute("data-second")) { d.close("second"); second(); }
    else d.close();
  };
  d.showModal();
  if (secondOnly) d.querySelector("[data-second]").classList.add("guide-target");
}

import { profiles } from "../storage/profiles.js";

export function selectProfile(start, resume) {
  const d = document.createElement("dialog");
  d.className = "training profiles";
  d.setAttribute("aria-label", "本地存档");
  d.oncancel = e => { e.preventDefault(); list(); };
  document.body.append(d);
  d.showModal();
  let saves;

  function report(error) {
    d.querySelector("[role=alert]").textContent = error instanceof DOMException
      ? "无法读写本地存档，请检查浏览器存储权限和可用空间。" : error.message;
  }

  function enter(index, slot, fresh = false) {
    const storage = saves.open(index, slot.id);
    d.close();
    d.remove();
    start(slot.name, storage, slot.avatar, fresh, slot.id);
  }

  function edit(index, slot) {
    d.innerHTML = `<form>
      <h2>${slot ? "删除存档" : "新建存档"} · 其${"一二三"[index]}</h2>
      ${slot ? '<p>确认删除「<b></b>」的全部进度？删除后无法恢复。</p>' :
        '<label>主角姓名<input name="hero" required autocomplete="off" placeholder="请输入 1 至 12 个字符"></label>'}
      <p role="alert"></p>
      <div><button type="button">取消</button>
      <button type="submit" class="${slot ? "erase" : "begin"}">${slot ? "确认删除" : "进入序章"}</button></div>
    </form>`;
    if (slot) d.querySelector("b").textContent = slot.name;
    d.querySelector("[type=button]").onclick = list;
    d.querySelector("input, button").focus();
    d.querySelector("form").onsubmit = e => {
      e.preventDefault();
      try {
        if (slot) {
          saves.remove(index, slot.id);
          list();
        } else {
          enter(index, saves.create(index, d.querySelector("input").value), true);
        }
      } catch (error) { report(error); }
    };
  }

  function list() {
    d.innerHTML = `<header><h2>三国主副将</h2><span>本地存档</span></header>
      <div class="slots"></div><footer></footer><p role="alert"></p>`;
    try {
      saves = profiles(localStorage);
      const slots = saves.list();
      const index = slots.findIndex(slot => resume && slot?.id === resume);
      resume = null;
      if (index >= 0) return enter(index, slots[index]);
      slots.forEach((slot, i) => {
        const row = document.createElement("div");
        row.innerHTML = `<small>其${"一二三"[i]}</small><b></b>
          <button class="begin">${slot ? "继续游戏" : "新建存档"}</button>
          ${slot ? '<button class="erase">删除</button>' : ""}`;
        row.querySelector("b").textContent = slot?.name ?? "空存档";
        row.querySelector(".begin").onclick = () => {
          try { slot ? enter(i, slot) : edit(i, null); }
          catch (error) { list(); report(error); }
        };
        if (slot) row.querySelector(".erase").onclick = () => edit(i, slot);
        if (slot?.damaged) {
          row.querySelector(".begin").disabled = true;
          row.querySelector(".erase").remove();
        }
        d.querySelector(".slots").append(row);
      });
      d.querySelector("footer").textContent = slots.every(Boolean)
        ? "三个存档位已满。请先删除一个旧档，再创建新档。"
        : "进度自动保存在当前浏览器，清除网站数据会删除存档。";
      d.querySelector(".begin").focus();
    } catch (error) { report(error); }
  }
  list();
}

import { playerProgress } from "../core/player.js";
import { profiles, MAX_BACKUP_BYTES } from "../storage/profiles.js";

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

  function download(index,slot) {
    try {
      const file = saves.exportFile(index,slot.id);
      const url = URL.createObjectURL(new Blob([file],{type:"application/json"}));
      const link = document.createElement("a");
      link.href = url;
      const stamp = new Date().toISOString().replace(/\D/g,"").slice(0,14);
      link.download = "三国红颜录-" + slot.name.replace(/[^\p{L}\p{N}_-]/gu,"_") + "-" + stamp + ".json";
      d.append(link);
      link.click();
      link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      d.querySelector("footer").textContent = "已请求下载，请在下载列表中确认保存，再把 JSON 文件传到新设备。";
    } catch (error) { report(error); }
  }

  async function preview(index,input) {
    const file = input.files[0];
    if (!file) return;
    input.value = "";
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error("存档文件不能超过 1 MB。");
      const text = await file.text();
      if (!input.isConnected) return;
      const {name,training,exportedAt} = saves.inspect(text);
      const cleared = Object.values(training.stages).filter(s=>s.cleared).length;
      d.innerHTML = `<form>
        <h2>导入存档 · 其${"一二三"[index]}</h2>
        <p><b></b>　${playerProgress(training).label}</p>
        <p>通关 ${cleared} 关　武将 ${training.owned.length} 名　装备 ${Object.keys(training.gear).length} 件</p>
        <footer>导出时间　${new Date(exportedAt).toLocaleString()}<br>导入后独立保存，两个设备的进度不会自动同步。</footer>
        <p role="alert"></p>
        <div><button type="button">取消</button><button type="submit" class="begin">确认导入</button></div>
      </form>`;
      d.querySelector("b").textContent = name;
      d.querySelector("[type=button]").onclick = list;
      d.querySelector("[type=button]").focus();
      d.querySelector("form").onsubmit = e => {
        e.preventDefault();
        try {
          saves.importFile(index,text);
          list();
          d.querySelector("footer").textContent = "已导入「" + name + "」，点击继续游戏即可读取。";
          d.querySelectorAll(".slots .begin")[index].focus();
        } catch (error) { report(error); }
      };
    } catch (error) { if (input.isConnected) report(error); }
  }

  function list() {
    d.innerHTML = `<header><h2>三国红颜录</h2><span>本地存档</span></header>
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
          ${slot ? '<button class="export-save">导出</button><button class="erase">删除</button>' :
            '<button class="import-save">导入</button><input hidden type="file" accept=".json,application/json" aria-label="选择存档文件">'}`;
        row.querySelector("b").textContent = slot?.name ?? "空存档";
        row.querySelector(".begin").onclick = () => {
          try { slot ? enter(i, slot) : edit(i, null); }
          catch (error) { list(); report(error); }
        };
        if (slot) row.querySelector(".erase").onclick = () => edit(i, slot);
        if (!slot) {
          const input = row.querySelector("input");
          row.querySelector(".import-save").onclick = () => input.click();
          input.onchange = () => preview(i,input);
        } else row.querySelector(".export-save").onclick = () => download(i,slot);
        if (slot?.damaged) {
          row.querySelector(".export-save").remove();
          row.querySelector(".begin").disabled = true;
          row.querySelector(".erase").remove();
        }
        d.querySelector(".slots").append(row);
      });
      d.querySelector("footer").textContent = slots.every(Boolean)
        ? "三个存档位已满。可先导出备份，删除旧档腾出空位后再新建或导入。"
        : "进度保存在当前浏览器。换设备时先导出 JSON 文件，再在新设备的空存档位导入。";
      d.querySelector(".begin").focus();
    } catch (error) { report(error); }
  }
  list();
}

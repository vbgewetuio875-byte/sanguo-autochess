import { playerProgress } from "../core/player.js";
import { profiles, MAX_BACKUP_BYTES } from "../storage/profiles.js";
import { api, detectOnlineMode } from "../api/client.js";

function triggerDownload(dialog, filename, jsonText) {
  const url = URL.createObjectURL(new Blob([jsonText], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  dialog.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function selectProfile(start, resume) {
  const d = document.createElement("dialog");
  d.className = "training profiles";
  d.setAttribute("aria-label", "存档管理");
  let currentBack = () => {};
  d.oncancel = e => { e.preventDefault(); currentBack(); };
  document.body.append(d);
  d.showModal();

  function report(error) {
    const el = d.querySelector("[role=alert]");
    if (!el) return;
    el.textContent = error instanceof DOMException
      ? "无法读写本地存档，请检查浏览器存储权限和可用空间。" : (error?.message || String(error));
  }

  // ===== 离线本地存档模式（兼容 GitHub Pages 与本地测试） =====
  function startLocalMode() {
    d.setAttribute("aria-label", "本地存档");
    let saves;
    currentBack = listLocal;

    function enter(index, slot, fresh = false) {
      const storage = saves.open(index, slot.id);
      d.close();
      d.remove();
      start(slot.name, storage, slot.avatar, fresh, slot.id, null);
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
      d.querySelector("[type=button]").onclick = listLocal;
      d.querySelector("input, button").focus();
      d.querySelector("form").onsubmit = e => {
        e.preventDefault();
        try {
          if (slot) {
            saves.remove(index, slot.id);
            listLocal();
          } else {
            enter(index, saves.create(index, d.querySelector("input").value), true);
          }
        } catch (error) { report(error); }
      };
    }

    function download(index, slot) {
      try {
        const file = saves.exportFile(index, slot.id);
        const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
        const filename = "三国红颜录-" + slot.name.replace(/[^\p{L}\p{N}_-]/gu, "_") + "-" + stamp + ".json";
        triggerDownload(d, filename, file);
        d.querySelector("footer").textContent = "已请求下载，请在下载列表中确认保存，再把 JSON 文件传到新设备。";
      } catch (error) { report(error); }
    }

    async function preview(index, input) {
      const file = input.files[0];
      if (!file) return;
      input.value = "";
      try {
        if (file.size > MAX_BACKUP_BYTES) throw new Error("存档文件不能超过 1 MB。");
        const text = await file.text();
        if (!input.isConnected) return;
        const { name, training, exportedAt } = saves.inspect(text);
        const cleared = Object.values(training.stages).filter(s => s.cleared).length;
        d.innerHTML = `<form>
          <h2>导入存档 · 其${"一二三"[index]}</h2>
          <p><b></b>　${playerProgress(training).label}</p>
          <p>通关 ${cleared} 关　武将 ${training.owned.length} 名　装备 ${Object.keys(training.gear).length} 件</p>
          <footer>导出时间　${new Date(exportedAt).toLocaleString()}<br>导入后独立保存，两个设备的进度不会自动同步。</footer>
          <p role="alert"></p>
          <div><button type="button">取消</button><button type="submit" class="begin">确认导入</button></div>
        </form>`;
        d.querySelector("b").textContent = name;
        d.querySelector("[type=button]").onclick = listLocal;
        d.querySelector("[type=button]").focus();
        d.querySelector("form").onsubmit = e => {
          e.preventDefault();
          try {
            saves.importFile(index, text);
            listLocal();
            d.querySelector("footer").textContent = "已导入「" + name + "」，点击继续游戏即可读取。";
            d.querySelectorAll(".slots .begin")[index].focus();
          } catch (error) { report(error); }
        };
      } catch (error) { if (input.isConnected) report(error); }
    }

    function listLocal() {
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
            catch (error) { listLocal(); report(error); }
          };
          if (slot) row.querySelector(".erase").onclick = () => edit(i, slot);
          if (!slot) {
            const input = row.querySelector("input");
            row.querySelector(".import-save").onclick = () => input.click();
            input.onchange = () => preview(i, input);
          } else row.querySelector(".export-save").onclick = () => download(i, slot);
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
    listLocal();
  }

  // ===== 联网云存档与服务端权威模式 =====
  function startOnlineMode() {
    d.setAttribute("aria-label", "云端账号与存档");
    let currentUser = null;
    let authMode = "login";

    function showAuth(notice = "") {
      currentBack = () => {};
      const isReg = authMode === "register";
      d.innerHTML = `<header><h2>三国红颜录</h2><span class="online-badge">联网服</span></header>
        <div class="auth-tabs" role="tablist">
          <button type="button" data-auth-tab="login" aria-pressed="${!isReg}">账号登录</button>
          <button type="button" data-auth-tab="register" aria-pressed="${isReg}">注册新账号</button>
        </div>
        <form>
          <label>账号<input name="username" required autocomplete="username" minlength="3" maxlength="20" placeholder="3 至 20 位中英文、数字或下划线"></label>
          <label>密码<input name="password" type="password" required autocomplete="${isReg ? "new-password" : "current-password"}" minlength="6" maxlength="72" placeholder="至少 6 位密码"></label>
          ${isReg ? '<label>确认密码<input name="confirm" type="password" required autocomplete="new-password" minlength="6" maxlength="72" placeholder="再次输入密码"></label>' : ""}
          <p role="alert"></p>
          <div><button type="submit" class="begin">${isReg ? "注册并进入" : "登录游戏"}</button></div>
        </form>
        <footer>${notice || "云端权威存档模式：支持手机与电脑跨设备同步进度，所有战斗、招募与奖励由服务器实时结算。"}</footer>`;

      d.querySelectorAll("[data-auth-tab]").forEach(btn => {
        btn.onclick = () => {
          authMode = btn.dataset.authTab;
          showAuth();
        };
      });
      d.querySelector("input[name=username]")?.focus();
      d.querySelector("form").onsubmit = async e => {
        e.preventDefault();
        const form = e.currentTarget;
        const submitBtn = form.querySelector("[type=submit]");
        const username = form.elements.username.value;
        const password = form.elements.password.value;
        if (isReg && password !== form.elements.confirm.value) {
          report(new Error("两次输入的密码不一致"));
          return;
        }
        submitBtn.disabled = true;
        report({ message: "" });
        try {
          const res = isReg
            ? await api.register(username, password)
            : await api.login(username, password);
          currentUser = res.user;
          await listCloud();
        } catch (error) {
          submitBtn.disabled = false;
          report(error);
        }
      };
    }

    function enterCloud(save, fresh = false) {
      d.close();
      d.remove();
      start(save.name, null, save.avatar || "", fresh, save.id, {
        online: true,
        user: currentUser,
        save
      });
    }

    function editCloud(index, slot) {
      currentBack = listCloud;
      d.innerHTML = `<form>
        <h2>${slot ? "删除云端存档" : "新建云端存档"} · 其${"一二三"[index]}</h2>
        ${slot ? '<p>确认删除云端存档「<b></b>」的全部进度？删除后无法恢复。</p>' :
          '<label>主角姓名<input name="hero" required autocomplete="off" maxlength="12" placeholder="请输入 1 至 12 个字符"></label>'}
        <p role="alert"></p>
        <div><button type="button">取消</button>
        <button type="submit" class="${slot ? "erase" : "begin"}">${slot ? "确认删除" : "进入序章"}</button></div>
      </form>`;
      if (slot) d.querySelector("b").textContent = slot.name;
      d.querySelector("[type=button]").onclick = listCloud;
      d.querySelector("input, button").focus();
      d.querySelector("form").onsubmit = async e => {
        e.preventDefault();
        const btn = d.querySelector("[type=submit]");
        btn.disabled = true;
        try {
          if (slot) {
            await api.deleteSave(slot.id);
            await listCloud();
          } else {
            const res = await api.createSave(index, d.querySelector("input").value);
            enterCloud(res.save, true);
          }
        } catch (error) {
          btn.disabled = false;
          report(error);
        }
      };
    }

    async function downloadCloud(slot) {
      try {
        const data = await api.exportSave(slot.id);
        const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
        const filename = "三国红颜录-" + slot.name.replace(/[^\p{L}\p{N}_-]/gu, "_") + "-" + stamp + ".json";
        triggerDownload(d, filename, JSON.stringify(data));
        const footer = d.querySelector("footer");
        if (footer) footer.textContent = "已导出云端备份 JSON 文件。";
      } catch (error) {
        report(error);
      }
    }

    async function listCloud() {
      currentBack = listCloud;
      d.innerHTML = `<header><h2>三国红颜录</h2><span class="online-badge">云端存档</span></header>
        <div class="auth-bar"><span>当前账号：<strong></strong></span><button type="button" data-logout>退出登录</button></div>
        <div class="slots"><p>正在读取云端存档…</p></div>
        <footer></footer><p role="alert"></p>`;
      d.querySelector(".auth-bar strong").textContent = currentUser?.username || "";
      d.querySelector("[data-logout]").onclick = async () => {
        try { await api.logout(); } catch { /* ignore */ }
        currentUser = null;
        showAuth("已退出登录，请重新登录账号。");
      };
      try {
        const { slots } = await api.listSaves();
        const resumeSlot = resume ? slots.find(s => s && s.id === resume) : null;
        resume = null;
        if (resumeSlot) {
          const opened = await api.openSave(resumeSlot.id);
          return enterCloud(opened.save, false);
        }
        const slotsEl = d.querySelector(".slots");
        slotsEl.innerHTML = "";
        slots.forEach((slot, i) => {
          const row = document.createElement("div");
          row.innerHTML = `<small>其${"一二三"[i]}</small><b></b>
            <button class="begin">${slot ? "继续游戏" : "新建存档"}</button>
            ${slot ? '<button class="export-save">导出</button><button class="erase">删除</button>' : ""}`;
          const b = row.querySelector("b");
          if (slot) {
            b.textContent = slot.name;
            const meta = document.createElement("span");
            meta.className = "slot-meta";
            meta.textContent = `${slot.playerLabel} · 通关 ${slot.clearedCount} · 武将 ${slot.ownedCount}`;
            b.append(meta);
          } else {
            b.textContent = "空存档";
          }
          row.querySelector(".begin").onclick = async e => {
            if (!slot) return editCloud(i, null);
            const btn = e.currentTarget;
            btn.disabled = true;
            try {
              const opened = await api.openSave(slot.id);
              enterCloud(opened.save, false);
            } catch (error) {
              btn.disabled = false;
              report(error);
            }
          };
          if (slot) {
            row.querySelector(".export-save").onclick = () => downloadCloud(slot);
            row.querySelector(".erase").onclick = () => editCloud(i, slot);
          }
          slotsEl.append(row);
        });
        d.querySelector("footer").textContent =
          "联网权威模式：所有进度实时保存在云端服务器，换设备登录同一账号即可继续游戏。";
        d.querySelector(".begin")?.focus();
      } catch (error) {
        if (error?.status === 401) {
          currentUser = null;
          showAuth("登录状态已过期，请重新登录。");
          return;
        }
        report(error);
      }
    }

    (async () => {
      d.innerHTML = `<header><h2>三国红颜录</h2><span class="online-badge">联网服</span></header>
        <p style="margin:18px 0">正在连接服务器…</p><p role="alert"></p>`;
      try {
        const res = await api.me();
        currentUser = res.user;
        await listCloud();
      } catch {
        showAuth();
      }
    })();
  }

  // 检测后端是否在线：在线则启用云端账号与权威模式，否则无缝回退本地存档
  detectOnlineMode().then(online => {
    if (!d.isConnected) return;
    if (online) startOnlineMode();
    else startLocalMode();
  });
}

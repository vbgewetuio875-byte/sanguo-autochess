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

  // ===== 联网云存档与服务端权威模式（每账号单存档，直进游戏） =====
  function startOnlineMode() {
    d.setAttribute("aria-label", "云端账号登录");
    let currentUser = null;
    let authMode = "login";

    function enterCloud(save, fresh = false) {
      d.close();
      d.remove();
      start(save.name, null, save.avatar || "", fresh, save.id, {
        online: true,
        user: currentUser,
        save
      });
    }

    function showCreateHero() {
      currentBack = () => {};
      d.innerHTML = `<header><h2>创建主角</h2><span class="online-badge">联网服</span></header>
        <div class="auth-bar"><span>当前账号：<strong></strong></span><button type="button" data-logout>退出登录</button></div>
        <form style="margin-top:12px">
          <label>主角姓名<input name="hero" required autocomplete="off" maxlength="12" placeholder="请输入 1 至 12 个字符"></label>
          <p role="alert"></p>
          <div><button type="submit" class="begin">进入序章</button></div>
        </form>
        <footer>每个账号拥有独立云端进度，换设备登录同一账号即可继续游戏。</footer>`;
      d.querySelector(".auth-bar strong").textContent = currentUser?.username || "";
      d.querySelector("[data-logout]").onclick = async () => {
        try { await api.logout(); } catch { /* ignore */ }
        currentUser = null;
        showAuth("已退出登录，请重新登录账号。");
      };
      d.querySelector("input[name=hero]")?.focus();
      d.querySelector("form").onsubmit = async e => {
        e.preventDefault();
        const btn = d.querySelector("[type=submit]");
        btn.disabled = true;
        report({ message: "" });
        try {
          const res = await api.createPrimarySave(d.querySelector("input[name=hero]").value);
          enterCloud(res.save, true);
        } catch (error) {
          btn.disabled = false;
          report(error);
        }
      };
    }

    async function loadAndEnter() {
      d.innerHTML = `<header><h2>三国红颜录</h2><span class="online-badge">联网服</span></header>
        <p style="margin:18px 0">正在读取云端进度…</p><p role="alert"></p>`;
      try {
        const res = await api.getSave();
        if (res.save) return enterCloud(res.save, false);
        showCreateHero();
      } catch (error) {
        if (error?.status === 401) {
          currentUser = null;
          showAuth("登录状态已过期，请重新登录。");
          return;
        }
        showAuth(error?.message || "读取云端进度失败，请重试。");
      }
    }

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
          ${isReg ? '<label>主角姓名<input name="hero" required autocomplete="off" maxlength="12" placeholder="请输入 1 至 12 个字符"></label>' : ""}
          <p role="alert"></p>
          <div><button type="submit" class="begin">${isReg ? "注册并进入游戏" : "登录并进入游戏"}</button></div>
        </form>
        <footer>${notice || "每账号独立云端进度，登录后直接进入游戏；所有战斗、招募与奖励由服务器实时结算。"}</footer>`;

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
        const heroName = isReg ? form.elements.hero.value.trim() : "";
        if (isReg && password !== form.elements.confirm.value) {
          report(new Error("两次输入的密码不一致"));
          return;
        }
        if (isReg && (!heroName || [...heroName].length > 12)) {
          report(new Error("请输入 1 至 12 个字符的主角姓名"));
          return;
        }
        submitBtn.disabled = true;
        report({ message: "" });
        try {
          if (isReg) {
            const res = await api.register(username, password, heroName);
            currentUser = res.user;
            if (res.save) return enterCloud(res.save, true);
            await loadAndEnter();
          } else {
            const res = await api.login(username, password);
            currentUser = res.user;
            await loadAndEnter();
          }
        } catch (error) {
          submitBtn.disabled = false;
          report(error);
        }
      };
    }

    (async () => {
      d.innerHTML = `<header><h2>三国红颜录</h2><span class="online-badge">联网服</span></header>
        <p style="margin:18px 0">正在连接服务器…</p><p role="alert"></p>`;
      try {
        const res = await api.me();
        currentUser = res.user;
        await loadAndEnter();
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

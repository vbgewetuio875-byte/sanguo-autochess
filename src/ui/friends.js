import { api } from "../api/client.js";
import { getPortraitUrl } from "./portraits.js";

function avatarUrl(avatarId) {
  return (avatarId && getPortraitUrl(avatarId, "./", 0)) || "./assets/story/lin.png";
}

function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatClock(ts) {
  if (!ts) return "";
  try {
    return new Intl.DateTimeFormat("zh-CN", {
      timeZone: "Asia/Shanghai",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(new Date(ts));
  } catch {
    return "";
  }
}

export function openFriends({
  isOnline = false,
  currentUserId = "",
  initialFriendId = null,
  initialMessage = "",
  friendsApi = api,
  onSpar = null,
  onBadgeChange = null,
  pollIntervalMs = 3000
} = {}) {
  const dialog = document.createElement("dialog");
  dialog.className = "friends-modal";
  dialog.setAttribute("aria-label", "好友");

  if (!isOnline) {
    dialog.innerHTML = `<header class="friends-header">
        <div><small>社交与切磋</small><h2>好友</h2></div>
        <button type="button" class="friends-close" data-close aria-label="关闭">×</button>
      </header>
      <div class="friends-offline">
        <p>当前为离线本地模式，好友、聊天与切磋功能仅在<strong>联网服</strong>可用。</p>
        <p class="friends-offline-sub">请通过联网服务器地址登录账号后体验好友系统。</p>
        <button type="button" class="friends-btn primary" data-close>知道了</button>
      </div>`;
    dialog.addEventListener("click", (e) => {
      if (e.target.closest("[data-close]")) dialog.close();
    });
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    document.body.append(dialog);
    dialog.showModal();
    return { close: () => dialog.close(), dialog };
  }

  // Fixed DOM skeleton to preserve chat input focus and IME composition during polling
  dialog.innerHTML = `<header class="friends-header">
      <div><small>交友 · 传书 · 切磋</small><h2>好友</h2></div>
      <nav class="friends-tabs" role="tablist" aria-label="好友功能切换">
        <button type="button" data-tab="friends" role="tab" aria-pressed="true">我的好友<em class="friends-badge" data-unread-badge hidden>0</em></button>
        <button type="button" data-tab="add" role="tab" aria-pressed="false">添加与申请<em class="friends-badge" data-req-badge hidden>0</em></button>
      </nav>
      <button type="button" class="friends-close" data-close aria-label="关闭">×</button>
    </header>
    <p class="friends-status" role="status" aria-live="polite"></p>
    <section class="friends-panel" data-panel="friends">
      <aside class="friends-list" aria-label="好友列表"></aside>
      <div class="friends-chat-area">
        <div class="friend-detail-bar" data-friend-bar></div>
        <div class="friend-remove-confirm" data-remove-confirm hidden>
          <span data-remove-text></span>
          <div class="friend-remove-actions">
            <button type="button" class="friends-btn" data-remove-cancel>取消</button>
            <button type="button" class="friends-btn danger" data-remove-yes>确认解除</button>
          </div>
        </div>
        <div class="friend-chat-log" data-chat-log aria-live="polite"></div>
        <form class="friend-chat-form" data-chat-form>
          <input type="text" name="content" maxlength="300" autocomplete="off" placeholder="输入消息，回车或点击发送…" aria-label="聊天消息" disabled />
          <button type="submit" class="friends-btn primary" data-send-btn disabled>发送</button>
        </form>
      </div>
    </section>
    <section class="friends-panel friends-add-panel" data-panel="add" hidden>
      <form class="friends-search-form" data-search-form>
        <input type="text" name="q" maxlength="40" autocomplete="off" placeholder="输入玩家账号或主角姓名搜索…" aria-label="搜索玩家" />
        <button type="submit" class="friends-btn primary">搜索</button>
        <button type="button" class="friends-btn" data-search-reset>推荐</button>
      </form>
      <div class="friends-add-scroll">
        <section class="friends-block" data-incoming-block hidden>
          <h3>收到的好友申请</h3>
          <div class="friends-card-list" data-incoming-list></div>
        </section>
        <section class="friends-block">
          <h3 data-search-title>推荐玩家</h3>
          <div class="friends-card-list" data-search-list></div>
        </section>
        <section class="friends-block" data-outgoing-block hidden>
          <h3>已发送的申请</h3>
          <div class="friends-card-list" data-outgoing-list></div>
        </section>
      </div>
    </section>`;

  document.body.append(dialog);

  const tabBtns = dialog.querySelectorAll("[data-tab]");
  const unreadBadgeEl = dialog.querySelector("[data-unread-badge]");
  const reqBadgeEl = dialog.querySelector("[data-req-badge]");
  const statusEl = dialog.querySelector(".friends-status");
  const panelFriends = dialog.querySelector('[data-panel="friends"]');
  const panelAdd = dialog.querySelector('[data-panel="add"]');
  const listEl = dialog.querySelector(".friends-list");
  const detailBarEl = dialog.querySelector("[data-friend-bar]");
  const removeConfirmEl = dialog.querySelector("[data-remove-confirm]");
  const removeTextEl = dialog.querySelector("[data-remove-text]");
  const chatLogEl = dialog.querySelector("[data-chat-log]");
  const chatFormEl = dialog.querySelector("[data-chat-form]");
  const chatInputEl = chatFormEl.elements.content;
  const sendBtnEl = dialog.querySelector("[data-send-btn]");
  const searchFormEl = dialog.querySelector("[data-search-form]");
  const searchInputEl = searchFormEl.elements.q;
  const searchTitleEl = dialog.querySelector("[data-search-title]");
  const searchListEl = dialog.querySelector("[data-search-list]");
  const incomingBlockEl = dialog.querySelector("[data-incoming-block]");
  const incomingListEl = dialog.querySelector("[data-incoming-list]");
  const outgoingBlockEl = dialog.querySelector("[data-outgoing-block]");
  const outgoingListEl = dialog.querySelector("[data-outgoing-list]");

  let activeTab = "friends";
  let friends = [];
  let incoming = [];
  let outgoing = [];
  let activeFriendId = initialFriendId || null;
  let lastMessageId = 0;
  let seenMessageIds = new Set();
  let lastSearchQuery = "";
  let searchResults = [];
  let searchRecommended = true;
  let pollingBusy = false;
  let destroyed = false;
  let sparBusy = false;

  function setStatus(text, isError = false) {
    statusEl.textContent = text || "";
    statusEl.classList.toggle("is-error", Boolean(isError));
  }

  function applySummary(summary) {
    if (!summary) return;
    const unread = Number(summary.unreadCount || 0);
    const reqCount = Number(summary.incomingCount || 0);
    unreadBadgeEl.textContent = unread > 99 ? "99+" : String(unread);
    unreadBadgeEl.hidden = unread <= 0;
    reqBadgeEl.textContent = reqCount > 99 ? "99+" : String(reqCount);
    reqBadgeEl.hidden = reqCount <= 0;
    onBadgeChange?.(summary);
  }

  function switchTab(nextTab) {
    activeTab = nextTab;
    tabBtns.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.tab === nextTab));
    });
    panelFriends.hidden = nextTab !== "friends";
    panelAdd.hidden = nextTab !== "add";
    removeConfirmEl.hidden = true;
    if (nextTab === "add") {
      runSearch(lastSearchQuery);
    }
  }

  function renderFriendList() {
    if (!friends.length) {
      listEl.innerHTML = `<div class="friends-empty-list">
          <p>暂无好友</p>
          <button type="button" class="friends-btn primary" data-go-add>去添加好友</button>
        </div>`;
      return;
    }
    listEl.innerHTML = friends
      .map((f) => {
        const active = f.userId === activeFriendId;
        const preview = f.lastMessage
          ? f.lastMessage.kind === "spar"
            ? f.lastMessage.content
            : f.lastMessage.content
          : `Lv.${f.playerLevel} · 暂无消息`;
        return `<button type="button" class="friend-row ${active ? "is-active" : ""}" data-select-friend="${escapeHtml(f.userId)}" aria-pressed="${active}">
            <img class="friend-avatar" src="${escapeHtml(avatarUrl(f.avatar))}" alt="${escapeHtml(f.heroName)}" draggable="false">
            <span class="friend-row-info">
              <b>${escapeHtml(f.heroName)}</b>
              <small>${escapeHtml(preview)}</small>
            </span>
            ${f.unreadCount > 0 ? `<em class="friends-badge">${f.unreadCount > 99 ? "99+" : f.unreadCount}</em>` : ""}
          </button>`;
      })
      .join("");
  }

  function renderDetailBar(friend) {
    if (!friend) {
      detailBarEl.innerHTML = `<div class="friend-detail-empty">请选择一位好友开始聊天或切磋</div>`;
      chatInputEl.disabled = true;
      sendBtnEl.disabled = true;
      return;
    }
    const lineUp = friend.starterHeroes?.length
      ? friend.starterHeroes
          .map((h) => `<span class="friend-hero-chip">${escapeHtml(h.name)} Lv.${h.level}</span>`)
          .join("")
      : `<span class="friend-hero-chip muted">未布阵</span>`;
    detailBarEl.innerHTML = `<div class="friend-detail-main">
        <img class="friend-avatar" src="${escapeHtml(avatarUrl(friend.avatar))}" alt="${escapeHtml(friend.heroName)}" draggable="false">
        <div class="friend-detail-meta">
          <div class="friend-detail-name"><strong>${escapeHtml(friend.heroName)}</strong><small>@${escapeHtml(friend.username)}</small></div>
          <div class="friend-detail-sub">Lv.${friend.playerLevel} · 通关 ${friend.clearedCount} 关 · 武将 ${friend.ownedCount}</div>
          <div class="friend-detail-lineup">${lineUp}</div>
        </div>
      </div>
      <div class="friend-detail-actions">
        <button type="button" class="friends-btn spar" data-spar ${sparBusy ? "disabled" : ""}>⚔ 发起切磋</button>
        <button type="button" class="friends-btn danger-ghost" data-remove-open>解除好友</button>
      </div>`;
    chatInputEl.disabled = false;
    sendBtnEl.disabled = false;
  }

  function createMessageEl(msg) {
    if (msg.kind === "spar") {
      const el = document.createElement("div");
      el.className = "chat-spar-notice";
      el.dataset.msgId = String(msg.id);
      const text = document.createElement("span");
      text.textContent = msg.content;
      const time = document.createElement("time");
      time.textContent = formatClock(msg.createdAt);
      el.append(text, time);
      return el;
    }
    const mine = msg.senderId === currentUserId;
    const el = document.createElement("div");
    el.className = `chat-bubble ${mine ? "is-mine" : "is-peer"}`;
    el.dataset.msgId = String(msg.id);
    const body = document.createElement("p");
    body.textContent = msg.content;
    const time = document.createElement("time");
    time.textContent = formatClock(msg.createdAt);
    el.append(body, time);
    return el;
  }

  function appendMessages(messages, { reset = false, forceScroll = false } = {}) {
    const nearBottom =
      forceScroll ||
      chatLogEl.scrollHeight - chatLogEl.scrollTop - chatLogEl.clientHeight < 64;
    if (reset) {
      chatLogEl.innerHTML = "";
      seenMessageIds = new Set();
      lastMessageId = 0;
    }
    if (reset && !messages.length) {
      const empty = document.createElement("p");
      empty.className = "chat-empty-hint";
      empty.textContent = activeFriendId
        ? "还没有聊天记录，打个招呼或发起一场切磋吧。"
        : "添加好友后即可在此聊天与切磋。";
      chatLogEl.append(empty);
      return;
    }
    let appended = false;
    if (messages.length) {
      chatLogEl.querySelector(".chat-empty-hint")?.remove();
    }
    for (const msg of messages) {
      if (seenMessageIds.has(msg.id)) continue;
      seenMessageIds.add(msg.id);
      if (msg.id > lastMessageId) lastMessageId = msg.id;
      chatLogEl.append(createMessageEl(msg));
      appended = true;
    }
    if (appended && nearBottom) {
      chatLogEl.scrollTop = chatLogEl.scrollHeight;
    }
  }

  function renderRequestsAndSearch() {
    incomingBlockEl.hidden = incoming.length === 0;
    incomingListEl.innerHTML = incoming
      .map(
        (req) => `<article class="friend-card">
          <img class="friend-avatar" src="${escapeHtml(avatarUrl(req.avatar))}" alt="${escapeHtml(req.heroName)}" draggable="false">
          <div class="friend-card-info">
            <b>${escapeHtml(req.heroName)} <small>@${escapeHtml(req.username)}</small></b>
            <span>Lv.${req.playerLevel} · 通关 ${req.clearedCount} · 武将 ${req.ownedCount}</span>
          </div>
          <div class="friend-card-actions">
            <button type="button" class="friends-btn primary" data-respond="accept" data-request-id="${escapeHtml(req.requestId)}">同意</button>
            <button type="button" class="friends-btn danger-ghost" data-respond="reject" data-request-id="${escapeHtml(req.requestId)}">拒绝</button>
          </div>
        </article>`
      )
      .join("");

    outgoingBlockEl.hidden = outgoing.length === 0;
    outgoingListEl.innerHTML = outgoing
      .map(
        (req) => `<article class="friend-card">
          <img class="friend-avatar" src="${escapeHtml(avatarUrl(req.avatar))}" alt="${escapeHtml(req.heroName)}" draggable="false">
          <div class="friend-card-info">
            <b>${escapeHtml(req.heroName)} <small>@${escapeHtml(req.username)}</small></b>
            <span>Lv.${req.playerLevel} · 等待对方确认</span>
          </div>
          <div class="friend-card-actions">
            <button type="button" class="friends-btn" disabled>已申请</button>
          </div>
        </article>`
      )
      .join("");

    searchTitleEl.textContent = searchRecommended
      ? "推荐玩家"
      : `搜索结果（${searchResults.length}）`;
    if (!searchResults.length) {
      searchListEl.innerHTML = `<p class="friends-empty-inline">${
        searchRecommended ? "暂时没有其他已注册玩家。" : "未找到匹配的玩家，请尝试其他账号或主角名。"
      }</p>`;
      return;
    }
    searchListEl.innerHTML = searchResults
      .map((u) => {
        let actionBtn;
        if (u.relation === "friend") {
          actionBtn = `<button type="button" class="friends-btn" data-chat-user="${escapeHtml(u.userId)}">去聊天</button>`;
        } else if (u.relation === "outgoing_pending") {
          actionBtn = `<button type="button" class="friends-btn" disabled>已申请</button>`;
        } else if (u.relation === "incoming_pending") {
          actionBtn = `<button type="button" class="friends-btn primary" data-respond="accept" data-request-id="${escapeHtml(u.requestId)}">同意申请</button>`;
        } else {
          actionBtn = `<button type="button" class="friends-btn primary" data-add-user="${escapeHtml(u.userId)}">添加好友</button>`;
        }
        return `<article class="friend-card">
          <img class="friend-avatar" src="${escapeHtml(avatarUrl(u.avatar))}" alt="${escapeHtml(u.heroName)}" draggable="false">
          <div class="friend-card-info">
            <b>${escapeHtml(u.heroName)} <small>@${escapeHtml(u.username)}</small></b>
            <span>Lv.${u.playerLevel} · 通关 ${u.clearedCount} · 武将 ${u.ownedCount}</span>
          </div>
          <div class="friend-card-actions">${actionBtn}</div>
        </article>`;
      })
      .join("");
  }

  async function selectFriend(friendId, { resetChat = true } = {}) {
    activeFriendId = friendId;
    removeConfirmEl.hidden = true;
    const friend = friends.find((f) => f.userId === friendId) || null;
    renderFriendList();
    renderDetailBar(friend);
    if (!friend) {
      appendMessages([], { reset: true });
      return;
    }
    try {
      const res = await friendsApi.getFriendMessages(friend.userId, resetChat ? 0 : lastMessageId);
      if (destroyed || activeFriendId !== friend.userId) return;
      if (res.friend) {
        const idx = friends.findIndex((f) => f.userId === friend.userId);
        if (idx >= 0) friends[idx] = { ...friends[idx], ...res.friend, unreadCount: 0 };
        renderDetailBar(friends[idx] || res.friend);
        renderFriendList();
      }
      if (res.summary) applySummary(res.summary);
      appendMessages(res.messages || [], { reset: resetChat, forceScroll: resetChat });
    } catch (err) {
      if (!destroyed) setStatus(err?.message || "读取聊天记录失败", true);
    }
  }

  async function loadFriendsList({ pickDefault = false } = {}) {
    try {
      const res = await friendsApi.listFriends();
      if (destroyed) return;
      friends = res.friends || [];
      incoming = res.incoming || [];
      outgoing = res.outgoing || [];
      applySummary(res.summary);
      if (activeFriendId && !friends.some((f) => f.userId === activeFriendId)) {
        activeFriendId = null;
      }
      if ((pickDefault || !activeFriendId) && friends.length) {
        activeFriendId = friends[0].userId;
      }
      renderFriendList();
      renderRequestsAndSearch();
      if (activeTab === "friends") {
        await selectFriend(activeFriendId, { resetChat: true });
      }
    } catch (err) {
      if (!destroyed) setStatus(err?.message || "读取好友列表失败", true);
    }
  }

  async function runSearch(query = "") {
    lastSearchQuery = query.trim();
    try {
      const res = await friendsApi.searchFriends(lastSearchQuery);
      if (destroyed) return;
      searchRecommended = Boolean(res.recommended);
      searchResults = res.results || [];
      renderRequestsAndSearch();
    } catch (err) {
      if (!destroyed) setStatus(err?.message || "搜索玩家失败", true);
    }
  }

  async function pollUpdates() {
    if (destroyed || !dialog.open || pollingBusy) return;
    pollingBusy = true;
    try {
      if (activeTab === "friends" && activeFriendId) {
        const res = await friendsApi.getFriendMessages(activeFriendId, lastMessageId);
        if (destroyed) return;
        if (res.summary) applySummary(res.summary);
        if (res.messages?.length) {
          appendMessages(res.messages, { reset: false });
          const last = res.messages[res.messages.length - 1];
          const idx = friends.findIndex((f) => f.userId === activeFriendId);
          if (idx >= 0) {
            friends[idx] = { ...friends[idx], ...(res.friend || {}), lastMessage: last, unreadCount: 0 };
            renderFriendList();
          }
        }
      } else {
        const summary = await friendsApi.friendsSummary();
        if (!destroyed) applySummary(summary);
      }
    } catch {
      // ignore transient polling errors
    } finally {
      pollingBusy = false;
    }
  }

  chatFormEl.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!activeFriendId) return;
    const text = chatInputEl.value.trim();
    if (!text) return;
    sendBtnEl.disabled = true;
    try {
      const res = await friendsApi.sendFriendMessage(activeFriendId, text);
      if (destroyed) return;
      chatInputEl.value = "";
      if (res.message) {
        appendMessages([res.message], { reset: false, forceScroll: true });
        const idx = friends.findIndex((f) => f.userId === activeFriendId);
        if (idx >= 0) {
          friends[idx] = { ...friends[idx], lastMessage: res.message, unreadCount: 0 };
          renderFriendList();
        }
      }
      if (res.summary) applySummary(res.summary);
      setStatus("");
    } catch (err) {
      if (!destroyed) setStatus(err?.message || "发送失败，请重试", true);
    } finally {
      if (!destroyed) {
        sendBtnEl.disabled = !activeFriendId;
        chatInputEl.focus();
      }
    }
  });

  searchFormEl.addEventListener("submit", (e) => {
    e.preventDefault();
    runSearch(searchInputEl.value);
  });

  dialog.addEventListener("click", async (e) => {
    const btn = e.target.closest("button");
    if (!btn || btn.disabled) return;

    if (btn.hasAttribute("data-close")) {
      dialog.close();
      return;
    }
    if (btn.dataset.tab) {
      switchTab(btn.dataset.tab);
      return;
    }
    if (btn.hasAttribute("data-go-add")) {
      switchTab("add");
      return;
    }
    if (btn.hasAttribute("data-search-reset")) {
      searchInputEl.value = "";
      runSearch("");
      return;
    }
    if (btn.dataset.selectFriend) {
      await selectFriend(btn.dataset.selectFriend, { resetChat: true });
      return;
    }
    if (btn.dataset.chatUser) {
      activeFriendId = btn.dataset.chatUser;
      switchTab("friends");
      await loadFriendsList({ pickDefault: false });
      return;
    }
    if (btn.dataset.addUser) {
      btn.disabled = true;
      try {
        const res = await friendsApi.sendFriendRequest({ targetUserId: btn.dataset.addUser });
        setStatus(res.message || "好友申请已发送");
        if (res.summary) applySummary(res.summary);
        await loadFriendsList({ pickDefault: false });
        await runSearch(lastSearchQuery);
      } catch (err) {
        btn.disabled = false;
        setStatus(err?.message || "发送申请失败", true);
      }
      return;
    }
    if (btn.dataset.respond && btn.dataset.requestId) {
      btn.disabled = true;
      try {
        const res = await friendsApi.respondFriendRequest(btn.dataset.requestId, btn.dataset.respond);
        setStatus(res.message || "已处理申请");
        if (res.summary) applySummary(res.summary);
        if (res.status === "accepted" && res.friend?.userId) {
          activeFriendId = res.friend.userId;
        }
        await loadFriendsList({ pickDefault: false });
        await runSearch(lastSearchQuery);
      } catch (err) {
        btn.disabled = false;
        setStatus(err?.message || "处理申请失败", true);
      }
      return;
    }
    if (btn.hasAttribute("data-remove-open")) {
      const friend = friends.find((f) => f.userId === activeFriendId);
      if (!friend) return;
      removeTextEl.textContent = `确认解除与「${friend.heroName}」的好友关系？聊天记录也将清空。`;
      removeConfirmEl.hidden = false;
      return;
    }
    if (btn.hasAttribute("data-remove-cancel")) {
      removeConfirmEl.hidden = true;
      return;
    }
    if (btn.hasAttribute("data-remove-yes")) {
      if (!activeFriendId) return;
      btn.disabled = true;
      try {
        const res = await friendsApi.removeFriend(activeFriendId);
        removeConfirmEl.hidden = true;
        activeFriendId = null;
        if (res.summary) applySummary(res.summary);
        setStatus("已解除好友关系");
        await loadFriendsList({ pickDefault: true });
      } catch (err) {
        setStatus(err?.message || "解除好友失败", true);
      } finally {
        btn.disabled = false;
      }
      return;
    }
    if (btn.hasAttribute("data-spar")) {
      const friend = friends.find((f) => f.userId === activeFriendId);
      if (!friend || !onSpar || sparBusy) return;
      sparBusy = true;
      btn.disabled = true;
      setStatus(`正在向「${friend.heroName}」发起切磋…`);
      try {
        await onSpar(friend.userId, friend.heroName, () => dialog.close());
      } catch (err) {
        if (!destroyed) setStatus(err?.message || "切磋发起失败", true);
      } finally {
        sparBusy = false;
        if (!destroyed && dialog.open) {
          renderDetailBar(friends.find((f) => f.userId === activeFriendId) || null);
        }
      }
    }
  });

  const timer = pollIntervalMs > 0 ? setInterval(pollUpdates, pollIntervalMs) : 0;
  dialog.addEventListener(
    "close",
    () => {
      destroyed = true;
      if (timer) clearInterval(timer);
      dialog.remove();
    },
    { once: true }
  );

  if (initialMessage) setStatus(initialMessage);
  dialog.showModal();
  loadFriendsList({ pickDefault: !initialFriendId });
  return {
    close: () => dialog.close(),
    refresh: () => loadFriendsList({ pickDefault: false }),
    dialog
  };
}

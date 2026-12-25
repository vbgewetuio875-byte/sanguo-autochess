import { test, assert, assertEqual } from "./runner.js";
import { normalizeTraining } from "../src/core/training.js";
import { createHome } from "../src/ui/home.js";
import { openFriends } from "../src/ui/friends.js";

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

test("好友系统", "主页左侧入口包含好友按钮，红点与离线提示弹窗正常", async () => {
  const shell = document.createElement("div");
  shell.className = "app-shell";
  document.body.append(shell);
  const training = normalizeTraining({ owned: ["luzhi"], gear: {} });
  const home = createHome({
    name: "测试",
    avatar: "",
    profileId: "friends-offline",
    isOnline: false,
    data: () => training,
    today: () => "2026-12-25",
    sfx: { getState: () => ({ muted: false, volume: 1 }), setMuted() {}, setVolume() {} },
    save: () => "测试",
    commit() { return true; },
    story() {},
    formation() {},
    train() {},
    recruit() {},
    claim() {},
    craft() {},
    salvage() { return false; }
  });
  home.show();
  const root = document.getElementById("capital");
  const btn = root.querySelector(".home-rail [data-go=friends]");
  assert(btn, "主页 .home-rail 应包含好友入口");
  assertEqual(btn.classList.contains("available"), false);

  home.applyFriendsBadge({ incomingCount: 1, unreadCount: 2, totalBadge: 3 });
  assertEqual(btn.classList.contains("available"), true);
  assert(btn.getAttribute("aria-label").includes("3"));

  btn.click();
  const dialog = document.querySelector("dialog.friends-modal");
  assert(dialog, "点击好友应打开好友弹窗");
  assert(dialog.textContent.includes("联网服"));
  dialog.querySelector("[data-close]").click();
  assertEqual(dialog.open, false);
  await wait(20);
  assert(!document.querySelector("dialog.friends-modal"));

  home.hide();
  root.remove();
  shell.remove();
});

test("好友系统", "在线模式好友列表、同意申请、增量聊天保持输入焦点与切磋回调", async () => {
  let sparCalled = null;
  let badgeSeen = null;
  const mockFriend = {
    userId: "u2",
    username: "caocao_02",
    heroName: "曹孟德",
    avatar: "caocao",
    playerLevel: 5,
    playerLabel: "Lv.5 · 0/100",
    clearedCount: 3,
    ownedCount: 4,
    hasFormation: true,
    starterHeroes: [{ id: "caocao", name: "曹操", stars: 5, level: 10 }],
    unreadCount: 1,
    lastMessage: { id: 1, senderId: "u2", kind: "text", content: "早安", createdAt: 1700000000000 }
  };
  let messages = [
    { id: 1, senderId: "u2", receiverId: "u1", kind: "text", content: "早安", readAt: null, createdAt: 1700000000000 }
  ];
  let incoming = [
    {
      requestId: "req-1",
      userId: "u3",
      username: "sunquan_03",
      heroName: "孙仲谋",
      avatar: "sunquan",
      playerLevel: 4,
      clearedCount: 2,
      ownedCount: 3
    }
  ];
  let acceptedOnce = false;
  const mockApi = {
    friendsSummary: async () => ({ incomingCount: incoming.length, unreadCount: 0, totalBadge: incoming.length }),
    listFriends: async () => ({
      friends: acceptedOnce
        ? [mockFriend, { ...incoming[0], userId: "u3", starterHeroes: [], unreadCount: 0, lastMessage: null }]
        : [mockFriend],
      incoming,
      outgoing: [],
      summary: { incomingCount: incoming.length, unreadCount: 1, totalBadge: incoming.length + 1 }
    }),
    searchFriends: async () => ({
      recommended: true,
      results: [{ userId: "u3", username: "sunquan_03", heroName: "孙仲谋", avatar: "sunquan", playerLevel: 4, clearedCount: 2, ownedCount: 3, relation: acceptedOnce ? "friend" : "incoming_pending", requestId: "req-1" }]
    }),
    sendFriendRequest: async () => ({ status: "pending", message: "好友申请已发送" }),
    respondFriendRequest: async (reqId, action) => {
      if (reqId === "req-1" && action === "accept") {
        acceptedOnce = true;
        incoming = [];
        return {
          status: "accepted",
          message: "已同意好友申请",
          friend: { userId: "u3", heroName: "孙仲谋" },
          summary: { incomingCount: 0, unreadCount: 0, totalBadge: 0 }
        };
      }
      return { status: "rejected", message: "已拒绝" };
    },
    getFriendMessages: async (_fid, afterId = 0) => ({
      friend: mockFriend,
      messages: messages.filter((m) => m.id > afterId),
      summary: { incomingCount: incoming.length, unreadCount: 0, totalBadge: incoming.length }
    }),
    sendFriendMessage: async (fid, content) => {
      const msg = { id: messages.length + 1, senderId: "u1", receiverId: fid, kind: "text", content, readAt: null, createdAt: 1700000002000 };
      messages = [...messages, msg];
      return { message: msg, summary: { incomingCount: incoming.length, unreadCount: 0, totalBadge: incoming.length } };
    },
    removeFriend: async () => ({ ok: true, summary: { incomingCount: 0, unreadCount: 0, totalBadge: 0 } })
  };

  const handle = openFriends({
    isOnline: true,
    currentUserId: "u1",
    friendsApi: mockApi,
    pollIntervalMs: 0,
    onBadgeChange: (s) => { badgeSeen = s; },
    onSpar: async (fid, fname, close) => {
      sparCalled = { fid, fname };
      close?.();
    }
  });

  await wait(30);
  const dialog = handle.dialog;
  assert(dialog.textContent.includes("曹孟德"), "应渲染好友名称");
  assert(dialog.textContent.includes("早安"), "应渲染初始聊天消息");
  assert(badgeSeen !== null, "应更新红点角标回调");

  // 输入消息发送并检查输入框实例未销毁且保留焦点
  const input = dialog.querySelector("input[name=content]");
  input.focus();
  input.value = "切磋一下";
  dialog.querySelector(".friend-chat-form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  await wait(30);
  assert(dialog.querySelector("input[name=content]") === input, "发送消息后不应重建输入框节点");
  assert(dialog.querySelector(".friend-chat-log").textContent.includes("切磋一下"));

  // 切换到添加与申请页并同意申请
  dialog.querySelector('[data-tab="add"]').click();
  await wait(30);
  assert(dialog.textContent.includes("孙仲谋"));
  dialog.querySelector('[data-respond="accept"]').click();
  await wait(30);
  assertEqual(acceptedOnce, true);

  // 切回我的好友并点击切磋
  dialog.querySelector('[data-tab="friends"]').click();
  await wait(30);
  dialog.querySelector('[data-select-friend="u2"]').click();
  await wait(30);
  dialog.querySelector("[data-spar]").click();
  await wait(30);
  assertEqual(sparCalled?.fid, "u2");
  assertEqual(sparCalled?.fname, "曹孟德");
  assert(!document.querySelector("dialog.friends-modal"));
});

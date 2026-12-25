const CALENDAR = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" });

let serverOffsetMs = 0;

function syncClock(data) {
  if (data && Number.isFinite(data.serverNow)) {
    serverOffsetMs = data.serverNow - Date.now();
  }
}

export function serverNow() {
  return Date.now() + serverOffsetMs;
}

export function serverToday() {
  return CALENDAR.format(new Date(serverNow()));
}

export function after(value, fn) {
  if (value && typeof value.then === "function") {
    return value.then(fn);
  }
  return fn(value);
}

async function request(method, url, body) {
  const opts = {
    method,
    credentials: "same-origin",
    headers: {}
  };
  if (body !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(url, opts);
  } catch {
    throw new Error("网络连接失败，请检查网络后重试");
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  syncClock(data);
  if (!res.ok) {
    const err = new Error(data?.error || `请求失败（${res.status}）`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function detectOnlineMode() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch("./api/health", {
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!res.ok) return false;
    const data = await res.json();
    if (!data?.ok) return false;
    syncClock(data);
    return true;
  } catch {
    return false;
  }
}

export const api = {
  me: () => request("GET", "./api/auth/me"),
  register: (username, password, heroName = "") =>
    request("POST", "./api/auth/register", { username, password, heroName }),
  login: (username, password) => request("POST", "./api/auth/login", { username, password }),
  logout: () => request("POST", "./api/auth/logout", {}),

  getSave: () => request("GET", "./api/save"),
  createPrimarySave: (name) => request("POST", "./api/save", { name }),
  listSaves: () => request("GET", "./api/saves"),
  createSave: (slotIndex, name) => request("POST", "./api/saves", { slotIndex, name }),
  openSave: (saveId) => request("GET", `./api/saves/${encodeURIComponent(saveId)}`),
  deleteSave: (saveId) => request("DELETE", `./api/saves/${encodeURIComponent(saveId)}`),
  exportSave: (saveId) => request("GET", `./api/saves/${encodeURIComponent(saveId)}/export`),
  editProfile: (saveId, name, avatar) =>
    request("POST", `./api/saves/${encodeURIComponent(saveId)}/profile`, { name, avatar }),
  setHomeHero: (saveId, heroId) =>
    request("POST", `./api/saves/${encodeURIComponent(saveId)}/home-hero`, { heroId }),

  saveFormation: (saveId, formation, assist, seed) =>
    request("PUT", `./api/game/${encodeURIComponent(saveId)}/formation`, { formation, assist, seed }),
  advanceGuide: (saveId, step) =>
    request("POST", `./api/game/${encodeURIComponent(saveId)}/guide/advance`, { step }),
  guideTrainLuzhi: (saveId) =>
    request("POST", `./api/game/${encodeURIComponent(saveId)}/guide/train-luzhi`, {}),
  guidePrepareElite: (saveId) =>
    request("POST", `./api/game/${encodeURIComponent(saveId)}/guide/prepare-elite`, {}),

  startStageBattle: (saveId, stageKey) =>
    request("POST", `./api/game/${encodeURIComponent(saveId)}/battle/start`, { stageKey }),
  startFreeBattle: (saveId, seed) =>
    request("POST", `./api/game/${encodeURIComponent(saveId)}/battle/free`, { seed }),
  finishBattle: (saveId, battleId, forfeited = false) =>
    request("POST", `./api/game/${encodeURIComponent(saveId)}/battle/finish`, { battleId, forfeited }),

  recruit: (saveId, method, amount = 1) =>
    request("POST", `./api/game/${encodeURIComponent(saveId)}/recruit`, { method, amount }),
  trainingAction: (saveId, heroId, type, itemId) =>
    request("POST", `./api/game/${encodeURIComponent(saveId)}/training/action`, { heroId, type, itemId }),
  craftGear: (saveId, kind) =>
    request("POST", `./api/game/${encodeURIComponent(saveId)}/equipment/craft`, { kind }),
  salvageGear: (saveId, itemId) =>
    request("POST", `./api/game/${encodeURIComponent(saveId)}/equipment/salvage`, { itemId }),

  claimCheckin: (saveId) =>
    request("POST", `./api/game/${encodeURIComponent(saveId)}/checkin/claim`, {}),
  claimDailyChest: (saveId, threshold) =>
    request("POST", `./api/game/${encodeURIComponent(saveId)}/daily/claim`, { threshold }),
  claimAllDailyChests: (saveId) =>
    request("POST", `./api/game/${encodeURIComponent(saveId)}/daily/claim-all`, {}),

  buyGift: (saveId, giftId) =>
    request("POST", `./api/game/${encodeURIComponent(saveId)}/affection/buy-gift`, { giftId }),
  giveGift: (saveId, heroId, giftId) =>
    request("POST", `./api/game/${encodeURIComponent(saveId)}/affection/give-gift`, { heroId, giftId }),
  selectPortrait: (saveId, heroId, tier) =>
    request("POST", `./api/game/${encodeURIComponent(saveId)}/affection/portrait`, { heroId, tier }),
  startDate: (saveId, heroId) =>
    request("POST", `./api/game/${encodeURIComponent(saveId)}/affection/date/start`, { heroId }),
  completeDate: (saveId, dateId, heroId, picks) =>
    request("POST", `./api/game/${encodeURIComponent(saveId)}/affection/date/complete`, {
      dateId,
      heroId,
      picks
    }),

  friendsSummary: () => request("GET", "./api/friends/summary"),
  listFriends: () => request("GET", "./api/friends"),
  searchFriends: (query = "") =>
    request("GET", `./api/friends/search${query ? `?q=${encodeURIComponent(query)}` : ""}`),
  sendFriendRequest: (payload) => request("POST", "./api/friends/request", payload),
  respondFriendRequest: (requestId, action) =>
    request("POST", "./api/friends/respond", { requestId, action }),
  removeFriend: (friendUserId) =>
    request("DELETE", `./api/friends/${encodeURIComponent(friendUserId)}`),
  getFriendMessages: (friendUserId, afterId = 0, limit = 60) => {
    const qs = new URLSearchParams();
    if (afterId > 0) qs.set("afterId", String(afterId));
    if (limit > 0) qs.set("limit", String(limit));
    return request("GET", `./api/friends/${encodeURIComponent(friendUserId)}/messages?${qs.toString()}`);
  },
  sendFriendMessage: (friendUserId, content) =>
    request("POST", `./api/friends/${encodeURIComponent(friendUserId)}/messages`, { content }),
  sparFriend: (friendUserId) =>
    request("POST", `./api/friends/${encodeURIComponent(friendUserId)}/spar`, {})
};

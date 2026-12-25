import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createApp } from "../app.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");

async function startTestServer(opts = {}) {
  let currentNow = opts.initialNow ?? Date.parse("2026-12-24T04:00:00Z"); // 2026-12-24 12:00 CST
  const app = createApp({
    dbPath: ":memory:",
    staticDir: ROOT,
    nowFn: () => currentNow,
    authRateLimit: opts.authRateLimit ?? { windowMs: 60_000, max: 100 }
  });
  await new Promise((resolve) => app.server.listen(0, "127.0.0.1", resolve));
  const { port } = app.server.address();
  const base = `http://127.0.0.1:${port}`;

  function createClient() {
    let cookie = "";
    async function request(method, pathname, body) {
      const headers = {};
      if (cookie) headers.Cookie = cookie;
      if (body !== undefined) headers["Content-Type"] = "application/json";
      const res = await fetch(`${base}${pathname}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined
      });
      const setCookie = res.headers.get("set-cookie");
      if (setCookie) {
        const pair = setCookie.split(";")[0];
        if (pair.endsWith("=")) cookie = "";
        else cookie = pair;
      }
      const text = await res.text();
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {
        // non-json response
      }
      return { status: res.status, json, text, headers: res.headers };
    }
    return { request, getCookie: () => cookie };
  }

  return {
    app,
    base,
    createClient,
    setNow(ts) {
      currentNow = ts;
    },
    advanceMs(delta) {
      currentNow += delta;
    },
    close: () => app.close()
  };
}

test("health endpoint and static allowlist block sensitive server files", async () => {
  const srv = await startTestServer();
  try {
    const c = srv.createClient();
    const health = await c.request("GET", "/api/health");
    assert.equal(health.status, 200);
    assert.equal(health.json.ok, true);
    assert.equal(health.json.serverToday, "2026-12-24");

    const idx = await c.request("GET", "/");
    assert.equal(idx.status, 200);
    assert.match(idx.text, /三国红颜录/);

    for (const blocked of ["/server/db.js", "/package.json", "/.git/HEAD", "/scripts/serve-local.ps1"]) {
      const res = await c.request("GET", blocked);
      assert.equal(res.status, 404, `Expected 404 for ${blocked}`);
    }
  } finally {
    await srv.close();
  }
});

test("auth lifecycle, session cookies, and cross-user isolation", async () => {
  const srv = await startTestServer();
  try {
    const alice = srv.createClient();
    const bob = srv.createClient();

    // Unauthenticated rejected
    assert.equal((await alice.request("GET", "/api/saves")).status, 401);

    // Register Alice with heroName -> creates sole save in one step
    const reg = await alice.request("POST", "/api/auth/register", {
      username: "alice_sg",
      password: "password123",
      heroName: "林川"
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.json.user.username, "alice_sg");
    assert.equal(reg.json.save.name, "林川");
    const saveId = reg.json.save.id;

    // Second save creation rejected (single save per account)
    assert.equal((await alice.request("POST", "/api/save", { name: "副号" })).status, 409);
    assert.equal((await alice.request("POST", "/api/saves", { slotIndex: 1, name: "副号" })).status, 400);

    // Duplicate registration rejected
    const dup = await bob.request("POST", "/api/auth/register", {
      username: "ALICE_SG",
      password: "password123"
    });
    assert.equal(dup.status, 409);

    // /me works
    const me = await alice.request("GET", "/api/auth/me");
    assert.equal(me.status, 200);
    assert.equal(me.json.user.username, "alice_sg");

    // GET /api/save returns Alice's sole save directly
    const primary = await alice.request("GET", "/api/save");
    assert.equal(primary.status, 200);
    assert.equal(primary.json.save.id, saveId);
    assert.equal(primary.json.save.name, "林川");

    // Register Bob and verify Bob cannot access or delete Alice's save
    await bob.request("POST", "/api/auth/register", {
      username: "bob_sg",
      password: "password123"
    });
    assert.equal((await bob.request("GET", "/api/save")).json.save, null);
    assert.equal((await bob.request("GET", `/api/saves/${saveId}`)).status, 404);
    assert.equal((await bob.request("DELETE", `/api/saves/${saveId}`)).status, 404);

    // Logout & verify old session invalidated
    await alice.request("POST", "/api/auth/logout");
    assert.equal((await alice.request("GET", "/api/auth/me")).status, 401);

    // Wrong password rejected, right password succeeds
    assert.equal(
      (await alice.request("POST", "/api/auth/login", { username: "alice_sg", password: "wrong" })).status,
      401
    );
    const login = await alice.request("POST", "/api/auth/login", {
      username: "alice_sg",
      password: "password123"
    });
    assert.equal(login.status, 200);
    const afterLogin = await alice.request("GET", "/api/save");
    assert.equal(afterLogin.json.save.name, "林川");
  } finally {
    await srv.close();
  }
});

test("authoritative prologue tutorial, anti-cheat battle settlement, and forfeit/reload stamina refund", async () => {
  const srv = await startTestServer();
  try {
    const c = srv.createClient();
    await c.request("POST", "/api/auth/register", { username: "hero01", password: "password123" });
    const created = await c.request("POST", "/api/saves", { slotIndex: 0, name: "林川" });
    const saveId = created.json.save.id;

    // 1) Start prologue-1 and then simulate page reload (openSave) -> refunds stamina, invalidates battleId
    const b0 = await c.request("POST", `/api/game/${saveId}/battle/start`, { stageKey: "prologue-1" });
    assert.equal(b0.status, 200);
    assert.equal(b0.json.training.stamina.value, 195);
    assert.equal(b0.json.result.winner, "player");

    const reloaded = await c.request("GET", `/api/saves/${saveId}`);
    assert.equal(reloaded.status, 200);
    assert.equal(reloaded.json.save.training.stamina.value, 200);

    // Trying to finish old battleId after reload must NOT grant rewards
    const staleFinish = await c.request("POST", `/api/game/${saveId}/battle/finish`, {
      battleId: b0.json.battleId,
      forfeited: false
    });
    assert.equal(staleFinish.status, 200);
    assert.equal(staleFinish.json.alreadySettled, true);
    assert.equal(staleFinish.json.training.prologueCleared, false);

    // 2) Start prologue-1 and forfeit -> refunds stamina, no clear reward
    const b1 = await c.request("POST", `/api/game/${saveId}/battle/start`, { stageKey: "prologue-1" });
    const forfeit = await c.request("POST", `/api/game/${saveId}/battle/finish`, {
      battleId: b1.json.battleId,
      forfeited: true
    });
    assert.equal(forfeit.status, 200);
    assert.equal(forfeit.json.winner, "enemy");
    assert.equal(forfeit.json.training.stamina.value, 200);
    assert.equal(forfeit.json.training.prologueCleared, false);

    // 3) Start prologue-1 and finish legitimately
    const b2 = await c.request("POST", `/api/game/${saveId}/battle/start`, { stageKey: "prologue-1" });
    const win1 = await c.request("POST", `/api/game/${saveId}/battle/finish`, {
      battleId: b2.json.battleId,
      forfeited: false
    });
    assert.equal(win1.status, 200);
    assert.equal(win1.json.winner, "player");
    assert.equal(win1.json.training.prologueCleared, true);
    assert.equal(win1.json.training.yuanbao, 20);
    assert.equal(win1.json.training.guide, "victory");
    assert.equal(win1.json.training.stamina.value, 195);

    // Duplicate finish with same battleId is idempotent (no double yuanbao!)
    const dupWin = await c.request("POST", `/api/game/${saveId}/battle/finish`, {
      battleId: b2.json.battleId,
      forfeited: false
    });
    assert.equal(dupWin.json.alreadySettled, true);
    assert.equal(dupWin.json.training.yuanbao, 20);

    // 4) Guide state transitions strictly validated
    assert.equal(
      (await c.request("POST", `/api/game/${saveId}/guide/advance`, { step: "draw" })).status,
      400
    );
    assert.equal(
      (await c.request("POST", `/api/game/${saveId}/guide/advance`, { step: "home" })).status,
      200
    );
    assert.equal(
      (await c.request("POST", `/api/game/${saveId}/guide/advance`, { step: "draw" })).status,
      200
    );

    // 5) Guide draw grants Luzhi once, second call rejected
    const gdraw = await c.request("POST", `/api/game/${saveId}/recruit`, { method: "guide", amount: 1 });
    assert.equal(gdraw.status, 200);
    assert.equal(gdraw.json.draws[0].id, "luzhi");
    assert.equal(gdraw.json.training.guide, "arrival");
    assert.equal(
      (await c.request("POST", `/api/game/${saveId}/recruit`, { method: "guide", amount: 1 })).status,
      400
    );

    // 6) Place Luzhi in formation -> advances to story -> win prologue-2 -> train Luzhi
    await c.request("POST", `/api/game/${saveId}/guide/advance`, { step: "formation" });
    const formRes = await c.request("PUT", `/api/game/${saveId}/formation`, {
      formation: {
        starters: [
          { mainId: "luzhi", deputyIds: [] },
          { mainId: null, deputyIds: [] },
          { mainId: null, deputyIds: [] }
        ],
        reserves: []
      },
      assist: Array(8).fill(null),
      seed: 20261212
    });
    assert.equal(formRes.status, 200);
    assert.equal(formRes.json.training.guide, "story");

    const b3 = await c.request("POST", `/api/game/${saveId}/battle/start`, { stageKey: "prologue-2" });
    assert.equal(b3.status, 200);
    assert.equal(b3.json.result.winner, "player");
    const win2 = await c.request("POST", `/api/game/${saveId}/battle/finish`, {
      battleId: b3.json.battleId,
      forfeited: false
    });
    assert.equal(win2.json.training.guide, "train");

    const trained = await c.request("POST", `/api/game/${saveId}/guide/train-luzhi`, {});
    assert.equal(trained.status, 200);
    assert.ok(trained.json.level > 1);
    assert.equal(trained.json.training.guide, "third");
  } finally {
    await srv.close();
  }
});

test("server-authoritative free draw cooldown, daily chests, and affection dates", async () => {
  const srv = await startTestServer();
  try {
    const c = srv.createClient();
    await c.request("POST", "/api/auth/register", { username: "lord02", password: "password123" });
    const created = await c.request("POST", "/api/saves", { slotIndex: 0, name: "主公" });
    const saveId = created.json.save.id;

    // Free recruit works once, blocked immediately after, allowed after 24h
    const f1 = await c.request("POST", `/api/game/${saveId}/recruit`, { method: "free", amount: 1 });
    assert.equal(f1.status, 200);
    assert.equal(f1.json.draws.length, 1);

    const f2 = await c.request("POST", `/api/game/${saveId}/recruit`, { method: "free", amount: 1 });
    assert.equal(f2.status, 400);

    // Recruiting completed 1 daily task (+20 activity) -> 20-activity chest claimable!
    const chest1 = await c.request("POST", `/api/game/${saveId}/daily/claim`, { threshold: 20 });
    assert.equal(chest1.status, 200);
    assert.equal(chest1.json.ok, true);
    assert.equal(chest1.json.training.yuanbao, 5);

    // Claiming same chest again rejected
    const chestDup = await c.request("POST", `/api/game/${saveId}/daily/claim`, { threshold: 20 });
    assert.equal(chestDup.json.ok, false);
    assert.equal(chestDup.json.training.yuanbao, 5);

    // Forging date completion without date/start fails
    const fakeDate = await c.request("POST", `/api/game/${saveId}/affection/date/complete`, {
      dateId: "fake-id",
      heroId: "diaochan",
      picks: [0, 0, 0]
    });
    assert.equal(fakeDate.status, 200);
    assert.equal(fakeDate.json.result.ok, false);

    // Advance server clock 24h -> free draw available again & daily resets
    srv.advanceMs(24 * 60 * 60 * 1000 + 1000);
    const f3 = await c.request("POST", `/api/game/${saveId}/recruit`, { method: "free", amount: 1 });
    assert.equal(f3.status, 200);
    assert.equal(f3.json.draws.length, 1);

    // Export backup works and carries valid format + checksum
    const exp = await c.request("GET", `/api/saves/${saveId}/export`);
    assert.equal(exp.status, 200);
    assert.equal(exp.json.format, "sanguo-autochess");
    assert.equal(exp.json.version, 1);
  } finally {
    await srv.close();
  }
});

test("friends system: search, requests, reciprocal auto-accept, chat, spar, and remove cleanup", async () => {
  const srv = await startTestServer();
  try {
    const a = srv.createClient();
    const b = srv.createClient();
    const c = srv.createClient();

    const regA = await a.request("POST", "/api/auth/register", { username: "liubei_01", password: "password123", heroName: "刘玄德" });
    const regB = await b.request("POST", "/api/auth/register", { username: "caocao_02", password: "password123", heroName: "曹孟德" });
    const regC = await c.request("POST", "/api/auth/register", { username: "sunquan_03", password: "password123", heroName: "孙仲谋" });

    const uidA = regA.json.user.id;
    const uidB = regB.json.user.id;
    const uidC = regC.json.user.id;
    const saveA = regA.json.save.id;
    const saveB = regB.json.save.id;

    // 1) Recommended list & search (including LIKE wildcard escaping)
    const rec = await a.request("GET", "/api/friends/search");
    assert.equal(rec.status, 200);
    assert.equal(rec.json.recommended, true);
    assert.equal(rec.json.results.length, 2);

    const byHero = await a.request("GET", `/api/friends/search?q=${encodeURIComponent("孟德")}`);
    assert.equal(byHero.status, 200);
    assert.equal(byHero.json.recommended, false);
    assert.equal(byHero.json.results.length, 1);
    assert.equal(byHero.json.results[0].userId, uidB);

    const wild = await a.request("GET", `/api/friends/search?q=${encodeURIComponent("%")}`);
    assert.equal(wild.status, 200);
    assert.equal(wild.json.results.length, 0);

    // 2) Cannot add self, non-friends cannot chat or spar
    assert.equal((await a.request("POST", "/api/friends/request", { targetUserId: uidA })).status, 400);
    assert.equal((await a.request("GET", `/api/friends/${uidB}/messages`)).status, 403);
    assert.equal((await a.request("POST", `/api/friends/${uidB}/messages`, { content: "hi" })).status, 403);
    assert.equal((await a.request("POST", `/api/friends/${uidB}/spar`, {})).status, 403);

    // 3) Request, duplicate check, reject
    const reqAB = await a.request("POST", "/api/friends/request", { targetUserId: uidB });
    assert.equal(reqAB.status, 200);
    assert.equal(reqAB.json.status, "pending");
    assert.equal((await a.request("POST", "/api/friends/request", { targetUserId: uidB })).status, 409);

    const sumB = await b.request("GET", "/api/friends/summary");
    assert.equal(sumB.json.incomingCount, 1);
    assert.equal(sumB.json.totalBadge, 1);

    // A cannot respond to their own outgoing request
    assert.equal(
      (await a.request("POST", "/api/friends/respond", { requestId: reqAB.json.requestId, action: "accept" })).status,
      404
    );

    // B rejects, then A sends again and B accepts
    const rej = await b.request("POST", "/api/friends/respond", {
      requestId: reqAB.json.requestId,
      action: "reject"
    });
    assert.equal(rej.status, 200);
    assert.equal(rej.json.status, "rejected");

    const reqAB2 = await a.request("POST", "/api/friends/request", { targetUserId: uidB });
    assert.equal(reqAB2.json.status, "pending");
    const acc = await b.request("POST", "/api/friends/respond", {
      requestId: reqAB2.json.requestId,
      action: "accept"
    });
    assert.equal(acc.status, 200);
    assert.equal(acc.json.status, "accepted");
    assert.equal((await a.request("POST", "/api/friends/request", { targetUserId: uidB })).status, 409);

    // 4) Reciprocal request auto-accepts (A->C, then C->A)
    const reqAC = await a.request("POST", "/api/friends/request", { targetUserId: uidC });
    assert.equal(reqAC.json.status, "pending");
    const reqCA = await c.request("POST", "/api/friends/request", { targetUserId: uidA });
    assert.equal(reqCA.status, 200);
    assert.equal(reqCA.json.status, "accepted");
    assert.equal((await a.request("GET", "/api/friends")).json.friends.length, 2);

    // 5) Chat send/receive, validation, unread badge, mark-read, afterId incremental fetch
    assert.equal((await a.request("POST", `/api/friends/${uidB}/messages`, { content: "   " })).status, 400);
    assert.equal((await a.request("POST", `/api/friends/${uidB}/messages`, { content: "x".repeat(301) })).status, 400);

    const m1 = await a.request("POST", `/api/friends/${uidB}/messages`, { content: "孟德兄近来可好？" });
    assert.equal(m1.status, 201);
    srv.advanceMs(1000);
    const m2 = await a.request("POST", `/api/friends/${uidB}/messages`, { content: "要不要切磋一局？" });
    assert.equal(m2.status, 201);

    const sumB2 = await b.request("GET", "/api/friends/summary");
    assert.equal(sumB2.json.unreadCount, 2);
    assert.equal(sumB2.json.totalBadge, 2);

    // B fetches messages -> unread clears
    const msgsB = await b.request("GET", `/api/friends/${uidA}/messages`);
    assert.equal(msgsB.status, 200);
    assert.equal(msgsB.json.messages.length, 2);
    assert.equal(msgsB.json.summary.unreadCount, 0);

    // Incremental fetch afterId
    const incOnly = await b.request("GET", `/api/friends/${uidA}/messages?afterId=${m1.json.message.id}`);
    assert.equal(incOnly.status, 200);
    assert.equal(incOnly.json.messages.length, 1);
    assert.equal(incOnly.json.messages[0].content, "要不要切磋一局？");

    // 6) Spar validation when formations are empty
    assert.equal((await a.request("POST", `/api/friends/${uidB}/spar`, {})).status, 400);

    // Seed owned heroes & gear into DB for A and B to test full battle + bonds + zero stamina cost
    const trainingA = {
      owned: ["guanyu", "liubei", "zhangfei"],
      gear: { weapon3: { level: 5, owner: "guanyu", serial: 1 } },
      discovered: ["weapon3"],
      ranks: {
        guanyu: { level: 10, skill: 3, tier: 1 },
        liubei: { level: 8, skill: 2, tier: 0 },
        zhangfei: { level: 8, skill: 2, tier: 0 }
      },
      stamina: { value: 120, at: Date.parse("2026-12-24T04:00:00Z") },
      yuanbao: 500,
      silver: 1000
    };
    const formationA = {
      version: 2,
      seed: 2026,
      formation: {
        starters: [
          { mainId: "guanyu", deputyIds: [] },
          { mainId: "liubei", deputyIds: [] },
          { mainId: "zhangfei", deputyIds: [] }
        ],
        reserves: []
      },
      assist: Array(8).fill(null)
    };
    srv.app.db.prepare("UPDATE saves SET training_json = ?, formation_json = ? WHERE id = ?").run(
      JSON.stringify(trainingA),
      JSON.stringify(formationA),
      saveA
    );

    // Friend B still empty -> blocked
    const sparNoEnemy = await a.request("POST", `/api/friends/${uidB}/spar`, {});
    assert.equal(sparNoEnemy.status, 400);

    const trainingB = {
      owned: ["caocao", "dianwei"],
      gear: {},
      discovered: [],
      ranks: {
        caocao: { level: 10, skill: 3, tier: 0 },
        dianwei: { level: 9, skill: 2, tier: 0 }
      },
      stamina: { value: 90, at: Date.parse("2026-12-24T04:00:00Z") },
      yuanbao: 300,
      silver: 800
    };
    const formationB = {
      version: 2,
      seed: 2026,
      formation: {
        starters: [
          { mainId: "caocao", deputyIds: [] },
          { mainId: "dianwei", deputyIds: [] },
          { mainId: null, deputyIds: [] }
        ],
        reserves: []
      },
      assist: Array(8).fill(null)
    };
    srv.app.db.prepare("UPDATE saves SET training_json = ?, formation_json = ? WHERE id = ?").run(
      JSON.stringify(trainingB),
      JSON.stringify(formationB),
      saveB
    );

    const spar = await a.request("POST", `/api/friends/${uidB}/spar`, {});
    assert.equal(spar.status, 200);
    assert.ok(["player", "enemy", "draw"].includes(spar.json.result.winner));
    assert.ok(spar.json.result.events.length > 0);

    // Verify bond bonus applied for BOTH player (guanyu Taoyuan +15% HP) and enemy (caocao)
    const startEvent = spar.json.result.events.find((e) => e.type === "battle_start");
    const guanyuUnit = startEvent.units.find((u) => u.heroId === "guanyu");
    assert.ok(guanyuUnit.maxHp > 1400, `Expected Taoyuan bond +15% HP on guanyu, got ${guanyuUnit.maxHp}`);
    assert.ok(guanyuUnit.gearNames.includes("青龙偃月刀"));

    // Verify zero stamina/currency mutation on both sides
    const afterA = await a.request("GET", "/api/save");
    const afterB = await b.request("GET", "/api/save");
    assert.equal(afterA.json.save.training.stamina.value, 120);
    assert.equal(afterA.json.save.training.yuanbao, 500);
    assert.equal(afterB.json.save.training.stamina.value, 90);
    assert.equal(afterB.json.save.training.yuanbao, 300);

    // Verify spar record message inserted into chat
    const msgsAfterSpar = await b.request("GET", `/api/friends/${uidA}/messages`);
    const sparMsg = msgsAfterSpar.json.messages.find((m) => m.kind === "spar");
    assert.ok(sparMsg, "Expected spar result message in friend chat");
    assert.match(sparMsg.content, /刘玄德 向 曹孟德 发起切磋/);

    // 7) Remove friend clears friendship and messages
    const del = await a.request("DELETE", `/api/friends/${uidB}`);
    assert.equal(del.status, 200);
    assert.equal((await a.request("DELETE", `/api/friends/${uidB}`)).status, 404);
    assert.equal((await a.request("GET", `/api/friends/${uidB}/messages`)).status, 403);
    assert.equal((await a.request("GET", "/api/friends")).json.friends.length, 1);
  } finally {
    await srv.close();
  }
});

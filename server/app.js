import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { openDatabase } from "./db.js";
import {
  AuthError,
  authenticateRequest,
  buildSessionCookie,
  clearSessionCookie,
  createRateLimiter,
  destroySession,
  loginUser,
  registerUser
} from "./auth.js";
import { createGameService, serverToday } from "./game-service.js";
import { createFriendService } from "./friend-service.js";

const MAX_BODY_BYTES = 256 * 1024;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2"
};

const STATIC_ALLOW_PREFIXES = ["/src/", "/styles/", "/assets/", "/tests/"];
const STATIC_ALLOW_EXACT = new Set(["/", "/index.html"]);

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...extraHeaders
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new AuthError("请求体过大", 413));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!chunks.length) return resolve({});
      try {
        const text = Buffer.concat(chunks).toString("utf8").trim();
        if (!text) return resolve({});
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          return reject(new AuthError("请求格式无效", 400));
        }
        resolve(parsed);
      } catch {
        reject(new AuthError("JSON 解析失败", 400));
      }
    });
    req.on("error", () => reject(new AuthError("读取请求失败", 400)));
  });
}

function clientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.socket?.remoteAddress || "unknown";
}

function checkSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  if (!host) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function serveStatic(staticDir, pathname, req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Method Not Allowed");
    return;
  }
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400);
    res.end("Bad Request");
    return;
  }
  if (decoded.includes("\0") || decoded.includes("\\")) {
    res.writeHead(400);
    res.end("Bad Request");
    return;
  }
  const allowed =
    STATIC_ALLOW_EXACT.has(decoded) ||
    STATIC_ALLOW_PREFIXES.some((prefix) => decoded.startsWith(prefix));
  if (!allowed) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
    return;
  }
  const rel = decoded === "/" ? "index.html" : decoded.slice(1);
  const fullPath = path.resolve(staticDir, rel);
  const rootResolved = path.resolve(staticDir);
  if (!fullPath.startsWith(rootResolved + path.sep) && fullPath !== rootResolved) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  let stat;
  try {
    stat = fs.statSync(fullPath);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
    return;
  }
  if (!stat.isFile()) {
    res.writeHead(404);
    res.end("Not Found");
    return;
  }
  const ext = path.extname(fullPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";
  const cacheControl = decoded.startsWith("/assets/")
    ? "public, max-age=86400"
    : "no-cache";
  res.writeHead(200, {
    "Content-Type": contentType,
    "Content-Length": stat.size,
    "Cache-Control": cacheControl,
    "X-Content-Type-Options": "nosniff"
  });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  fs.createReadStream(fullPath).pipe(res);
}

export function createApp({
  dbPath = ":memory:",
  staticDir = null,
  nowFn = () => Date.now(),
  rngFn,
  authRateLimit = { windowMs: 5 * 60 * 1000, max: 30 }
} = {}) {
  const db = openDatabase(dbPath);
  const game = createGameService(db, { nowFn, rngFn });
  const friends = createFriendService(db, { nowFn, rngFn });
  const checkAuthRate = createRateLimiter(authRateLimit);
  const checkSocialRate = createRateLimiter({ windowMs: 60_000, max: 30 });

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
      const pathname = url.pathname;
      const method = req.method || "GET";

      if (!pathname.startsWith("/api/")) {
        if (staticDir) {
          serveStatic(staticDir, pathname, req, res);
          return;
        }
        sendJson(res, 404, { error: "Not Found" });
        return;
      }

      if (method !== "GET" && method !== "HEAD" && !checkSameOrigin(req)) {
        sendJson(res, 403, { error: "跨站请求已被拒绝" });
        return;
      }

      // Health check
      if (pathname === "/api/health" && method === "GET") {
        const ts = nowFn();
        sendJson(res, 200, {
          ok: true,
          mode: "online",
          serverNow: ts,
          serverToday: serverToday(ts)
        });
        return;
      }

      // Auth routes
      if (pathname === "/api/auth/register" && method === "POST") {
        if (!checkAuthRate(`reg:${clientIp(req)}`, nowFn())) {
          throw new AuthError("请求过于频繁，请稍后再试", 429);
        }
        const body = await readJsonBody(req);
        const heroName = typeof body.heroName === "string" ? body.heroName.trim() : "";
        if (heroName && [...heroName].length > 12) {
          throw new AuthError("请输入 1 至 12 个字符的主角姓名", 400);
        }
        const result = registerUser(db, body.username, body.password, nowFn());
        let save = null;
        if (heroName) {
          save = game.createSave(result.user.id, 0, heroName).save;
        }
        const ts = nowFn();
        sendJson(
          res,
          201,
          { user: result.user, save, serverNow: ts, serverToday: serverToday(ts) },
          { "Set-Cookie": buildSessionCookie(result.token, req) }
        );
        return;
      }

      if (pathname === "/api/auth/login" && method === "POST") {
        if (!checkAuthRate(`login:${clientIp(req)}`, nowFn())) {
          throw new AuthError("登录尝试过于频繁，请稍后再试", 429);
        }
        const body = await readJsonBody(req);
        const result = loginUser(db, body.username, body.password, nowFn());
        const ts = nowFn();
        sendJson(
          res,
          200,
          { user: result.user, serverNow: ts, serverToday: serverToday(ts) },
          { "Set-Cookie": buildSessionCookie(result.token, req) }
        );
        return;
      }

      if (pathname === "/api/auth/logout" && method === "POST") {
        destroySession(db, req);
        sendJson(res, 200, { ok: true }, { "Set-Cookie": clearSessionCookie(req) });
        return;
      }

      if (pathname === "/api/auth/me" && method === "GET") {
        const user = authenticateRequest(db, req, nowFn());
        if (!user) {
          sendJson(res, 401, { error: "未登录或登录已过期" });
          return;
        }
        const ts = nowFn();
        sendJson(res, 200, { user, serverNow: ts, serverToday: serverToday(ts) });
        return;
      }

      // All remaining /api/* routes require authentication
      const user = authenticateRequest(db, req, nowFn());
      if (!user) {
        sendJson(res, 401, { error: "请先登录账号" });
        return;
      }

      // Single cloud save per account
      if (pathname === "/api/save" && method === "GET") {
        sendJson(res, 200, game.getPrimarySave(user.id));
        return;
      }

      if (pathname === "/api/save" && method === "POST") {
        const body = await readJsonBody(req);
        sendJson(res, 201, game.createSave(user.id, 0, body.name));
        return;
      }

      // Friend system routes (static sub-paths before :friendUserId)
      if (pathname === "/api/friends/summary" && method === "GET") {
        const ts = nowFn();
        sendJson(res, 200, { ...friends.getSummary(user.id), serverNow: ts, serverToday: serverToday(ts) });
        return;
      }
      if (pathname === "/api/friends/search" && method === "GET") {
        const q = url.searchParams.get("q") || "";
        sendJson(res, 200, friends.searchUsers(user.id, q));
        return;
      }
      if (pathname === "/api/friends/request" && method === "POST") {
        if (!checkSocialRate(`req:${user.id}`, nowFn())) {
          throw new AuthError("操作过于频繁，请稍后再试", 429);
        }
        const body = await readJsonBody(req);
        sendJson(res, 200, friends.sendRequest(user.id, body));
        return;
      }
      if (pathname === "/api/friends/respond" && method === "POST") {
        const body = await readJsonBody(req);
        sendJson(res, 200, friends.respondRequest(user.id, body.requestId, body.action));
        return;
      }
      if (pathname === "/api/friends" && method === "GET") {
        sendJson(res, 200, friends.listFriends(user.id));
        return;
      }
      const friendMatch = /^\/api\/friends\/([^/]+)(?:\/([^/]+))?$/.exec(pathname);
      if (friendMatch) {
        const friendUserId = decodeURIComponent(friendMatch[1]);
        const sub = friendMatch[2] || "";
        if (!sub && method === "DELETE") {
          sendJson(res, 200, friends.removeFriend(user.id, friendUserId));
          return;
        }
        if (sub === "messages" && method === "GET") {
          const afterId = Number(url.searchParams.get("afterId") || 0);
          const limit = Number(url.searchParams.get("limit") || 60);
          sendJson(res, 200, friends.getMessages(user.id, friendUserId, { afterId, limit }));
          return;
        }
        if (sub === "messages" && method === "POST") {
          if (!checkSocialRate(`msg:${user.id}`, nowFn())) {
            throw new AuthError("发送过于频繁，请稍后再试", 429);
          }
          const body = await readJsonBody(req);
          sendJson(res, 201, friends.sendMessage(user.id, friendUserId, body.content));
          return;
        }
        if (sub === "spar" && method === "POST") {
          if (!checkSocialRate(`spar:${user.id}`, nowFn())) {
            throw new AuthError("切磋过于频繁，请稍后再试", 429);
          }
          sendJson(res, 200, friends.sparFriend(user.id, friendUserId));
          return;
        }
      }

      // Legacy save routes (single save enforced)
      if (pathname === "/api/saves" && method === "GET") {
        sendJson(res, 200, game.listSaves(user.id));
        return;
      }

      if (pathname === "/api/saves" && method === "POST") {
        const body = await readJsonBody(req);
        sendJson(res, 201, game.createSave(user.id, body.slotIndex ?? 0, body.name));
        return;
      }

      const saveMatch = /^\/api\/saves\/([^/]+)(?:\/([^/]+))?$/.exec(pathname);
      if (saveMatch) {
        const saveId = decodeURIComponent(saveMatch[1]);
        const sub = saveMatch[2] || "";
        if (!sub && method === "GET") {
          sendJson(res, 200, game.openSave(user.id, saveId));
          return;
        }
        if (!sub && method === "DELETE") {
          sendJson(res, 200, game.deleteSave(user.id, saveId));
          return;
        }
        if (sub === "export" && method === "GET") {
          sendJson(res, 200, game.exportSave(user.id, saveId));
          return;
        }
        if (sub === "profile" && method === "POST") {
          const body = await readJsonBody(req);
          sendJson(res, 200, game.editProfile(user.id, saveId, body.name, body.avatar));
          return;
        }
        if (sub === "home-hero" && method === "POST") {
          const body = await readJsonBody(req);
          sendJson(res, 200, game.updateHomeHero(user.id, saveId, body.heroId));
          return;
        }
      }

      // Authoritative gameplay endpoints
      const gameMatch = /^\/api\/game\/([^/]+)\/(.+)$/.exec(pathname);
      if (gameMatch) {
        const saveId = decodeURIComponent(gameMatch[1]);
        const action = gameMatch[2];
        const body = method === "GET" ? {} : await readJsonBody(req);

        if (action === "formation" && method === "PUT") {
          sendJson(res, 200, game.updateFormation(user.id, saveId, body));
          return;
        }
        if (action === "guide/advance" && method === "POST") {
          sendJson(res, 200, game.advanceGuide(user.id, saveId, body.step));
          return;
        }
        if (action === "guide/train-luzhi" && method === "POST") {
          sendJson(res, 200, game.guideTrainLuzhi(user.id, saveId));
          return;
        }
        if (action === "guide/prepare-elite" && method === "POST") {
          sendJson(res, 200, game.guidePrepareElite(user.id, saveId));
          return;
        }
        if (action === "battle/start" && method === "POST") {
          sendJson(res, 200, game.startStageBattle(user.id, saveId, body.stageKey));
          return;
        }
        if (action === "battle/free" && method === "POST") {
          sendJson(res, 200, game.startFreeBattle(user.id, saveId, body.seed));
          return;
        }
        if (action === "battle/finish" && method === "POST") {
          sendJson(
            res,
            200,
            game.finishBattle(user.id, saveId, body.battleId, Boolean(body.forfeited))
          );
          return;
        }
        if (action === "recruit" && method === "POST") {
          sendJson(res, 200, game.doRecruit(user.id, saveId, body.method, body.amount));
          return;
        }
        if (action === "training/action" && method === "POST") {
          sendJson(
            res,
            200,
            game.doTrainingAction(user.id, saveId, body.heroId, body.type, body.itemId)
          );
          return;
        }
        if (action === "equipment/craft" && method === "POST") {
          sendJson(res, 200, game.doCraftGear(user.id, saveId, body.kind));
          return;
        }
        if (action === "equipment/salvage" && method === "POST") {
          sendJson(res, 200, game.doSalvageGear(user.id, saveId, body.itemId));
          return;
        }
        if (action === "checkin/claim" && method === "POST") {
          sendJson(res, 200, game.doClaimCheckin(user.id, saveId));
          return;
        }
        if (action === "daily/claim" && method === "POST") {
          sendJson(res, 200, game.doClaimDailyChest(user.id, saveId, body.threshold));
          return;
        }
        if (action === "daily/claim-all" && method === "POST") {
          sendJson(res, 200, game.doClaimAllDailyChests(user.id, saveId));
          return;
        }
        if (action === "affection/buy-gift" && method === "POST") {
          sendJson(res, 200, game.doBuyGift(user.id, saveId, body.giftId));
          return;
        }
        if (action === "affection/give-gift" && method === "POST") {
          sendJson(res, 200, game.doGiveGift(user.id, saveId, body.heroId, body.giftId));
          return;
        }
        if (action === "affection/portrait" && method === "POST") {
          sendJson(res, 200, game.doSelectPortrait(user.id, saveId, body.heroId, body.tier));
          return;
        }
        if (action === "affection/date/start" && method === "POST") {
          sendJson(res, 200, game.doStartDate(user.id, saveId, body.heroId));
          return;
        }
        if (action === "affection/date/complete" && method === "POST") {
          sendJson(
            res,
            200,
            game.doCompleteDate(user.id, saveId, body.dateId, body.heroId, body.picks)
          );
          return;
        }
      }

      sendJson(res, 404, { error: "接口不存在" });
    } catch (err) {
      if (err instanceof AuthError) {
        sendJson(res, err.status, { error: err.message });
        return;
      }
      console.error("[server error]", err);
      sendJson(res, 500, { error: "服务器内部错误，请稍后重试" });
    }
  });

  return {
    server,
    db,
    close() {
      return new Promise((resolve) => {
        server.close(() => {
          try {
            db.close();
          } catch {
            // ignore
          }
          resolve();
        });
      });
    }
  };
}

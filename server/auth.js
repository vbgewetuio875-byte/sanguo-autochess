import crypto from "node:crypto";

export const SESSION_COOKIE = "sanguo_sid";
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const USERNAME_RE = /^[\p{L}\p{N}_-]{3,20}$/u;

export function validateUsername(raw) {
  if (typeof raw !== "string") throw new AuthError("请输入账号", 400);
  const username = raw.trim();
  if (!USERNAME_RE.test(username)) {
    throw new AuthError("账号须为 3 至 20 位中英文、数字、下划线或连字符", 400);
  }
  return username;
}

export function validatePassword(raw) {
  if (typeof raw !== "string" || raw.length < 6 || raw.length > 72) {
    throw new AuthError("密码长度须为 6 至 72 位", 400);
  }
  return raw;
}

export class AuthError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password, stored) {
  if (typeof stored !== "string") return false;
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hashHex] = parts;
  const expected = Buffer.from(hashHex, "hex");
  const actual = crypto.scryptSync(password, salt, expected.length);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

export function parseCookies(header) {
  const result = Object.create(null);
  if (typeof header !== "string" || !header) return result;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function buildSessionCookie(token, req, maxAgeSec = Math.floor(SESSION_TTL_MS / 1000)) {
  const proto = String(req?.headers?.["x-forwarded-proto"] || "").toLowerCase();
  const secure = proto === "https" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`;
}

export function clearSessionCookie(req) {
  const proto = String(req?.headers?.["x-forwarded-proto"] || "").toLowerCase();
  const secure = proto === "https" ? "; Secure" : "";
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

export function extractToken(req) {
  const cookies = parseCookies(req?.headers?.cookie);
  if (cookies[SESSION_COOKIE]) return cookies[SESSION_COOKIE];
  const auth = req?.headers?.authorization;
  if (typeof auth === "string" && auth.startsWith("Bearer ")) {
    return auth.slice(7).trim();
  }
  return "";
}

export function createRateLimiter({ windowMs = 5 * 60 * 1000, max = 30 } = {}) {
  const buckets = new Map();
  return function checkLimit(key, now = Date.now()) {
    const entry = buckets.get(key);
    if (!entry || now >= entry.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      if (buckets.size > 4096) {
        for (const [k, v] of buckets) {
          if (now >= v.resetAt) buckets.delete(k);
        }
      }
      return true;
    }
    if (entry.count >= max) return false;
    entry.count += 1;
    return true;
  };
}

export function registerUser(db, usernameRaw, passwordRaw, now = Date.now()) {
  const username = validateUsername(usernameRaw);
  const password = validatePassword(passwordRaw);
  const existing = db.prepare("SELECT id FROM users WHERE username = ?").get(username);
  if (existing) {
    throw new AuthError("该账号已被注册，请更换或直接登录", 409);
  }
  const id = crypto.randomUUID();
  const passwordHash = hashPassword(password);
  db.prepare(
    "INSERT INTO users (id, username, password_hash, created_at, last_login_at) VALUES (?, ?, ?, ?, ?)"
  ).run(id, username, passwordHash, now, now);
  const session = createSession(db, id, now);
  return { user: { id, username }, ...session };
}

export function loginUser(db, usernameRaw, passwordRaw, now = Date.now()) {
  const username = validateUsername(usernameRaw);
  if (typeof passwordRaw !== "string" || !passwordRaw) {
    throw new AuthError("请输入密码", 400);
  }
  const row = db
    .prepare("SELECT id, username, password_hash FROM users WHERE username = ?")
    .get(username);
  if (!row || !verifyPassword(passwordRaw, row.password_hash)) {
    throw new AuthError("账号或密码错误", 401);
  }
  db.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").run(now, row.id);
  const session = createSession(db, row.id, now);
  return { user: { id: row.id, username: row.username }, ...session };
}

export function createSession(db, userId, now = Date.now()) {
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now);
  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const expiresAt = now + SESSION_TTL_MS;
  db.prepare(
    "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)"
  ).run(tokenHash, userId, now, expiresAt);
  return { token, expiresAt };
}

export function destroySession(db, req) {
  const token = extractToken(req);
  if (!token) return;
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
}

export function authenticateRequest(db, req, now = Date.now()) {
  const token = extractToken(req);
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT u.id, u.username, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(hashToken(token));
  if (!row) return null;
  if (row.expires_at <= now) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
    return null;
  }
  return { id: row.id, username: row.username };
}

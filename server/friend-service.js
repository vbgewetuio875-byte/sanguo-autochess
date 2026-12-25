import crypto from "node:crypto";
import { withTransaction } from "./db.js";
import { AuthError } from "./auth.js";
import {
  cryptoRng,
  parseJsonSafe,
  sanitizeFormationForTraining
} from "./game-service.js";
import { normalizeTraining, trainingMap } from "../src/core/training.js";
import { battleRoster } from "../src/core/bonds.js";
import { playerProgress, formationUnlocked } from "../src/core/player.js";
import { validateFormation } from "../src/core/rules.js";
import { runBattle } from "../src/core/battle.js";

const MAX_FRIENDS = 100;
const MAX_MESSAGE_LEN = 300;
const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

function normalizePair(u1, u2) {
  return u1 < u2 ? [u1, u2] : [u2, u1];
}

function escapeLike(str) {
  return str.replace(/[\\%_]/g, "\\$&");
}

function loadPrimarySaveRow(db, userId) {
  return db
    .prepare("SELECT * FROM saves WHERE user_id = ? ORDER BY slot_index ASC LIMIT 1")
    .get(userId) || null;
}

function cleanMessageContent(raw) {
  if (typeof raw !== "string") {
    throw new AuthError("请输入聊天内容", 400);
  }
  const cleaned = raw.replace(CONTROL_CHARS_RE, "").trim();
  const len = [...cleaned].length;
  if (len < 1) {
    throw new AuthError("聊天内容不能为空", 400);
  }
  if (len > MAX_MESSAGE_LEN) {
    throw new AuthError(`聊天内容不能超过 ${MAX_MESSAGE_LEN} 个字符`, 400);
  }
  return cleaned;
}

export function createFriendService(db, { nowFn = () => Date.now(), rngFn = cryptoRng } = {}) {
  function now() {
    return nowFn();
  }

  function isFriend(u1, u2) {
    if (!u1 || !u2 || u1 === u2) return false;
    const [a, b] = normalizePair(u1, u2);
    return Boolean(
      db.prepare("SELECT 1 FROM friendships WHERE user_a = ? AND user_b = ?").get(a, b)
    );
  }

  function countFriends(userId) {
    const row = db
      .prepare("SELECT COUNT(*) AS cnt FROM friendships WHERE user_a = ? OR user_b = ?")
      .get(userId, userId);
    return Number(row?.cnt || 0);
  }

  function buildUserCard(targetUserId) {
    const userRow = db
      .prepare("SELECT id, username, last_login_at FROM users WHERE id = ?")
      .get(targetUserId);
    if (!userRow) return null;

    const saveRow = loadPrimarySaveRow(db, targetUserId);
    if (!saveRow) {
      return {
        userId: userRow.id,
        username: userRow.username,
        heroName: userRow.username,
        avatar: "",
        playerLevel: 1,
        playerLabel: "Lv.1 · 0/100",
        clearedCount: 0,
        ownedCount: 0,
        hasFormation: false,
        starterHeroes: [],
        updatedAt: userRow.last_login_at || 0
      };
    }

    const training = normalizeTraining(parseJsonSafe(saveRow.training_json, null));
    const progress = playerProgress(training);
    const clearedCount = Object.values(training.stages || {}).filter((s) => s?.cleared).length;
    const blob = sanitizeFormationForTraining(parseJsonSafe(saveRow.formation_json, null), training);
    const playerMap = trainingMap(training);
    const starterHeroes = (blob.formation?.starters || [])
      .map((squad) => squad?.mainId)
      .filter((id) => Boolean(id && playerMap[id]))
      .map((id) => ({
        id,
        name: playerMap[id].name,
        stars: playerMap[id].stars,
        level: training.ranks?.[id]?.level || 1
      }));
    const avatar = training.owned.includes(saveRow.avatar) ? saveRow.avatar : "";

    return {
      userId: userRow.id,
      username: userRow.username,
      heroName: saveRow.name,
      avatar,
      playerLevel: progress.level,
      playerLabel: progress.label,
      clearedCount,
      ownedCount: training.owned.length,
      hasFormation: starterHeroes.length > 0,
      starterHeroes,
      updatedAt: saveRow.updated_at || userRow.last_login_at || 0
    };
  }

  function getSummary(userId) {
    const incomingRow = db
      .prepare("SELECT COUNT(*) AS cnt FROM friend_requests WHERE to_user_id = ?")
      .get(userId);
    const unreadRow = db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM friend_messages m
         JOIN friendships f
           ON (f.user_a = m.sender_id AND f.user_b = m.receiver_id)
           OR (f.user_a = m.receiver_id AND f.user_b = m.sender_id)
         WHERE m.receiver_id = ? AND m.read_at IS NULL`
      )
      .get(userId);
    const incomingCount = Number(incomingRow?.cnt || 0);
    const unreadCount = Number(unreadRow?.cnt || 0);
    return {
      incomingCount,
      unreadCount,
      totalBadge: incomingCount + unreadCount
    };
  }

  function listFriends(userId) {
    const friendRows = db
      .prepare(
        `SELECT
           CASE WHEN user_a = ? THEN user_b ELSE user_a END AS friend_id,
           created_at
         FROM friendships
         WHERE user_a = ? OR user_b = ?`
      )
      .all(userId, userId, userId);

    const friends = [];
    for (const row of friendRows) {
      const card = buildUserCard(row.friend_id);
      if (!card) continue;
      const unreadRow = db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM friend_messages
           WHERE sender_id = ? AND receiver_id = ? AND read_at IS NULL`
        )
        .get(row.friend_id, userId);
      const lastRow = db
        .prepare(
          `SELECT id, sender_id, kind, content, created_at FROM friend_messages
           WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
           ORDER BY id DESC LIMIT 1`
        )
        .get(userId, row.friend_id, row.friend_id, userId);

      friends.push({
        ...card,
        friendSince: row.created_at,
        unreadCount: Number(unreadRow?.cnt || 0),
        lastMessage: lastRow
          ? {
              id: lastRow.id,
              senderId: lastRow.sender_id,
              kind: lastRow.kind,
              content: lastRow.content,
              createdAt: lastRow.created_at
            }
          : null
      });
    }

    friends.sort((a, b) => {
      const ta = a.lastMessage?.createdAt || a.friendSince || 0;
      const tb = b.lastMessage?.createdAt || b.friendSince || 0;
      return tb - ta;
    });

    const incomingRows = db
      .prepare(
        `SELECT id, from_user_id, created_at FROM friend_requests
         WHERE to_user_id = ? ORDER BY created_at DESC`
      )
      .all(userId);
    const incoming = incomingRows
      .map((row) => {
        const card = buildUserCard(row.from_user_id);
        return card ? { requestId: row.id, createdAt: row.created_at, ...card } : null;
      })
      .filter(Boolean);

    const outgoingRows = db
      .prepare(
        `SELECT id, to_user_id, created_at FROM friend_requests
         WHERE from_user_id = ? ORDER BY created_at DESC`
      )
      .all(userId);
    const outgoing = outgoingRows
      .map((row) => {
        const card = buildUserCard(row.to_user_id);
        return card ? { requestId: row.id, createdAt: row.created_at, ...card } : null;
      })
      .filter(Boolean);

    return {
      friends,
      incoming,
      outgoing,
      summary: getSummary(userId),
      serverNow: now()
    };
  }

  function relationWith(userId, targetId) {
    if (isFriend(userId, targetId)) return { relation: "friend", requestId: null };
    const inc = db
      .prepare("SELECT id FROM friend_requests WHERE from_user_id = ? AND to_user_id = ?")
      .get(targetId, userId);
    if (inc) return { relation: "incoming_pending", requestId: inc.id };
    const out = db
      .prepare("SELECT id FROM friend_requests WHERE from_user_id = ? AND to_user_id = ?")
      .get(userId, targetId);
    if (out) return { relation: "outgoing_pending", requestId: out.id };
    return { relation: "none", requestId: null };
  }

  function searchUsers(userId, queryRaw = "") {
    const query = typeof queryRaw === "string" ? queryRaw.trim() : "";
    let rows;
    let recommended = false;

    if (!query) {
      recommended = true;
      rows = db
        .prepare(
          `SELECT u.id
           FROM users u
           LEFT JOIN saves s ON s.user_id = u.id
           WHERE u.id != ?
           GROUP BY u.id
           ORDER BY COALESCE(MAX(s.updated_at), u.last_login_at) DESC
           LIMIT 12`
        )
        .all(userId);
    } else {
      const pattern = `%${escapeLike(query)}%`;
      rows = db
        .prepare(
          `SELECT u.id
           FROM users u
           LEFT JOIN saves s ON s.user_id = u.id
           WHERE u.id != ?
             AND (u.username LIKE ? ESCAPE '\\' COLLATE NOCASE
                  OR s.name LIKE ? ESCAPE '\\' COLLATE NOCASE)
           GROUP BY u.id
           ORDER BY COALESCE(MAX(s.updated_at), u.last_login_at) DESC
           LIMIT 20`
        )
        .all(userId, pattern, pattern);
    }

    const results = rows
      .map((row) => {
        const card = buildUserCard(row.id);
        if (!card) return null;
        return { ...card, ...relationWith(userId, row.id) };
      })
      .filter(Boolean);

    return {
      recommended,
      results,
      serverNow: now()
    };
  }

  function resolveTargetUserId({ targetUserId, query }) {
    if (typeof targetUserId === "string" && targetUserId.trim()) {
      const row = db.prepare("SELECT id FROM users WHERE id = ?").get(targetUserId.trim());
      return row?.id || null;
    }
    if (typeof query === "string" && query.trim()) {
      const q = query.trim();
      const byUsername = db
        .prepare("SELECT id FROM users WHERE username = ? COLLATE NOCASE LIMIT 1")
        .get(q);
      if (byUsername) return byUsername.id;
      const byHero = db
        .prepare("SELECT user_id FROM saves WHERE name = ? COLLATE NOCASE ORDER BY updated_at DESC LIMIT 1")
        .get(q);
      if (byHero) return byHero.user_id;
    }
    return null;
  }

  function sendRequest(userId, body = {}) {
    const ts = now();
    return withTransaction(db, () => {
      const targetId = resolveTargetUserId(body);
      if (!targetId) throw new AuthError("未找到该玩家，请确认账号或主角名", 404);
      if (targetId === userId) throw new AuthError("不能添加自己为好友", 400);
      if (isFriend(userId, targetId)) throw new AuthError("对方已是你的好友", 409);
      if (countFriends(userId) >= MAX_FRIENDS) {
        throw new AuthError(`好友数量已达上限（${MAX_FRIENDS} 人）`, 400);
      }

      const outgoing = db
        .prepare("SELECT id FROM friend_requests WHERE from_user_id = ? AND to_user_id = ?")
        .get(userId, targetId);
      if (outgoing) throw new AuthError("已向对方发送过好友申请，请等待对方确认", 409);

      const reciprocal = db
        .prepare("SELECT id FROM friend_requests WHERE from_user_id = ? AND to_user_id = ?")
        .get(targetId, userId);
      if (reciprocal) {
        if (countFriends(targetId) >= MAX_FRIENDS) {
          throw new AuthError("对方好友数量已达上限", 400);
        }
        const [a, b] = normalizePair(userId, targetId);
        db.prepare(
          "DELETE FROM friend_requests WHERE (from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?)"
        ).run(userId, targetId, targetId, userId);
        db.prepare(
          "INSERT OR IGNORE INTO friendships (user_a, user_b, created_at) VALUES (?, ?, ?)"
        ).run(a, b, ts);
        return {
          status: "accepted",
          message: "对方也曾向你发起申请，已直接成为好友！",
          friend: buildUserCard(targetId),
          summary: getSummary(userId),
          serverNow: ts
        };
      }

      const requestId = crypto.randomUUID();
      db.prepare(
        "INSERT INTO friend_requests (id, from_user_id, to_user_id, created_at) VALUES (?, ?, ?, ?)"
      ).run(requestId, userId, targetId, ts);

      return {
        status: "pending",
        requestId,
        message: "好友申请已发送",
        target: buildUserCard(targetId),
        summary: getSummary(userId),
        serverNow: ts
      };
    });
  }

  function respondRequest(userId, requestId, action) {
    if (typeof requestId !== "string" || !requestId.trim()) {
      throw new AuthError("无效的好友申请", 400);
    }
    if (action !== "accept" && action !== "reject") {
      throw new AuthError("无效操作，仅支持同意或拒绝", 400);
    }
    const ts = now();
    return withTransaction(db, () => {
      const reqRow = db
        .prepare("SELECT * FROM friend_requests WHERE id = ?")
        .get(requestId.trim());
      if (!reqRow || reqRow.to_user_id !== userId) {
        throw new AuthError("好友申请不存在或已处理", 404);
      }

      if (action === "reject") {
        db.prepare("DELETE FROM friend_requests WHERE id = ?").run(reqRow.id);
        return {
          status: "rejected",
          message: "已拒绝好友申请",
          summary: getSummary(userId),
          serverNow: ts
        };
      }

      if (countFriends(userId) >= MAX_FRIENDS) {
        throw new AuthError(`好友数量已达上限（${MAX_FRIENDS} 人）`, 400);
      }
      if (countFriends(reqRow.from_user_id) >= MAX_FRIENDS) {
        throw new AuthError("对方好友数量已达上限", 400);
      }

      const [a, b] = normalizePair(userId, reqRow.from_user_id);
      db.prepare(
        "DELETE FROM friend_requests WHERE (from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?)"
      ).run(userId, reqRow.from_user_id, reqRow.from_user_id, userId);
      db.prepare(
        "INSERT OR IGNORE INTO friendships (user_a, user_b, created_at) VALUES (?, ?, ?)"
      ).run(a, b, ts);

      return {
        status: "accepted",
        message: "已同意好友申请，快去聊天或切磋吧！",
        friend: buildUserCard(reqRow.from_user_id),
        summary: getSummary(userId),
        serverNow: ts
      };
    });
  }

  function removeFriend(userId, friendUserId) {
    const ts = now();
    return withTransaction(db, () => {
      if (!isFriend(userId, friendUserId)) {
        throw new AuthError("好友关系不存在", 404);
      }
      const [a, b] = normalizePair(userId, friendUserId);
      db.prepare("DELETE FROM friendships WHERE user_a = ? AND user_b = ?").run(a, b);
      db.prepare(
        `DELETE FROM friend_messages
         WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)`
      ).run(userId, friendUserId, friendUserId, userId);
      return {
        ok: true,
        summary: getSummary(userId),
        serverNow: ts
      };
    });
  }

  function formatMsg(row) {
    return {
      id: row.id,
      senderId: row.sender_id,
      receiverId: row.receiver_id,
      kind: row.kind,
      content: row.content,
      readAt: row.read_at,
      createdAt: row.created_at
    };
  }

  function getMessages(userId, friendUserId, { afterId = 0, limit = 60 } = {}) {
    if (!isFriend(userId, friendUserId)) {
      throw new AuthError("双方不是好友，无法查看聊天记录", 403);
    }
    const ts = now();
    const safeLimit = Math.max(1, Math.min(100, Number.isInteger(limit) ? limit : 60));
    const safeAfter = Number.isInteger(afterId) && afterId > 0 ? afterId : 0;

    return withTransaction(db, () => {
      db.prepare(
        `UPDATE friend_messages
         SET read_at = ?
         WHERE sender_id = ? AND receiver_id = ? AND read_at IS NULL`
      ).run(ts, friendUserId, userId);

      let rows;
      if (safeAfter > 0) {
        rows = db
          .prepare(
            `SELECT * FROM friend_messages
             WHERE ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?))
               AND id > ?
             ORDER BY id ASC
             LIMIT ?`
          )
          .all(userId, friendUserId, friendUserId, userId, safeAfter, safeLimit);
      } else {
        rows = db
          .prepare(
            `SELECT * FROM friend_messages
             WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
             ORDER BY id DESC
             LIMIT ?`
          )
          .all(userId, friendUserId, friendUserId, userId, safeLimit);
        rows.reverse();
      }

      return {
        friend: buildUserCard(friendUserId),
        messages: rows.map(formatMsg),
        summary: getSummary(userId),
        serverNow: ts
      };
    });
  }

  function sendMessage(userId, friendUserId, contentRaw) {
    if (!isFriend(userId, friendUserId)) {
      throw new AuthError("双方不是好友，无法发送消息", 403);
    }
    const content = cleanMessageContent(contentRaw);
    const ts = now();
    const info = db
      .prepare(
        `INSERT INTO friend_messages (sender_id, receiver_id, kind, content, read_at, created_at)
         VALUES (?, ?, 'text', ?, NULL, ?)`
      )
      .run(userId, friendUserId, content, ts);
    const row = db
      .prepare("SELECT * FROM friend_messages WHERE id = ?")
      .get(Number(info.lastInsertRowid));
    return {
      message: formatMsg(row),
      summary: getSummary(userId),
      serverNow: ts
    };
  }

  function loadValidatedBattleSide(userId, emptyMsg) {
    const saveRow = loadPrimarySaveRow(db, userId);
    if (!saveRow) throw new AuthError(emptyMsg, 400);
    const training = normalizeTraining(parseJsonSafe(saveRow.training_json, null));
    const blob = sanitizeFormationForTraining(parseJsonSafe(saveRow.formation_json, null), training);
    const rawMap = trainingMap(training);
    if (!formationUnlocked(blob.formation, training)) {
      throw new AuthError(emptyMsg, 400);
    }
    const check = validateFormation(blob.formation, rawMap, {
      requireAtLeastOneStarter: true
    });
    if (!check.ok) throw new AuthError(emptyMsg, 400);
    return {
      saveRow,
      training,
      blob,
      rawMap
    };
  }

  function sparFriend(userId, friendUserId) {
    if (!isFriend(userId, friendUserId)) {
      throw new AuthError("双方不是好友，无法发起切磋", 403);
    }
    const ts = now();
    const mySide = loadValidatedBattleSide(
      userId,
      "请先在「武将编队」中上阵至少一名首发主将后再发起切磋"
    );
    const friendSide = loadValidatedBattleSide(
      friendUserId,
      "对方尚未在编队中上阵主将，暂时无法切磋"
    );

    const enemyHeroMap = battleRoster(
      friendSide.rawMap,
      friendSide.blob.formation,
      friendSide.blob.assist
    );
    const seed = rngFn().seed;
    const result = runBattle({
      playerFormation: mySide.blob.formation,
      enemyFormation: friendSide.blob.formation,
      seed,
      heroMap: mySide.rawMap,
      enemyHeroMap,
      assist: mySide.blob.assist
    });

    const outcomeText =
      result.winner === "player"
        ? `${mySide.saveRow.name} 获胜`
        : result.winner === "enemy"
          ? `${friendSide.saveRow.name} 获胜`
          : "双方战平";
    const sparText = `⚔️ ${mySide.saveRow.name} 向 ${friendSide.saveRow.name} 发起切磋 · ${outcomeText}（${result.rounds} 回合）`;

    withTransaction(db, () => {
      db.prepare(
        `UPDATE friend_messages
         SET read_at = ?
         WHERE sender_id = ? AND receiver_id = ? AND kind = 'spar' AND read_at IS NULL`
      ).run(ts, userId, friendUserId);
      db.prepare(
        `INSERT INTO friend_messages (sender_id, receiver_id, kind, content, read_at, created_at)
         VALUES (?, ?, 'spar', ?, NULL, ?)`
      ).run(userId, friendUserId, sparText, ts);
    });

    return {
      friend: buildUserCard(friendUserId),
      result,
      seed,
      summary: getSummary(userId),
      serverNow: ts
    };
  }

  return {
    getSummary,
    listFriends,
    searchUsers,
    sendRequest,
    respondRequest,
    removeFriend,
    getMessages,
    sendMessage,
    sparFriend
  };
}

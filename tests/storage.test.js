// 本地编队存档（v2 3+2 结构）保存恢复、v1→v2 自动迁移、损坏回退与存储异常处理断言测试

import { DEFAULT_PLAYER_FORMATION, HERO_MAP, getHeroById } from "../src/core/heroes.js";
import { createEmptySquad, validateFormation } from "../src/core/rules.js";
import {
  LEGACY_SAVE_VERSION,
  LEGACY_STORAGE_KEY,
  SAVE_STATUS,
  SAVE_VERSION,
  STORAGE_KEY,
  clearSavedFormation,
  loadFormation,
  saveFormation
} from "../src/storage/save.js";
import { assert, assertDeepEqual, assertEqual, test } from "./runner.js";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

test("本地存档", "v2 正常保存并完整恢复 3+2 编队与随机种子，且清理同时移除 v2 与旧 v1 键防止复活", () => {
  const storage = createMemoryStorage();
  const customFormation = {
    starters: [
      { mainId: "guanyu", deputyIds: ["zhaoyun", "caocao", "sunquan"] },
      { mainId: "zhugeliang", deputyIds: ["zhouyu", "guojia"] },
      createEmptySquad()
    ],
    reserves: [
      { mainId: "zhangfei", deputyIds: ["huanggai"] },
      { mainId: "dianwei", deputyIds: ["liubei"] }
    ]
  };

  // 先预埋一个旧 v1 键，验证保存 v2 优先读 v2，且清理存档后旧 v1 也不会复活
  storage.setItem(
    LEGACY_STORAGE_KEY,
    JSON.stringify({
      version: LEGACY_SAVE_VERSION,
      seed: 111,
      formation: [
        { mainId: "guanyu", deputyIds: [] },
        { mainId: "zhaoyun", deputyIds: [] }
      ]
    })
  );

  const saved = saveFormation(customFormation, { storage, seed: 998877, heroMap: HERO_MAP });
  assert(saved.ok, "合法 v2 编队保存应成功");

  const loaded = loadFormation({ storage, heroMap: HERO_MAP });
  assertEqual(loaded.restored, true, "应成功从 v2 存档恢复");
  assertEqual(loaded.migratedFromV1, false, "存在 v2 时不应走 v1 迁移");
  assertEqual(loaded.seed, 998877, "随机种子应完整恢复");
  assertDeepEqual(loaded.formation, customFormation, "3+2 编队内容应完整一致");

  assertEqual(clearSavedFormation({ storage }), true, "清理存档应成功");
  assertEqual(storage.getItem(STORAGE_KEY), null, "v2 存档键应被清除");
  assertEqual(storage.getItem(LEGACY_STORAGE_KEY), null, "旧 v1 存档键必须一并清除防止旧档复活");
  const afterClear = loadFormation({ storage, heroMap: HERO_MAP });
  assertEqual(afterClear.restored, false, "清理后应回退默认");
  assertEqual(afterClear.fallbackReason, "empty");
});

test("本地存档", "[MVP-1.4 专项#13] 旧 v1 2v2 存档自动迁移至 v2（保留旧键、写入失败仍可用本次会话、旧冲突档安全回退）", () => {
  // 1) 正常 v1 → v2 迁移
  const storage = createMemoryStorage();
  const legacyV1Payload = {
    version: LEGACY_SAVE_VERSION,
    seed: 556677,
    formation: [
      { mainId: "guanyu", deputyIds: ["zhaoyun", "xiahoudun"] },
      { mainId: "zhugeliang", deputyIds: ["liubei", "guojia"] }
    ]
  };
  storage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(legacyV1Payload));

  const migrated = loadFormation({ storage, heroMap: HERO_MAP });
  assertEqual(migrated.restored, true, "合法 v1 存档应自动迁移恢复");
  assertEqual(migrated.migratedFromV1, true, "应标记 migratedFromV1=true");
  assertEqual(migrated.seed, 556677, "v1 合法种子应完整保留");
  assertEqual(migrated.saveStatus, SAVE_STATUS.SAVED, "迁移成功应写回 v2");
  assertDeepEqual(migrated.formation, {
    starters: [
      { mainId: "guanyu", deputyIds: ["zhaoyun", "xiahoudun"] },
      { mainId: "zhugeliang", deputyIds: ["liubei", "guojia"] },
      createEmptySquad()
    ],
    reserves: []
  });
  assert(Boolean(storage.getItem(STORAGE_KEY)), "迁移后应写入 v2 存储键");
  assert(Boolean(storage.getItem(LEGACY_STORAGE_KEY)), "迁移时应保留旧 v1 键不擅自删除");

  // 再次加载应直接读取 v2（migratedFromV1=false）
  const secondLoad = loadFormation({ storage, heroMap: HERO_MAP });
  assertEqual(secondLoad.restored, true);
  assertEqual(secondLoad.migratedFromV1, false);
  assertDeepEqual(secondLoad.formation, migrated.formation);

  // 2) v1 迁移时写入 v2 抛错：仍允许本次会话使用已迁移编队，且准确标记 FAILED
  const readOnlyV1Storage = {
    getItem: (k) => (k === LEGACY_STORAGE_KEY ? JSON.stringify(legacyV1Payload) : null),
    setItem() {
      throw new Error("QuotaExceededError");
    },
    removeItem() {}
  };
  const migWriteFail = loadFormation({ storage: readOnlyV1Storage, heroMap: HERO_MAP });
  assertEqual(migWriteFail.restored, true, "v2 写入失败时仍允许本次会话使用迁移后的编队");
  assertEqual(migWriteFail.migratedFromV1, true);
  assertEqual(migWriteFail.saveStatus, SAVE_STATUS.FAILED, "v2 写入失败必须如实汇报 FAILED");
  assertEqual(migWriteFail.formation.starters[0].mainId, "guanyu");

  // 3) 含旧版技能冲突（MVP-1.2 关羽+诸葛亮同为攻击技）的 v1 存档：必须拦截并回退新默认 3+2
  const conflictStorage = createMemoryStorage();
  conflictStorage.setItem(
    LEGACY_STORAGE_KEY,
    JSON.stringify({
      version: LEGACY_SAVE_VERSION,
      seed: 20261212,
      formation: [
        { mainId: "guanyu", deputyIds: ["zhugeliang", "xiahoudun", "caocao"] },
        { mainId: "zhaoyun", deputyIds: ["guojia", "huanggai", "liubei"] }
      ]
    })
  );
  const legacyConflict = loadFormation({ storage: conflictStorage, heroMap: HERO_MAP });
  assertEqual(legacyConflict.restored, false, "含类型冲突的旧 v1 存档应被拦截");
  assertEqual(legacyConflict.fallbackReason, "invalid_legacy_formation");
  assertDeepEqual(legacyConflict.formation, DEFAULT_PLAYER_FORMATION, "冲突旧存档应安全回退至 MVP-1.4 默认 3+2 编队");
});

test("本地存档", "[MVP-1.4-R1 P2-01] v2 键缺失、空字符串损坏、JSON 损坏与旧 v1 合法共存时的精确分支", () => {
  const validV1 = JSON.stringify({
    version: LEGACY_SAVE_VERSION,
    seed: 123456,
    formation: [
      { mainId: "guanyu", deputyIds: ["zhaoyun"] },
      { mainId: "zhugeliang", deputyIds: ["liubei"] }
    ]
  });

  // 1) v2 为空字符串 "" 且 v1 合法：必须判定 v2 损坏并回退默认，绝不得回退迁移旧 v1
  const emptyV2Storage = createMemoryStorage();
  emptyV2Storage.setItem(STORAGE_KEY, "");
  emptyV2Storage.setItem(LEGACY_STORAGE_KEY, validV1);
  const emptyV2Res = loadFormation({ storage: emptyV2Storage, heroMap: HERO_MAP });
  assertEqual(emptyV2Res.restored, false, "v2 为空字符串时不得误恢复");
  assertEqual(emptyV2Res.migratedFromV1, false, "v2 为空字符串时绝不得回退迁移旧 v1");
  assertEqual(emptyV2Res.fallbackReason, "corrupted_json", "v2 为空字符串应识别为 corrupted_json");
  assertEqual(emptyV2Res.saveStatus, SAVE_STATUS.FAILED);
  assertDeepEqual(emptyV2Res.formation, DEFAULT_PLAYER_FORMATION);

  // 2) v2 为损坏 JSON 且 v1 合法：同样回退默认，绝不得迁移旧 v1
  const corruptV2Storage = createMemoryStorage();
  corruptV2Storage.setItem(STORAGE_KEY, "{broken-v2");
  corruptV2Storage.setItem(LEGACY_STORAGE_KEY, validV1);
  const corruptV2Res = loadFormation({ storage: corruptV2Storage, heroMap: HERO_MAP });
  assertEqual(corruptV2Res.restored, false);
  assertEqual(corruptV2Res.migratedFromV1, false, "v2 JSON 损坏时绝不得迁移旧 v1");
  assertEqual(corruptV2Res.fallbackReason, "corrupted_json");
  assertDeepEqual(corruptV2Res.formation, DEFAULT_PLAYER_FORMATION);

  // 3) v2 缺失且 v1 为空字符串 ""：应识别为 corrupted_json 而非 empty
  const emptyV1Storage = createMemoryStorage();
  emptyV1Storage.setItem(LEGACY_STORAGE_KEY, "");
  const emptyV1Res = loadFormation({ storage: emptyV1Storage, heroMap: HERO_MAP });
  assertEqual(emptyV1Res.restored, false);
  assertEqual(emptyV1Res.fallbackReason, "corrupted_json", "v1 为空字符串也应视为损坏而非空键");
  assertEqual(emptyV1Res.saveStatus, SAVE_STATUS.FAILED);

  // 4) 两代键均不存在（null）：回退默认且 fallbackReason === "empty"
  const freshStorage = createMemoryStorage();
  const freshRes = loadFormation({ storage: freshStorage, heroMap: HERO_MAP });
  assertEqual(freshRes.restored, false);
  assertEqual(freshRes.migratedFromV1, false);
  assertEqual(freshRes.fallbackReason, "empty");
  assertDeepEqual(freshRes.formation, DEFAULT_PLAYER_FORMATION);
});

test("本地存档", "JSON 损坏、版本号不匹配与非法 v2 编队数据均安全回退默认阵容", () => {
  const storage = createMemoryStorage();

  // 1) 损坏 JSON
  storage.setItem(STORAGE_KEY, "{not-valid-json!!!");
  const corrupt = loadFormation({ storage, heroMap: HERO_MAP });
  assertEqual(corrupt.restored, false);
  assertEqual(corrupt.fallbackReason, "corrupted_json");
  assertDeepEqual(corrupt.formation, DEFAULT_PLAYER_FORMATION, "损坏 JSON 应安全回退默认编队");

  // 2) 版本号不兼容
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({ version: SAVE_VERSION + 99, seed: 1, formation: DEFAULT_PLAYER_FORMATION })
  );
  const badVer = loadFormation({ storage, heroMap: HERO_MAP });
  assertEqual(badVer.restored, false);
  assertEqual(badVer.fallbackReason, "version_mismatch");
  assertDeepEqual(badVer.formation, DEFAULT_PLAYER_FORMATION, "版本异常应安全回退默认编队");

  // 3) v2 存档内含冲突编队（关羽+张飞同攻击技）
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: SAVE_VERSION,
      seed: 1,
      formation: {
        starters: [
          { mainId: "guanyu", deputyIds: ["zhangfei"] },
          { mainId: "zhaoyun", deputyIds: [] },
          createEmptySquad()
        ],
        reserves: []
      }
    })
  );
  const invalidData = loadFormation({ storage, heroMap: HERO_MAP });
  assertEqual(invalidData.restored, false);
  assertEqual(invalidData.fallbackReason, "invalid_formation");
  assertDeepEqual(invalidData.formation, DEFAULT_PLAYER_FORMATION, "非法编队存档应安全回退默认编队");
});

test("本地存档", "[T01] 异常存档含原型链属性 ID 与非数组 deputyIds 时无异常安全回退", () => {
  const storage = createMemoryStorage();

  // 1) 原型链继承属性名绝不得被识别为合法武将
  assertEqual(getHeroById("constructor", { guanyu: HERO_MAP.guanyu }), null, "普通对象 heroMap 不得命中 constructor");
  assertEqual(getHeroById("toString", HERO_MAP), null, "HERO_MAP 不得命中 toString");
  assertEqual(getHeroById("__proto__", HERO_MAP), null, "HERO_MAP 不得命中 __proto__");

  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: SAVE_VERSION,
      seed: 123,
      formation: {
        starters: [
          { mainId: "constructor", deputyIds: ["toString"] },
          { mainId: "__proto__", deputyIds: [] },
          createEmptySquad()
        ],
        reserves: []
      }
    })
  );
  const protoLoad = loadFormation({ storage, heroMap: { ...HERO_MAP } });
  assertEqual(protoLoad.restored, false, "原型链属性 ID 存档必须拒绝");
  assertEqual(protoLoad.fallbackReason, "invalid_formation");
  assertDeepEqual(protoLoad.formation, DEFAULT_PLAYER_FORMATION, "原型链属性 ID 存档应安全回退默认编队");

  // 2) 非数组 deputyIds 必须被严格拒绝
  const nonArrayCheck = validateFormation(
    {
      starters: [
        { mainId: "guanyu", deputyIds: "zhugeliang" },
        { mainId: "zhaoyun", deputyIds: [] },
        createEmptySquad()
      ],
      reserves: []
    },
    HERO_MAP
  );
  assert(!nonArrayCheck.ok, "非数组 deputyIds 必须校验失败");

  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: SAVE_VERSION,
      seed: "bad-seed",
      formation: {
        starters: [
          { mainId: "guanyu", deputyIds: { bad: true } },
          { mainId: "zhaoyun", deputyIds: null },
          createEmptySquad()
        ],
        reserves: []
      }
    })
  );
  const malformedLoad = loadFormation({ storage, heroMap: HERO_MAP });
  assertEqual(malformedLoad.restored, false);
  assertEqual(malformedLoad.fallbackReason, "invalid_formation");
  assertDeepEqual(malformedLoad.formation, DEFAULT_PLAYER_FORMATION, "非数组 deputyIds 存档应安全回退");
});

test("本地存档", "[T03] 存储不可用、读取异常、写入异常均准确回报状态且不误报保存成功", () => {
  // 1) 存储不可用（null）
  const unavailLoad = loadFormation({ storage: null, heroMap: HERO_MAP });
  assertEqual(unavailLoad.restored, false);
  assertEqual(unavailLoad.fallbackReason, "storage_unavailable");
  assertEqual(unavailLoad.saveStatus, SAVE_STATUS.UNAVAILABLE);

  const unavailSave = saveFormation(DEFAULT_PLAYER_FORMATION, { storage: null, heroMap: HERO_MAP });
  assertEqual(unavailSave.ok, false, "存储不可用时绝不得返回 ok=true");
  assertEqual(unavailSave.status, SAVE_STATUS.UNAVAILABLE);

  // 2) 读取抛出异常
  const brokenReadStorage = {
    getItem() {
      throw new Error("SecurityError: read denied");
    },
    setItem() {},
    removeItem() {}
  };
  const readFail = loadFormation({ storage: brokenReadStorage, heroMap: HERO_MAP });
  assertEqual(readFail.restored, false);
  assertEqual(readFail.fallbackReason, "storage_read_error");
  assertEqual(readFail.saveStatus, SAVE_STATUS.FAILED);
  assertDeepEqual(readFail.formation, DEFAULT_PLAYER_FORMATION, "读取异常应回退默认编队");

  // 3) 写入抛出异常（配额/权限拒绝）
  const brokenWriteStorage = {
    getItem: () => null,
    setItem() {
      throw new Error("QuotaExceededError");
    },
    removeItem() {}
  };
  const writeFail = saveFormation(DEFAULT_PLAYER_FORMATION, { storage: brokenWriteStorage, heroMap: HERO_MAP });
  assertEqual(writeFail.ok, false, "写入抛错时绝不得误报保存成功");
  assertEqual(writeFail.status, SAVE_STATUS.FAILED);
  assert(Boolean(writeFail.error && writeFail.error.includes("QuotaExceededError")), "应保留失败原因");
});

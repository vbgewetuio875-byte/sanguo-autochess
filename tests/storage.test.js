// 本地编队存档恢复、损坏回退与版本异常处理断言测试

import { DEFAULT_PLAYER_FORMATION, HERO_MAP, getHeroById } from "../src/core/heroes.js";
import { validateFormation } from "../src/core/rules.js";
import {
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

test("本地存档", "正常保存并完整恢复自定义主副将编队与随机种子，且旧版冲突编队自动回退新默认", () => {
  const storage = createMemoryStorage();
  const customFormation = [
    { mainId: "guanyu", deputyIds: ["zhaoyun", "caocao", "sunquan"] },
    { mainId: "zhugeliang", deputyIds: ["zhouyu", "guojia"] }
  ];

  const saved = saveFormation(customFormation, { storage, seed: 998877, heroMap: HERO_MAP });
  assert(saved.ok, "合法编队保存应成功");

  const loaded = loadFormation({ storage, heroMap: HERO_MAP });
  assertEqual(loaded.restored, true, "应成功从存档恢复");
  assertEqual(loaded.seed, 998877, "随机种子应完整恢复");
  assertDeepEqual(loaded.formation, customFormation, "编队内容应完整一致");

  // 模拟 MVP-1.2 旧默认存档（关羽+诸葛亮现同为攻击技）：版本仍为 1，应自动判定冲突并安全回退新默认编队
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: SAVE_VERSION,
      seed: 20261212,
      formation: [
        { mainId: "guanyu", deputyIds: ["zhugeliang", "xiahoudun", "caocao"] },
        { mainId: "zhaoyun", deputyIds: ["guojia", "huanggai", "liubei"] }
      ]
    })
  );
  const legacyConflict = loadFormation({ storage, heroMap: HERO_MAP });
  assertEqual(legacyConflict.restored, false, "含旧版类型冲突的存档应被拦截");
  assertEqual(legacyConflict.fallbackReason, "invalid_formation");
  assertDeepEqual(legacyConflict.formation, DEFAULT_PLAYER_FORMATION, "冲突旧存档应安全回退至 MVP-1.3 新默认编队");

  assertEqual(clearSavedFormation({ storage }), true, "清理存档应成功");
  const afterClear = loadFormation({ storage, heroMap: HERO_MAP });
  assertEqual(afterClear.restored, false, "清理后应回退默认");
  assertEqual(afterClear.fallbackReason, "empty");
});

test("本地存档", "JSON 损坏、版本号不匹配与非法编队数据均安全回退默认阵容", () => {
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

  // 3) 存档内含冲突编队（关羽+张飞同攻击技）
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: SAVE_VERSION,
      seed: 1,
      formation: [
        { mainId: "guanyu", deputyIds: ["zhangfei"] },
        { mainId: "zhaoyun", deputyIds: [] }
      ]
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
      formation: [
        { mainId: "constructor", deputyIds: ["toString"] },
        { mainId: "__proto__", deputyIds: [] }
      ]
    })
  );
  const protoLoad = loadFormation({ storage, heroMap: { ...HERO_MAP } });
  assertEqual(protoLoad.restored, false, "原型链属性 ID 存档必须拒绝");
  assertEqual(protoLoad.fallbackReason, "invalid_formation");
  assertDeepEqual(protoLoad.formation, DEFAULT_PLAYER_FORMATION, "原型链属性 ID 存档应安全回退默认编队");

  // 2) 非数组 deputyIds 必须被严格拒绝
  const nonArrayCheck = validateFormation(
    [
      { mainId: "guanyu", deputyIds: "zhugeliang" },
      { mainId: "zhaoyun", deputyIds: [] }
    ],
    HERO_MAP
  );
  assert(!nonArrayCheck.ok, "非数组 deputyIds 必须校验失败");

  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      version: SAVE_VERSION,
      seed: "bad-seed",
      formation: [
        { mainId: "guanyu", deputyIds: { bad: true } },
        { mainId: "zhaoyun", deputyIds: null }
      ]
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

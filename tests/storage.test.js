// 本地编队存档恢复、损坏回退与版本异常处理断言测试

import { DEFAULT_PLAYER_FORMATION, HERO_MAP } from "../src/core/heroes.js";
import {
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

test("本地存档", "正常保存并完整恢复自定义主副将编队与随机种子", () => {
  const storage = createMemoryStorage();
  const customFormation = [
    { mainId: "caocao", deputyIds: ["guanyu", "zhugeliang", "xiahoudun"] },
    { mainId: "sunquan", deputyIds: ["zhangfei", "guojia", "huanggai"] }
  ];

  const saved = saveFormation(customFormation, { storage, seed: 998877, heroMap: HERO_MAP });
  assert(saved.ok, "合法编队保存应成功");

  const loaded = loadFormation({ storage, heroMap: HERO_MAP });
  assertEqual(loaded.restored, true, "应成功从存档恢复");
  assertEqual(loaded.seed, 998877, "随机种子应完整恢复");
  assertDeepEqual(loaded.formation, customFormation, "编队内容应完整一致");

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

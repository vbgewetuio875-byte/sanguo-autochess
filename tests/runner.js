// 零依赖轻量级浏览器自动化测试框架（支持断言、汇总统计与失败详情）

const suites = [];

export function test(suiteName, testName, fn) {
  suites.push({ suiteName, testName, fn });
}

export function assert(condition, message = "断言失败") {
  if (!condition) {
    throw new Error(message);
  }
}

export function assertEqual(actual, expected, message = "") {
  if (actual !== expected) {
    throw new Error(
      `${message ? `${message}：` : ""}期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`
    );
  }
}

export function assertDeepEqual(actual, expected, message = "") {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) {
    throw new Error(`${message ? `${message}：` : ""}深度对比不一致\n期望: ${b}\n实际: ${a}`);
  }
}

export function assertThrows(fn, message = "期望抛出异常但未抛出") {
  let threw = false;
  try {
    fn();
  } catch {
    threw = true;
  }
  if (!threw) {
    throw new Error(message);
  }
}

export async function runAllTests() {
  const results = [];
  let passed = 0;
  let failed = 0;

  for (const item of suites) {
    try {
      await item.fn();
      passed += 1;
      results.push({ ...item, ok: true, error: null });
    } catch (err) {
      failed += 1;
      results.push({
        ...item,
        ok: false,
        error: err instanceof Error ? err.message : String(err)
      });
    }
  }

  return {
    total: suites.length,
    passed,
    failed,
    allPassed: failed === 0 && suites.length > 0,
    results
  };
}

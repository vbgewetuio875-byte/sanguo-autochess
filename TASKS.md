# TASKS.md — 项目任务看板

## 阶段一：环境与双 Agent 协作基础设施（已完成）

- [x] 基础系统、资源、权限与目录只读检查（Antigravity）
- [x] 安装官方用户级 Git for Windows（Antigravity）
- [x] 安装官方独立版 Codex CLI（Antigravity）
- [x] 建立项目根目录与共享上下文文档（Antigravity）
- [x] 完成工具版本、UTF-8 中文显示与本地 `127.0.0.1` 测试网页预览验证（Antigravity）
- [x] 用户运行 `codex` 完成账号登录授权（User）
- [x] 验收测试：Codex 读取 `AGENTS.md` 执行只读审查，Antigravity 承接加固并通过回归（Codex + Antigravity）

## 阶段二：MVP 阶段一 — 2D 主副将回合制自动战斗闭环（进行中）

- [x] 由 Codex（`gpt-6.3-astra`）输出《MVP 阶段一规划与执行指令书》（Codex）
- [x] 更新 `AGENTS.md`（新分工）、`GAME_DESIGN.md`、`ARCHITECTURE.md` 与 `TASKS.md`（Antigravity）
- [x] 实现核心逻辑层 `src/core/`（`heroes.js`、`rules.js`、`rng.js`、`skills.js`、`battle.js`）（Antigravity）
- [x] 实现本地存档模块 `src/storage/save.js`（Antigravity）
- [x] 实现 2D 编队与自动战斗 UI（`index.html`、`styles/main.css`、`src/main.js`、`src/ui/*`）（Antigravity）
- [x] 编写并运行浏览器自动化测试套件 `tests/test-runner.html`（17/17 全部通过，含 T01–T05）（Antigravity）
- [x] 完成桌面与移动横屏浏览器端到端实测（含 44px 触控热区实测、顺序副将与存档状态验证）（Antigravity）
- [x] 执行 Codex MVP-1.1 整改（P1-01..03、P2-01..04、T01..T05）并送交复审（Antigravity）
- [x] Codex 复审放行阶段一（Codex，裁决：通过并放行，基线 `99b75f5`，17/17 测试通过，9/9 放行门槛达成）

## 阶段三：MVP-1.2 — 四维属性系统（武力 / 智力 / 统率 / 兵力）升级（进行中）

- [x] 由 Codex 输出《四维属性系统升级规划与执行指令书（MVP-1.2）》（Codex）
- [x] 更新 `GAME_DESIGN.md` 与核心逻辑层 `src/core/`（四维属性、武智取高、统率减伤与先手、被动重构）（Antigravity）
- [x] 更新 2D 编队、战场立牌与日志 UI 展示四维属性与结算明细（Antigravity）
- [x] 更新并扩展浏览器自动化测试与固定种子 `#20261212` 新回归基准（15/15 全部通过）（Antigravity）
- [x] 完成桌面与移动横屏浏览器实测（含旧存档兼容与零速度残留校验）（Antigravity）
- [x] 提交 Codex 复审放行 MVP-1.2（Codex，裁决：通过并放行，基线 `b8a3ff0`，R01–R10 全通过，15/15 测试通过）

## 阶段四：MVP-1.3 — 十二武将专属技能重做与一次性攻防状态系统（进行中）

- [x] 由 Codex 输出《MVP-1.3 十二武将专属技能重做规划与执行指令书》（Codex）
- [x] 更新文档并实现 12 武将专属技能、统一伤害管线与一次性状态机（Antigravity）
- [x] 更新新合法默认阵容、2D 编队/战场状态徽章与详细战斗日志（Antigravity）
- [x] 完成 12 技能独立断言 + P2-01/P2-02 补齐 + MVP-1.3-R1/R2 整改（19/19 通过）与固定种子 `#20261212` 新基准实测（Antigravity）
- [x] 提交 Codex 审核放行并推送至 GitHub Pages 供手机试玩（Codex 放行基线 `e7c4f65`，19/19 通过，已推送 `origin/main`）

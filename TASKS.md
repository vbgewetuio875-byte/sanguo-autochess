# TASKS.md — 项目任务看板

## 阶段一：环境与双 Agent 协作基础设施

- [x] 基础系统、资源、权限与目录只读检查（Antigravity）
- [x] 安装官方用户级 Git for Windows（Antigravity）
- [x] 安装官方独立版 Codex CLI（Antigravity）
- [x] 建立项目根目录与共享上下文文档（`AGENTS.md`、`GAME_DESIGN.md`、`ARCHITECTURE.md`、`TASKS.md`、`HANDOFF.md`、`.gitignore`）（Antigravity）
- [x] 完成 `git --version`、`codex --version`、UTF-8 中文显示与本地 `127.0.0.1` 测试网页预览验证（Antigravity）
- [ ] 用户运行 `codex` 完成账号登录授权（User）
- [ ] 验收测试：Codex 读取 `AGENTS.md` 并执行一次只读代码审查，验证双 Agent 通过 Git 与 `HANDOFF.md` 完成串行交接（Codex + Antigravity）

## 阶段二：三国自走棋需求确认与原型开发（待阶段一验收及用户确认设计后启动）

- [ ] 与用户确认 `GAME_DESIGN.md` 核心玩法与 MVP 范围
- [ ] 搭建 `src/core/` 与 `src/ui/` 最小可运行原型

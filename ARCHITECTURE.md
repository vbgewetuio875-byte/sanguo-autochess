# ARCHITECTURE.md — 轻量级 Web 架构设计

## 1. 设计目标

1. **零重型构建依赖**：优先使用 HTML5 + CSS + 原生 JavaScript（ES Modules），在低磁盘占用的 Windows Server 环境中无需安装 Android 工具链或重量级打包器即可开发、测试与预览。
2. **核心逻辑与界面解耦**：规则引擎独立于浏览器 DOM / Canvas，方便 Codex 进行自动化测试、代码审查与确定性战斗重放。
3. **面向移动端与 Capacitor 封装**：从第一天起约束目录结构、横屏自适应布局、触控事件与纯静态离线资源，便于未来一键封装为 Android APK。

---

## 2. 规划目录结构

```text
sanguo-autochess/
├── AGENTS.md               # 双 Agent 协作规范
├── GAME_DESIGN.md          # 游戏设计文档（用户确认项）
├── ARCHITECTURE.md         # 本架构文档
├── TASKS.md                # 任务清单与进度
├── HANDOFF.md              # 双 Agent 交接日志
├── .gitignore              # Git 忽略规则（含敏感文件防护）
├── index.html              # Web 入口页面（当前为环境验证预览页）
├── scripts/
│   └── serve-local.ps1     # 仅绑定 127.0.0.1 的零依赖本地静态服务器
├── src/                    # （玩法设计确认后按需建立）
│   ├── core/               # 纯 JS 游戏状态、规则与战斗引擎（无 DOM 依赖）
│   ├── ui/                 # 界面渲染、横屏适配与触控/鼠标交互层
│   └── storage/            # 本地存档抽象层（localStorage / IndexedDB）
└── assets/                 # （按需建立）本地离线静态资源（不依赖外部 CDN）
```

---

## 3. 本地预览方案

- 使用项目内置的 `scripts/serve-local.ps1` 启动仅监听 `http://127.0.0.1:<port>/` 的轻量级静态 HTTP 服务器（基于 Windows/PowerShell 内置 `.NET HttpListener`，无需额外安装 Node.js 或 Python）。
- 明确禁止绑定 `0.0.0.0` 或开放防火墙入站端口。

---

## 4. 移动端与未来 Android 打包预留

- **屏幕与触控**：默认横屏视口（`viewport` 禁止误触缩放，核心交互区域按触控点击/拖拽友好尺寸设计，支持 `Pointer Events` 统一鼠标与触摸输入）。
- **离线资源**：所有样式、脚本与素材采用相对路径本地存放，不强依赖外网 CDN。
- **存档机制**：通过 `src/storage/` 封装版本化 JSON 存档（带 `schemaVersion` 字段），兼容浏览器与后续 Capacitor WebView。
- **Android 封装（后期）**：当网页版核心玩法完成后，再在独立阶段按需引入 Node.js + Capacitor 将静态目录封装为 Android APK。

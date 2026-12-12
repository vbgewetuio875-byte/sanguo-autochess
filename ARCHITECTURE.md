# ARCHITECTURE.md — 轻量级 Web 分层架构（MVP 阶段一）

## 1. 设计原则

1. **零重型依赖**：纯 HTML5 + CSS + 原生 JavaScript（ES Modules），无需 Node.js、打包器或任何外部 CDN。
2. **核心逻辑与界面彻底解耦**：`src/core/` 严禁引用 `window`、`document`、`localStorage`、`Date.now()` 或 `Math.random()`，全部通过可注入种子的 PRNG（`src/core/rng.js`）运行，输出完整确定性战斗事件流。
3. **事件流驱动播放**：战斗结果在开战瞬间确定性演算完毕并生成事件序列，UI 播放器仅按事件序列控制 1×/2×/4×、暂停、继续与重播，绝不影响战斗胜负与数值。
4. **面向移动端与 Capacitor 封装**：采用横屏自适应布局、≥ 44px 触控热区、点击优先（无 hover 依赖）、纯离线资源与版本化 `localStorage` 存档。

---

## 2. 目录结构

```text
sanguo-autochess/
├── AGENTS.md                 # 双 Agent 协作规范（Codex 规划指挥审核 / Antigravity 执行测试）
├── GAME_DESIGN.md            # 游戏设计文档（硬规则 / MVP 占位 / 待确认）
├── ARCHITECTURE.md           # 本架构文档
├── TASKS.md                  # 任务看板
├── HANDOFF.md                # 双 Agent 交接日志
├── .gitignore                # 敏感文件与临时文件防护
├── index.html                # 游戏主入口
├── styles/
│   └── main.css              # 2D 编队/战场样式、动效与移动横屏适配
├── scripts/
│   └── serve-local.ps1       # 仅绑定 127.0.0.1 的零依赖静态服务器（带白名单与链接防护）
├── src/
│   ├── main.js               # 应用入口：状态协调、视图切换与模块装配
│   ├── core/
│   │   ├── heroes.js         # 12 名三国武将四维/专属技能（攻4/控4/卖3/被1）与默认 3+2 阵容
│   │   ├── rules.js          # 3 首发 + 0~2 后备编队校验、跨区查重、技能互斥与统一伤害管线
│   │   ├── rng.js            # 确定性种子随机数生成器（Mulberry32）
│   │   ├── skills.js         # 12 武将专属技能判定、自损保护、连触上限、入场被动与状态管理
│   │   └── battle.js         # 最多 3v3 自动战斗引擎（独立 unitId、FIFO 后备补位与事件流）
│   ├── ui/
│   │   ├── formation.js      # 首发 3 席 + 后备 2 席编队面板、后备排序交换、互斥提示与详情卡
│   │   ├── battlefield.js    # 3v3 2D 舞台（左上/右上后备队列、左三右三固定席位、补位动效）
│   │   └── playback.js       # 播放控制（暂停/继续/1x/2x/4x/重播/折叠日志）与战报格式化
│   └── storage/
│       └── save.js           # 版本化本地存档读写（v2 存储键，支持旧 v1 2v2 存档自动迁移与回退）
└── tests/
    ├── test-runner.html      # 零 Node.js 浏览器端自动化测试页面（含 #20261212 替补序列样本）
    ├── runner.js             # 轻量断言库与测试汇总渲染
    ├── rules.test.js         # 3+2 编队规则、空首发/超限/跨区查重与伤害公式测试
    ├── battle.test.js        # 12 技能全回归 + 3v3 与后备替补专项断言与确定性基准测试
    └── storage.test.js       # v2 存档往返、v1→v2 自动迁移、坏档与存储异常回退测试
```

---

## 3. 本地运行与测试方式

- **启动本地预览**（仅绑定 `127.0.0.1`）：
  ```powershell
  pwsh -File .\scripts\serve-local.ps1 -Port 8080
  ```
- **游戏入口**：`http://127.0.0.1:8080/`
- **浏览器自动化测试套件**：`http://127.0.0.1:8080/tests/test-runner.html`

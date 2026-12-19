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
├── assets/
│   └── portraits/            # 12 张 日系透明武将立绘 PNG（纯离线）
├── styles/
│   └── main.css              # 2D 编队/战场样式、华丽国别边框、详情浮层与横屏适配
├── scripts/
│   └── serve-local.ps1       # 仅绑定 127.0.0.1 的零依赖静态服务器（带白名单与链接防护）
├── src/
│   ├── main.js               # 应用入口：状态协调、立绘预加载、VFX/SFX 装配与视图切换
│   ├── core/                 # 纯逻辑战斗引擎（MVP-1.5 严格冻结零改动）
│   │   ├── heroes.js         # 12 名三国武将四维/专属技能（攻4/控4/卖3/被1）与默认 3+2 阵容
│   │   ├── rules.js          # 3 首发 + 0~2 后备编队校验、跨区查重、技能互斥与统一伤害管线
│   │   ├── rng.js            # 确定性种子随机数生成器（Mulberry32）
│   │   ├── skills.js         # 12 武将专属技能判定、自损保护、连触上限、入场被动与状态管理
│   │   └── battle.js         # 最多 3v3 自动战斗引擎（独立 unitId、FIFO 后备补位与事件流）
│   ├── ui/
│   │   ├── portraits.js      # 12 立绘映射、异步预加载、安全纹章降级与蜀/魏/吴内联 SVG 华丽边框
│   │   ├── vfx-presets.js    # 12 技能专属特效预设（独立几何形态/轨迹/粒子）+ 通用特效预设
│   │   ├── vfx.js            # Canvas 2D 特效引擎（单 rAF 循环、动态坐标、粒子上限、reduced-motion）
│   │   ├── sfx-presets.js    # 按武将技能 ID 编排的分层合成预设（见 SFX_DESIGN.md） + 通用战斗音效预设
│   │   ├── sfx.js            # 原生 Web Audio 音效引擎（手势解锁、并发限流、静音/音量持久化）
│   │   ├── presentation.js   # 表现层单向协调器（同步立绘演出、VFX 与 SFX 生命周期）
│   │   ├── formation.js      # 首发 3 席 + 后备 2 席编队面板（全量复用 12 张 Q 版立绘）
│   │   ├── battlefield.js    # 3v3 舞台（框内仅立绘+左上角国籍、框外信息与暂停保护详情浮层）
│   │   └── playback.js       # 播放控制（暂停/继续/倍速/重播/音效开关/音量浮层/折叠日志）
│   └── storage/
│       └── save.js           # 版本化本地存档读写（v2 存储键，支持旧 v1 2v2 存档自动迁移与回退）
└── tests/
    ├── test-runner.html      # 零 Node.js 浏览器自动化测试页面（60 项断言 + 12 张 PNG 透明核验）
    ├── vfx-showcase.html     # 12 技能专属特效与音效独立开发验收台
    ├── runner.js             # 轻量断言库与测试汇总渲染
    ├── rules.test.js         # 3+2 编队规则、空首发/超限/跨区查重与伤害公式测试
    ├── battle.test.js        # 12 技能全回归 + 3v3 与后备替补专项断言与确定性基准测试
    ├── storage.test.js       # v2 存档往返、v1→v2 自动迁移、坏档与存储异常回退测试
    └── presentation.test.js  # MVP-1.5 A/B/C/D 四组 26 项立绘、VFX、SFX 与隔离断言测试
```

---

## 3. 本地运行与测试方式

- **启动本地预览**（仅绑定 `127.0.0.1`）：
  ```powershell
  pwsh -File .\scripts\serve-local.ps1 -Port 8080
  ```
- **游戏入口**：`http://127.0.0.1:8080/`
- **浏览器自动化测试套件**：`http://127.0.0.1:8080/tests/test-runner.html`（共 132 项自动化断言 + 12 张透明 PNG 实时解码校验）
- **12 技能关键帧定格验收台**：`http://127.0.0.1:8080/tests/vfx-showcase.html`（直连生产渲染器，支持 12 技能、左右阵营、目标席位、倍速、特殊分支与 `phase` 进度条定格抓拍）

### MVP-1.6 表现层架构升级（`src/core/*` 严格零改动）
- **`src/ui/skill-timeline.js`**：12 武将技能与普攻的单一时间轴真源（0~1 标准化阶段拍点、1×/2×/4× 时长与合并事件步进等待预算）。
- **`src/ui/skill-geometry.js`**：零 DOM 依赖纯数学模块，负责基于 `getBoundingClientRect()` 的安全驻停点计算、边界裁剪、冲锋/驻停/Hit-Stop/回位曲线、方向性受击击退与阻尼舞台微震。
- **`src/ui/vfx-shapes.js`**：程序化 Canvas 2D 具象图形组件库（青龙偃月刀与刀光残影、双层前后遮挡中国龙与龙鳞、虎首战魂与丈八蛇矛、内外反转太极八卦阵+火龙卷流星、双黑铁重戟、赤金火凤、断链碎甲、重瓣莲花、冰蓝竹简、独眼面甲、魏武大旗与倚天剑、金色双盘天平与碧涛双翼、局部冲击爆裂与地裂）。
- **`src/ui/presentation.js`**：纯只读事件关联分析器 `analyzeBattleEvents()` 与会话级命中去重，确保同一次命中仅播放一次主重击、嵌套反击不被吞并、且绝不篡改核心事件流。
- **`src/ui/sfx.js` & `src/ui/sfx-presets.js`**：按统一时间轴拍点在 `AudioContext.currentTime` 上精确调度多拍打击音效（战鼓、FM 金属、彩色噪声、五声弦磬、卷积空间与总线压缩），真实声部独立计数（桌面 ≤ 12 / 移动 ≤ 8），暂停/静音/重播/返回立即零泄漏取消。
- **`src/ui/battlefield.js` & `src/ui/playback.js`**：仅平移 `.hero-portrait-frame` 视觉层（画框内部严格保持 4 节点零污染），阵亡前缓存坐标快照保护遗计/反击锚点，保留 R1/R2 统一 `pauseReasons` Set 与单一 `startPlayingLoop()`，并在音量浮层中提供 44px 动效模式运行期切换。

## 本地多存档

启动时由 src/ui/profiles.js 选择进度，src/storage/profiles.js 将三个位置分别保存在 sanguo.profile.v1.1 至 sanguo.profile.v1.3。每格记录唯一 ID、姓名和独立的编队、养成数据。音效偏好仍由当前浏览器共享。旧单档首次复制到第一格，确认删除迁入档时才移除旧键。写入前核对 ID，避免旧页面覆盖已重建的档位。

## 主页与方向

src/ui/home.js 通过回调使用当前档资料、养成数据和战斗音效实例。src/ui/viewport.js 读取 sanguo.layout，首次手动指定方向时通过 sessionStorage 一次性恢复当前档，并在同源 iframe 内运行游戏，使媒体查询、弹窗与 Canvas 共用方向。桌面横向窗口切换竖屏后居中显示，触屏设备方向不符时旋转游戏视口。

主页中央立绘读取养成存档的 `homeHero`，缺省与非法值回退 `luzhi`。`src/core/training.js` 负责默认值、四星/五星已拥有筛选和切换校验。全身图沿用 `assets/story/<heroId>-full.png`；若 `getPortraitUrl` 因好感档位返回了非原立绘，则改显示该好感图。长按约 400 毫秒打开更换面板，结果经 `normalizeTraining` 写入本地存档和 JSON 导入导出。

## 好感系统

`src/core/affection.js` 负责五档阈值、礼物购买与赠送、每日约会次数和立绘档位，不读取 DOM、本地存储、系统时间或 `Math.random`。18 段剧情与礼物台词在 `src/core/affection-stories.js`。日期字符串由界面传入，规则与 `src/core/checkin.js` 的自然日相同。

`normalizeTraining` 调用 `normalizeAffection`。旧档没有 `affection` 时补上初始结构和初次礼包；越界好感、档位、日期和礼物数量会就地收束。`src/storage/profiles.js` 仍通过养成对象整包读写，因此三个存档位和 JSON 导入导出自动带上好感进度。

`src/ui/portraits.js` 的 `setAffectionPortraitTiers` 保存玩家当前选择。`getPortraitUrl` 在未指定档位时使用这份映射；显式传入 0，或武将 ID 以 `_b` 结尾时，仍返回原立绘。战场敌方席位传入 0。主页、图鉴、养成、军帐和己方战斗沿用同一入口。红颜阁界面在 `src/ui/affection.js` 与 `styles/affection.css`，由主页「红颜阁」打开。新增立绘为 `assets/portraits/<heroId>_affection_<1..4>.png`。

## 玩家经验与军帐

src/core/player.js 管理累计 playerXP、解锁等级、阵容限制和奖励摘要。玩家等级上限为 60，经验仍按每 100 点升一级、满级经验 5900 封顶。src/core/assist.js 管理 8 个助战槽位、20 至 55 级解锁和与正式编队的唯一性。src/core/bonds.js 计算同阵缘分时同时计入正式编队与助战武将，多人缘分须全部搭档在场才激活，未实装武将或装备只展示不生效；助战武将不进入 `runBattle` 的参战单位。`src/core/equipment.js` 登记装备模板与特效文案，`src/core/gear-effects.js` 在开战、回合开始、行动前后和伤害结算中执行金装与彩装特效，含贯石斧、传国玉玺、朱雀冠、水淹七军与青囊经。src/core/stages.js 在关卡胜利时发放经验。src/main.js 按存档过滤编队与助战并校验上阵和开战，敌方不受玩家等级影响。编队仍采用三首发与有序后备数组，后备上限现为三人。助战名单随编队存档写入 localStorage，并随 JSON 导入导出。src/ui/formation.js 和 styles/formation.css 渲染军帐与助战面板，装备操作复用养成模块。

### 技能封印与好感回忆

- 多段技能的 counterWindow 按施放创建，按单位对象隔离。技能封印只替换本场单位的技能表，保留原技能供临时封印恢复，skill_seal 事件同步状态和属性。阵亡在替补前结算。
- src/core/affection-stories.js 中 BOND_CHAPTERS 按红颜 ID 和好感档位存放回忆。解锁从已有好感经验推导，不新增存档字段。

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

## 阶段四：MVP-1.3 — 十二武将专属技能重做与一次性攻防状态系统（已完成）

- [x] 由 Codex 输出《MVP-1.3 十二武将专属技能重做规划与执行指令书》（Codex）
- [x] 更新文档并实现 12 武将专属技能、统一伤害管线与一次性状态机（Antigravity）
- [x] 更新新合法默认阵容、2D 编队/战场状态徽章与详细战斗日志（Antigravity）
- [x] 完成 12 技能独立断言 + P2-01/P2-02 补齐 + MVP-1.3-R1/R2 整改（19/19 通过）与固定种子 `#20261212` 新基准实测（Antigravity）
- [x] 提交 Codex 审核放行并推送至 GitHub Pages 供手机试玩（Codex 放行基线 `e7c4f65`，19/19 通过，已推送 `origin/main`）

## 阶段五：MVP-1.4 — 最多 3v3 战场与后备按序补位系统（已完成）

- [x] 由 Codex 输出《MVP-1.4 3v3 战场与后备替补系统规划与执行指令书》（Codex）
- [x] 改造编队模型（3 首发 + 0~2 后备）、12 武将默认 3+2 阵容与 v2 本地存档（兼容 v1 自动迁移）（Antigravity）
- [x] 重构战斗引擎：独立 `unitId`、FIFO 后备补位管线、六席固定排序与技能边界（Antigravity）
- [x] 改造 2D UI：左上/右上角后备队列、左三右三固定席位、`anim-enter` 补位动效、折叠日志与点击展开副将详情（Antigravity）
- [x] 全量升级自动化测试至 34/34 通过（保留原有 19 项回归意图 + 新增 14 项专项断言 + MVP-1.4-R1 整改补强并锁定 `#20261212` 实测黄金基准）（Antigravity）
- [x] 完成桌面 `1280×800` 与横屏 `844×390` 双分辨率浏览器端到端实测（含全量 44×44px 触控热区实测、0 报错、0 外链、0 横向溢出、单屏六席同屏可见）（Antigravity）
- [x] 执行 Codex MVP-1.4-R1 整改（P1-01 + P2-01..04）并送交复审（Antigravity）
- [x] 提交 Codex 复审放行并推送至 GitHub Pages（Codex 放行基线 `5f01d75`，34/34 通过，已推送 `origin/main` 并由 GitHub Pages 构建完成）

## 阶段六：MVP-1.5 — 12 武将 Q 版破框立绘、华丽国别边框与技能专属特效/音效（已完成）

- [x] 由 Codex 输出《MVP-1.5 Q版立绘、华丽边框与技能专属特效/音效/动画演出规划与执行指令书》（Codex）
- [x] 完成阶段 1.5-A/B 基线冻结核查、12 技能映射与首批 3 武将样稿（关羽/郭嘉/周瑜），获 Codex 美术方案放行（Antigravity + Codex）
- [x] 制作并优化全部 12 武将 `384×384` 透明底 PNG8+tRNS 立绘（总计 `495.8 KB`，全界面复用与安全降级）（Antigravity）
- [x] 改造战场与编队 UI：蜀/魏/吴 6 层华丽 SVG 边框、框内仅立绘与左上角国籍、框外信息与暂停保护详情浮层（Antigravity）
- [x] 实现 Canvas 2D 12 技能专属特效引擎、Web Audio 程序化合成音效、表现层协调器与独立 12 技能演出验收台（Antigravity）
- [x] 新增 26 项表现层测试 + R1/R2 整改回归（总计 68/68 全通 + 12 张 PNG 实时透明解码通过 + 桌面 `1280×800` 与横屏 `844×390` 全量验收）（Antigravity）
- [x] 执行 Codex MVP-1.5-R1 & R2 整改（全部 P1/P2 项关闭，含暂停原因保护与 R2-01..R2-05）并送交最终复审（Antigravity）
- [x] 提交 Codex 最终复审放行并推送至 GitHub Pages（Codex 放行基线 `951e2a3`，68/68 通过，已推送 `origin/main` 并由 GitHub Pages 构建完成）

## 阶段七：MVP-1.6 神兵降临 · 龙魂觉醒（华丽具象特效、动态冲锋与强打击感同步音效）
- [x] 阶段 0：基线与 12 技能真实事件契约审计（核实 `main @ ef77c82`、`src/core/*` 零差异与全部 12 技能事件序列）
- [x] 阶段 1：建立统一时间轴（`src/ui/skill-timeline.js`）、纯数学动态位移与击退几何（`src/ui/skill-geometry.js`）、只读事件关联与主重击去重（`src/ui/presentation.js`）、合并步进等待与 R1/R2 暂停状态机保护（`src/ui/playback.js`）
- [x] 阶段 2：高质量实现双样板——关羽·武圣（动态抵近冲锋 + 雕花青龙偃月刀召唤/上举/下劈/刀光残影/青龙俯冲/裂地 + 平滑回位）与赵云·龙胆（双条银蓝/银金具象中国龙围绕立绘前后穿行盘旋上升 + 昂首 + 龙鳞护盾）
- [x] 阶段 3：其余 10 武将全面具象化程序绘制（`src/ui/vfx-shapes.js` + `src/ui/vfx.js`）与全 12 技能多拍同步打击感 Web Audio 音效升级（`src/ui/sfx-presets.js` + `src/ui/sfx.js`）
- [x] 阶段 4：升级 `tests/vfx-showcase.html` 关键帧定格验收台、新增 64 条独立自动化测试（132/132 通过）、完成 `1280×800` 与 `844×390` 双分辨率及关键帧抓拍验收
- [x] 阶段 4-R1：完成 Codex 审核 4×P1 + 4×P2 整改（嵌套反击音画同步、四态命中音生命周期与恢复/变速重排、移动端 8 声部上限零自淘汰、手动减动效 CSS 规则补全）并新增 18 项回归测试（150/150 通过）
- [x] 阶段 4-R2：完成 Codex R2 定向整改（R2-A..R2-E）并新增 13 项回归测试（163/163 通过）
- [x] 阶段 4-R2.1：完成最小发布补丁（主重击音层独立预约追踪，防止普通音层成功覆盖主重击失败）并新增 3 项回归测试（总计 **166 / 166** 全通 + 双分辨率冒烟复验通过）
- [ ] 阶段 5：提交 R2.1 补丁（完整 40 位 SHA）给 Codex（`gpt-6.3-astra`）最终签署放行，获准后推送 GitHub Pages

- [x] 2026-12-14 更新 12 位武将的日式二次元女性立绘。
- [x] 取消立绘总容量和分辨率上限，保留体积统计。
- [x] 12 位武将养成、技能研习、战斗发奖与独立存档。
- [x] 序章第一关《陌路初逢》与首次布阵、养成指引。
- [x] 战场沿用剧情背景，隐藏空位，按实际首发人数显示战报。
- [x] 四档品质框、三星黄巾统领及四星卢植。
- [x] 群阵营、装备四槽与 30 级强化、银两和战斗补给。
- [x] 元宝、关卡每日次数、胜利奖励与固定价格自选招募。
- [x] 随机招募替代自选，元宝十连、免费抽、独立双保底与重复武将碎片入档。觉醒另行安排。

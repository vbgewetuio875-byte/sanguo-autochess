# HANDOFF.md — 双 Agent 串行交接日志

> 规则：每次交接时按时间倒序（最新记录在最上方）追加条目，写明执行者、修改内容、验证结果、遗留问题与下一步建议。

---

## [2026-12-14] Codex 初临三国尾声

第七关日限 5，首胜额外 100 元宝，每胜铜装 30%、银装 8%、独立随机三星碎片 30%。战前与尾声在 ui/finale.js，首位助战在 core/prologue.js 按副本编队处理。Chrome 240 项通过，横屏实测战前退出、完整对白、胜利结算与重播，未测实体手机。旧档保留已通关标志，首胜不重发。第一章仍未开放。

## [2026-12-14] Codex 张曼成与序章首领

新增四星张曼成头像、全身立绘、黄天令与双池配置。第七关首领日限 10 次，独立数值，暂不添加对白。Chrome 桌面与模拟横竖屏各 238/238，确认 15 张头像、双池名单、编队立绘和战斗阵容。未测实体手机。后续按用户提供内容补剧情。

## [2026-12-14] Codex 装备背包与分解

首件沿用旧键，同款加序号，逐件记录等级和穿戴。discovered 保存图鉴历史并区分旧档补发。满 50 件拦截剧情，闲置装备确认分解后获得基础价值及强化投入六成。Chrome 桌面和模拟横竖屏各 234/234，满包清理、取消、刷新、再进关均通过。未测实体手机。旧版已转为材料的重复掉落无单件记录，无法追溯恢复。

## [2026-12-14] Codex 六关地图与精英掉落

第四关每日 10 次，其他各 99 次。战斗外独立随机数结算铜 10%、银 1%、统领碎片 10%。第五、六关均为普通关。Chrome 桌面和模拟横竖屏各 231/231，核对关卡显示、掉落、限次、双力士站位。8 级铜装、7 级经略卢植分别 32、38 级单人试打可胜，未测实体手机。后续新精英关需配置对应限次、掉落与碎片归属。

## [2026-12-14] Codex 第三关赠装与第四关调强

第三关首胜后 oath、wear、forge、study、fourth 逐步保存，老档补缺失铜装。新档横屏实测四关连通，29 级卢植空装输、铜装 8 级经略 7 级胜。桌面与模拟横竖屏均 228/228，验证刷新续接。未测实体手机，旧档资源不足时仅支付可完成的升级。

## [2026-12-14] Codex 卢植养成引导及精英正名

第四关精英改回黄巾统领。张曼成预留为独立四星序章首领。第二关首胜后新增 train、third 引导阶段，标准新档卢植升至 29 级，第三关敌方兵力调至 360/310。Chrome 新档横屏跑通前三关，桌面及模拟横竖屏各 226/226，验证重载和余额。未测实体手机。

## [2026-12-14] Codex 初临三国四关地图

新增章节卷轴、道路地图与第三、四关，第一章黄巾之乱暂锁。黄巾术士仅剧情参战，张曼成沿用黄巾统领。桌面、模拟横竖屏均 225/225，核对精英站位、新档引导进第二关、第三关胜利和锁关提示。未测实体设备。第三、四关剧情等待用户补充。

## [2026-12-14] Codex 新档和序章第二关

新档显式写入空 owned 与 gear，旧档保留资产。guide 记录新手阶段，首胜后强制回首页，独立赠送卢植，按实际编队挑战 prologue-2。桌面、模拟横竖屏均 223/223，新档双关通关、专属单抽、编队和回到正常养成招募通过，另测引导中途刷新。未测实体手机。新档暂无装备掉落，后续按用户要求配置。

## [2026-12-14] Codex 招募界面

新增月夜楼阁背景、双武将立绘与独立招募说明，按当前池展示概率和名单，抽取规则不变。桌面、模拟横竖屏各 221/221，验证两池概率和人数、免费单抽、元宝十连及银两扣款。未测实体手机，后续扩池时核对说明页滚动。

## [2026-12-14] Codex 星级平衡

制衡入场必生效且不消耗 RNG，默认种子 20261212 更新为敌胜 13 回合 431 事件。经略按剩余兵力比例护援，破阵回调，五星每级武智统合计 9–11。新增武将遵循 GAME_DESIGN.md 区间及 tests/training.test.js。旧档按等级重算。Chrome 桌面与模拟横竖屏各 221/221，序章通关、重玩退出正常。未测实体手机，后续观察高等级关卡难度。

## [2026-12-14] Codex 五星技能演出

新增 src/ui/finisher.js，复用原时间轴绘制十二种技能，咆哮追加段跟随实际事件。并发仅最新技能显示题字和暗角，四倍速省略题字，减动效沿用简版。未改战斗数值。Chrome 桌面和模拟横竖屏各 219/219，序章通关及重玩退出正常。未测实体手机，后续关注低端机多技能并发帧率。

## [2026-12-14] Codex 全身立绘补齐

新增 13 张透明 PNG，含黄巾统领，保留卢植和二星黄巾兵原图。军帐按需加载 assets/story/<id>-full.png，缺图回退头像。桌面和模拟横竖屏各 218/218，逐一验证 14 张全身图。未测实体手机，后续新增三星及以上武将需同步提供全身图。

## [2026-12-14] Codex 战斗界面精简

横屏工具纵排，移除序章布阵教学。战斗仅显示齿轮与倍速操作，设置暂停、确认退出判负，战报和重播移到结算。桌面、模拟横屏与竖屏各 217/217。验证退出不发奖不退次数、重播不重复结算、满编和小屏显示。入口资源增加版本参数。未测实体手机。

## [2026-12-14] Codex 编队布局精简

主页与更多分列六席两侧，移除底栏和立绘文字，放大主将。自由战斗与解锁说明移至更多，锁链提示短暂显示。Chrome 五种尺寸各 215/215，检查同排、换将和开战。未测实体手机，后续补图可沿用全身布局。

## [2026-12-14] Codex 玩家等级与军帐

关卡胜利暂定 50 经验，100 升级，20 级封顶。按用户确认保留三首发，后备扩展至三人。军帐六席、锁链提示、长按换将、技能装备和卢植全身图已接入。Chrome 桌面、模拟横屏与竖屏各 215/215。验证升至 5 级后重载配副将、18 级六席存取与三后备显示、锁链提示、长按、装备及主页返回第一席。未测实体手机。其余全身立绘待后续补齐。

## [2026-12-14] Codex 主页与个人资料

新增日暮江城背景、七入口主页、存档内更名与头像、图鉴背包、全局布局及音量。新档自动序章，继续游戏进入主页。Chrome 1080×660、844×390、390×844 均 211/211，立绘 14/14。验证七入口、资料保存、剧情姓名、招募扣款、音量同步、触屏模拟旋转与返回选档。已用缺将档验证筛选，未测实体手机。若将来允许销毁装备，需独立维护获得记录。

## [2026-12-14] Codex 序章召唤之谜

调整诸葛亮自报姓名后的对白，黄巾兵打断主角追问，保留布阵教学。桌面、模拟横屏各 209/209，均用自定义姓名逐句播放至一对二开战。未测实体手机，召唤原因留待后续剧情揭晓。

## [2026-12-14] Codex 三个本地存档与主角命名

新增启动选档、编队页切换、满档删除确认及主角姓名对白。旧档自动迁入第一格，新档进入《陌路初逢》。Chrome 桌面及模拟横屏各 209/209，立绘各 14/14，实测三档创建、取消删除、确认重建、冷却隔离与迁移。未测实体手机。新档沿用全员测试阵容。损坏的档位保留原数据，后续可增加导出和恢复工具。

## [2026-12-14] Codex 随机招募与武将碎片

银两与元宝改为随机招募，免费抽继承原冷却。元宝双保底独立存档，同期到达时提前一抽兑现四星。重复自动分解，奖池可查本人碎片。Chrome 桌面及模拟横屏各 203/203，立绘各 14/14。临时缺将档实测两种货币、免费抽、十连和刷新恢复。未测实体手机。后续按需求接入觉醒，沿用 shards 字段。当前序章首通仅 20 元宝，后续需评估元宝来源。

## [2026-12-14] Codex 关卡奖励与自选招募

测试存档保留全员。新增元宝、单关每日 99 次、重复胜利奖励、定价自选与免费自选。桌面及模拟横屏各 199/199，实测首通与重复结算、次数耗尽、败局无奖励及临时缺将档招募读档。正式存档与新手名单后续确定。

## [2026-12-14] Codex 装备与银两

统一群阵营，新增 16 件装备、四类材料、银两与旧档兼容。桌面、模拟横屏各 192/192，验证首通、升级、四槽穿戴、刷新及自由战斗发奖。尚未实机验证，建议跟踪高等级资源消耗。

## [2026-12-14] Codex 品质边框与两名新武将

四档品质覆盖战场、编队、养成和教学。新增黄巾统领、卢植及成长和技能，沿用武圣与反间的演出基础。桌面、横屏模拟各 186/186，14 张立绘通过。建议后续实测新角色强度。

## [2026-12-14] Codex 战场背景与空席显示

战场复用剧情村道图，隐藏空席和空后备，开战日志按首发人数显示。Chrome 桌面、模拟横屏各 183/183，通过序章与满编显示检查。未在实体设备验证。后续关卡可单独配置场景。

## [2026-12-14] Codex 序章第一关

新增剧情、立绘、独立教学编队、黄巾兵猛击与首通养成引导。Chrome 桌面和模拟横屏各 183/183，实测加速播放、通关、升级、刷新、跳过及重复挑战。未在实体手机验证。下一关可继续引导副将搭配。

## [2026-12-14] Codex 武将养成

新增独立养成存档、12 套四维及技能成长、结算奖励、编队和实战联动。Chrome 桌面及模拟横屏各 180/180，通过升级、刷新读档、加速播放结算与重播防重复发奖检查。尚未在实体手机验证，建议后续实测高等级平衡。

## [2026-12-14] Codex 取消立绘上限

容量仅统计，移除最大宽度检查。双分辨率 166/166，立绘 12/12。模拟 640px、总量 1809 KB 通过，240px 被拦截。无已知遗留问题，新增素材沿用此校验。

## [2026-12-14] Codex 更新武将立绘

替换 12 张透明 PNG（352×352，共 952.3 KB），同步页面立绘描述。Chrome 1280×800 和 844×390 模拟横屏各通过 166/166，图片校验 12/12，编队与战斗显示正常。未验证实体手机。后续按用户要求测试通过后直接推送 main。

## [2026-12-13] MVP-1.6-R2.1 最小发布补丁完成（166/166 全通），送交 Codex 最终签署放行 — 执行者：Antigravity

### 补丁内容（严格限定在 Codex R2.1 授权 5 文件内，`src/core/*` 零改动）
- **`src/ui/sfx.js`**：在 `registerVoice()` 成功执行 `start()/stop()` 后同步触发 `onCueStatus({ cue, phase, priority, status: initialStatus })`，使主重击（`priority >= 5`）的预约结果与普通音层完全解耦。
- **`src/ui/presentation.js`**：新增 `createCueTracker(triggerIdx)`，在首次调度与暂停恢复/解除静音/变速重排时均独立追踪 `primaryScheduled` 与 `primaryFailed`，仅当主重击音层自身预约成功且未失败时才置为 `scheduled`；普通音层成功绝不覆盖主重击失败，失败时保持 `cancelled` 由真实 `damage` 精确补偿一次有效重击。
- **`tests/mvp16-r2.test.js`**：新增 `R2-14`（首次调度普通音层成功、主重击单独失败 → `damage` 补偿恰好 1 次有效 `played`）、`R2-15`（恢复重排时主重击单独失败 → 不被覆盖、`damage` 补偿恰好 1 次有效 `played`）、`R2-16`（正常路径主重击预约→起播→消费全流程恰好 1 次、零重复补偿）。

### 复验结果
- **核心绝对冻结核验**：`git diff --exit-code ef77c82 -- src/core/` 退出码 `0`，`git status --short -- src/core/` 为空。
- **自动化测试（`http://127.0.0.1:8080/tests/test-runner.html`）**：**166 / 166 全部通过（失败 0）**（68 + 64 + 18 + 16）；`12/12` 透明 PNG 校验通过（`495.8 KB`）；黄金基准 `Seed: 20261212 | Winner: enemy | Rounds: 17 | Events: 519`；`0` 报错、`0` 外部请求。
- **双分辨率主界面冒烟复验（`http://127.0.0.1:8080/index.html`）**：`1280×800` 4× 完赛（`敌方胜利 519/519`、`.is-dashing=0`、`transform=0`）、`844×390` 六席 `maxBottom=380px <= 390`、`bodyWidth=829 <= 844`、`.is-dashing=0`、`transform=0`、`0` 报错、`0` 外部请求；临时预览服务已关闭。

### 下一步建议
- 提交 `a250b6e..HEAD`（含完整 40 位 SHA）给 Codex（`gpt-6.3-astra`）执行最终发布签署，获准放行后立即推送 `origin/main` 发布至 GitHub Pages。

---

## [2026-12-13] MVP-1.6-R2 定向发布整改完成（163/163 全通，R2-A..R2-E 全关闭），送交 Codex 最终放行 — 执行者：Antigravity

### 整改内容（严格限定在 Codex R2 五项定向范围，`src/core/*` 零改动）
- **R2-A（P1-02 闭环，`src/ui/presentation.js`, `src/ui/sfx.js`）**：
  - `impactStates` 显式区分 `drivenBy: "timeline" | "damage_event"`；初始静音触发后中途解除静音可准确接管 `timeline` 类的 `pending`→`scheduled`（严禁重复重击），且绝不误接管 `damage_event` 类（咆哮 2/3 段）；
  - `sfx.js` 严格区分 `scheduled`（起播前）与 `played`（`audioCtx.currentTime >= startAt` 后）、`evicted`、`cancelled`、`failed`，通过 `onCueStatus` 即时通知协调器将淘汰/失败的关键重击置为 `cancelled` 以便真实 `damage` 补偿；
  - 新增 `skipImpactCues`：真实伤害已消费为 `played` 时，即使视觉帧略落后于 `0.58` 执行变速也绝不再次预约核心重击；
  - 修正 `AudioContext` 惰性初始化后再采样 `currentTime` 的顺序，彻底消除首次起播临界偏差。
- **R2-B（P1-01 画面同步闭环，`src/ui/vfx.js`, `src/ui/vfx-presets.js`, `src/ui/presentation.js`）**：
  - 实战关联模式下咆哮 `skill_trigger` 传入 `eventDrivenFollowHits: true`，Canvas 仅绘制第 1 段穿刺；第 2/3 段在真实 `damage` 到达时精准发射专属 `serpent_spear_thrust`（`pao_xiao_thrust`），彻底杜绝嵌套刚烈反击期间提前出画；
  - 火计中间插入阵亡/遗计后，后续真实目标在 `damage` 时触发专属 `fire_meteor_flare`（`huo_ji_flare`）同步反馈。
- **R2-C（P2-02 显式旋转包围盒，`src/ui/skill-geometry.js`）**：
  - 采用 `peakScale * (halfW * cos(rad) + halfH * sin(rad))` 显式计算旋转+放大+前探后的实际 AABB，安全驻停点与舞台边界双重约束保证全席位组合不越界且与目标严格分离。
- **R2-D（P2-03 统一事件级归属，`src/ui/presentation.js`）**：
  - 移除治疗分支中 `ev.skillName !== "仁德"` 硬编码名称特判，所有无所属技能的 `self_cost` / `status_apply` / `heal` 均统一回退通用反馈，跨回合零过期抑制。
- **R2-E（P2-04 音频异常与暂停剩余等待，`src/ui/sfx.js`, `src/ui/playback.js`）**：
  - `sfx.js` 支持可注入 `timers`、`start/stop` 异常彻底断开并停止节点、`suspended` 时推进宿主定时器仍保留引用供 `stopAll()` 停止；
  - `playback.js` 暂停时记录精确剩余等待时间 `remainingDelayMs`，多重暂停全部解除后按剩余时间精确续跑且严格单定时器。
- **新增与加强测试（`tests/mvp16-r2.test.js`, `tests/mvp16-r1.test.js`）**：新增 `R2-01 .. R2-13` 共 13 项回归测试，同时以真实音频时钟推进加强 `R1-05` / `R1-07` / `R1-10` 断言。

### 复验结果
- **核心绝对冻结核验**：`git diff --exit-code ef77c82 -- src/core/` 退出码 `0`，`git status --short -- src/core/` 为空。
- **自动化测试（`http://127.0.0.1:8080/tests/test-runner.html`）**：**163 / 163 全部通过（失败 0）**（68 + 64 + 18 + 13）；`12/12` 透明 PNG 校验通过（`495.8 KB`）；黄金基准 `Seed: 20261212 | Winner: enemy | Rounds: 17 | Events: 519`；`0` 报错、`0` 外部请求。
- **主界面双分辨率实测（`http://127.0.0.1:8080/index.html`）**：
  - `1280×800`：全特效切换、静音↔解除静音、1×→4×、暂停→继续（`.is-dashing=0`, `transform=0`）、重播 4× 完赛（`敌方胜利 519/519`, 终局 `.is-dashing=0`, `transform=0`），`0` 报错、`0` 外部请求；
  - `844×390`：6 席最大 `bottom=380px <= 390`、`bodyWidth=829 <= 844`、19 个可见按钮及音量滑块/动效按钮（`154×44`）全部 `>= 44×44px`、6 个 `.hero-portrait-frame` 子节点数 `[4,4,4,4,4,4]`、`0` 报错、`0` 外部请求；临时预览服务已关闭。

### 下一步建议
- 提交 `ab80e87..HEAD` 完整差异与测试源码给 Codex（`gpt-6.3-astra`）执行最终放行复审，获准后立即推送 `origin/main` 发布至 GitHub Pages。

---

## [2026-12-13] MVP-1.6-R1 发布前整改完成（150/150 全通，4×P1 + 4×P2 全关闭），送交 Codex 最终复审 — 执行者：Antigravity

### 整改内容（严格限定在 Codex R1 授权范围内，`src/core/*` 零改动）
- **P1-01（嵌套反击与多段/群攻音画同步，`src/ui/presentation.js`, `sfx-presets.js`）**：
  - `analyzeBattleEvents()` 记录多段/群攻中间插入的嵌套反击/阵亡/替补并标注 `afterNested`；
  - 张飞·咆哮第 2/3 段不再于 `skill_trigger` 提前盲播，而是由对应真实 `damage` 事件精准触发 `pao_xiao_hit2` / `pao_xiao_hit3`；火计中间插入阵亡/遗计时后续真实目标补发同步反馈，嵌套反击零吞并、零偏移。
- **P1-02（四态命中音生命周期与恢复/静音/变速重排，`src/ui/presentation.js`, `vfx.js`, `playback.js`）**：
  - 建立显式四态命中状态机 `pending | scheduled | played | cancelled`；仅音频真实调度成功才标记 `scheduled`；
  - 暂停/静音时按当前进度区分已过拍点（转 `played` 绝不补播）与未到达拍点（转 `cancelled`）；恢复/解除静音/中途变速（`1×↔4×`）时取消旧未来节点并调用 `startPhase` 仅重建未来拍点；若 `damage` 到达时处于 `cancelled/pending` 则安全补发一次同步重击，保证每次真实命中最多 1 次主重击、不丢音。
- **P1-03（移动端 8 声部上限零自淘汰与动态裁剪，`src/ui/sfx.js`, `sfx-presets.js`, `main.js`）**：
  - 移动端紧预算（`<= 8`）下精简次级谐波伴音并将破武强化附加音收敛为单声部正弦泛音，实测强化武圣与三段咆哮均 `<= 7-8` 实声部、`0` 次自淘汰且保留全部关键音源；
  - 新增 `enforceVoiceLimit()` 与 `setMaxVoices()`，并在 `window.resize` 时实时执行循环优先级裁剪（12→8 立即压降）；`recentCues` 显式区分 `played | failed | evicted | cancelled`。
- **P1-04（手动减动效全量禁用 CSS 动画与运行期同步，`styles/main.css`, `battlefield.js`, `playback.js`, `main.js`）**：
  - 新增独立于 `@media` 的 `.battle-stage-wrap[data-reduced-motion="true"]` 规则禁用全部入场/受击/起势/冲锋/震屏 CSS 动画；减动效受击改用静态高亮 `.is-hit-static`；`main.js` 在系统偏好变化时同步调用 `playback.syncAudioUi()`。
- **P2-01..P2-04 同步关闭**：
  - `battlefield.js` 在 `initBattleState()` 清空旧战斗 `lastKnownUnitGeo` 缓存（同场阵亡锚点仍保留）；
  - `skill-geometry.js` 将峰值姿态（`1.12×` 缩放与 `8px` 前探）纳入安全驻停与边界裁剪，斜向跨排冲锋零穿透零越界；
  - `presentation.js` 改用事件索引级 `selfCostOwner` / `statusOwner` / `healOwner` 归属并移除 `Math.random()` 改为会话递增序号；
  - `sfx.js` 兜底清理检查 `audioCtx.state === "running"` 与 `audioCtx.currentTime >= endAt`，`suspended` 期间保留引用且异常路径彻底断开节点。
- **新增 18 项回归测试（`tests/mvp16-r1.test.js`）**：完整覆盖 `R1-01 .. R1-18`。

### 复验结果
- **核心绝对冻结核验**：`git diff --exit-code ef77c82 -- src/core/` 退出码 `0`，`git status --short -- src/core/` 为空。
- **自动化测试（`http://127.0.0.1:8080/tests/test-runner.html`）**：**150 / 150 全部通过（失败 0）**（原有 132/132 无删改 + 新增 R1 18/18）；`12/12` 透明 PNG 通过（`495.8 KB`）；黄金基准 `Seed: 20261212 | Winner: enemy | Rounds: 17 | Events: 519`；`0` 报错、`0` 外部请求。
- **主界面真实连续战斗实测（`http://127.0.0.1:8080/index.html`）**：
  - 桌面 `1280×800`：动态切换「动效：全特效演出」（`data-reduced-motion="false"`）→ `1×` 播放 → `4×` → 中途暂停（`.is-dashing=0`、`transform=0`）→ 继续 → 切回减动效（`data-reduced-motion="true"`，`#btn-toggle-motion=154×44px`）→ 重播并 `4×` 完赛（`敌方胜利 519/519`，终局 `.is-dashing=0`、`transform=0`）。
  - 横屏 `844×390`：6 席最大 `bottom=380px <= 390`、`bodyWidth=829 <= 844`、21 个可见按钮及音量滑块/动效按钮均 `>= 44×44px`、6 个 `.hero-portrait-frame` 严格仅含 4 子节点、`0` 控制台报错、`0` 外部请求；验证结束后已关闭临时本机预览服务。

### 下一步建议
- 提交本次 `3defe1c..HEAD` 整改提交给 Codex（`gpt-6.3-astra`）最终复审，获准放行后立即推送 `origin/main` 发布 GitHub Pages。

---

## [2026-12-13] MVP-1.6「神兵降临 · 龙魂觉醒」落地完成（132/132 全通），送交 Codex 最终只读审核 — 执行者：Antigravity

### 修改内容（严格遵循 Codex MVP-1.6 指令书，`src/core/*` 绝对冻结零改动）
- **新增模块**：
  - `src/ui/skill-timeline.js`：统一 12 技能 + 普攻 `0~1` 标准化拍点、`1×/2×/4×` 时长与合并事件等待预算（消除大招与后续伤害等待叠加）。
  - `src/ui/skill-geometry.js`：纯数学动态位移坐标、防穿透安全驻停点、安全边界裁剪、冲锋/Hit-Stop/回位曲线、方向性受击击退与阻尼舞台微震。
  - `src/ui/vfx-shapes.js`：12 武将具象程序化 Canvas 2D 组件库（雕花青龙偃月刀+刀光残影、中国龙含双角/龙须/龙鳞/龙爪与 `evenodd` 立绘前后遮挡、黑金虎首与丈八蛇矛、内外反转太极八卦阵+火龙卷流星、双黑铁重戟、展翅火凤、断链碎甲、重瓣莲花、冰蓝竹简、独眼面甲、魏武大旗与倚天剑、金色双盘天平与江东碧涛双翼、局部冲击爆裂与地裂）。
  - `tests/mvp16.test.js`：新增 64 项独立自动化断言（GEO-01..12 / TL-01..16 / LIFE-01..15 / SFX-01..16 / CANVAS-01..05）。
- **升级模块**：
  - `src/ui/vfx.js` & `src/ui/vfx-presets.js`：单 Canvas 单 rAF 统一时间轴驱动 12 技能具象分镜与动态位移联动，提供直连生产渲染器的 `renderSkillAtPhase()` 定格采样与具象保留式减动效降级，粒子预算仍严控 `160 / 80 / 16`。
  - `src/ui/sfx.js` & `src/ui/sfx-presets.js`：按统一时间轴拍点在 `AudioContext.currentTime` 上多拍调度（低频 Kick 下扫 + 中低频冲击 + 瞬态脆响 + 非整数倍金属泛音 + 软饱和 `WaveShaper` + 龙胆双龙立体声像 `StereoPannerNode`），真实声部独立计费（桌面 ≤ 12 / 移动 ≤ 8，单技能 ≤ 8 绝不自淘汰），暂停/静音/重播/返回零泄漏取消，恢复绝不补播历史拍点。
  - `src/ui/battlefield.js` & `styles/main.css`：仅对 `.hero-portrait-frame` 应用 `translate3d()` 位移（画框内部严格维持原 4 节点零污染），新增方向性击退、局部受击亮闪、克制舞台微震与阵亡坐标快照缓存（保护郭嘉遗计/夏侯惇刚烈锚点），所有暂停/清空/替补/减动效出口幂等归零。
  - `src/ui/presentation.js` & `src/ui/playback.js` & `src/main.js`：新增只读 `analyzeBattleEvents()` 事件关联与 `sessionId:eventIndex:impactIndex` 主重击去重（武圣单次主重击、咆哮按真实段次不补造、火计单主爆+轻脆响、强袭自损/重击分离、刚烈反击不被吞并），严格保留 R1/R2 统一 `pauseReasons` Set 与单一 `startPlayingLoop()`，并在音量浮层新增 44×44px 动效模式运行期切换与系统 `prefers-reduced-motion` 动态监听。
  - `tests/vfx-showcase.html` & `tests/test-runner.html`：升级为支持 12 技能、左右阵营、目标席位、倍速、特殊分支、进度拖动与 URL 调试参数定格的验收台；测试套件集成 `mvp16.test.js`。
  - 同步更新 `GAME_DESIGN.md`、`ARCHITECTURE.md`、`TASKS.md`。

### 验证结果
- **核心绝对冻结核验**：`git diff --exit-code ef77c82 -- src/core/` 退出码 `0`（零修改、零未跟踪文件）。
- **自动化测试（`http://127.0.0.1:8080/tests/test-runner.html`）**：**132 / 132 全部通过（失败 0）**（原有 68/68 + 新增 64/64）；`12/12` 透明 PNG 校验通过（`495.8 KB / 1024 KB`）；黄金基准 `Seed: 20261212 | Winner: enemy | Rounds: 17 | Events: 519` 逐字一致；`0` 控制台报错、`0` 失败请求、`0` 外部网络请求。
- **关键帧视觉抓拍与双分辨率实测（本地 `127.0.0.1:8080`）**：
  - `1280×800` Showcase：关羽 `phase=0.44`（`translate3d(467.2px, 0px, 0px)` 抵近高举雕花青龙偃月刀）、`phase=0.58`（`translate3d(479.2px, 0px, 0px)` 下劈斩击+刀芒+青龙俯冲+地裂）、赵云 `phase=0.45`（银蓝/银金双龙绕身前后穿行盘旋上升）、`phase=0.80`（双龙昂首+六角龙鳞护盾）、诸葛亮 `phase=0.60`（太极八卦阵+火龙卷流星）、典韦 `phase=0.60`（`translate3d(479.2px, 0px, 0px)` 双黑铁重戟交叉砸落）；清空后 `.is-dashing=0`、`transform=0`。
  - `844×390` 横屏：Showcase `wu_sheng@0.58` 关羽真实平移抵近（`translate3d(667.1px, 0px, 0px)`）且刀身完整无裁切；主界面 `index.html` 六席单屏完整可见（`maxBottom=380 <= 390`）、无横向溢出（`bodyWidth=829 <= 844`）、全部可见按钮及音量滑块与新增动效按钮均 `>= 44×44px`（`#btn-toggle-motion = 154×44px`）、`.hero-portrait-frame` 严格仅含原 4 节点、`0` 控制台报错、`0` 外部请求。
  - 临时本机预览服务已在验收结束后关闭。

### 遗留问题
- Windows Server 远程桌面环境系统默认开启 `prefers-reduced-motion: reduce`，首次打开主界面会自动尊重系统偏好进入减动效模式；已在「音量」浮层内提供 44px「动效：减动效（点此全开）」一键切换按钮，方便远程桌面用户随时开启全特效演出。
- 历史验证文件 `src/smoke-test.js` 继续保留未被入口引用（待用户明确同意后统一处理）。
- 真机手机浏览器实测待 Codex 审核放行并发布 GitHub Pages 后由用户在手机端体验反馈。

### 下一步建议
- 提交本次 MVP-1.6 本地提交与完整证据给 Codex（`gpt-6.3-astra`）执行只读最终审核，获准放行后再执行 `git push origin main` 发布到 GitHub Pages。

---

## [2026-12-13] MVP-1.5 正式通过放行并发布 GitHub Pages — 审核官：Codex（`gpt-6.3-astra`）｜发布：Antigravity

### 审核裁决与发布
- **裁决结果**：🟢 **【通过并放行 MVP-1.5（准予推送 GitHub Pages）】**（放行基线 `951e2a3`，`P0: 0 | P1: 0 | P2: 0`）
- **闭环统计**：12 武将 `384×384` 透明底 Q 版立绘（总计 `495.8 KB`）、蜀/魏/吴 6 层华丽国别 SVG 边框、战斗“框内仅立绘+左上角国籍”、暂停保护详情浮层、12 技能专属 Canvas 特效与 12 种物理粒子运动、Web Audio 12 技能程序化合成音效与多来源暂停生命周期保护全部关闭；`src/core/*` 相对 `5f01d75` 严格零改动；自动化测试 **68 / 68** 全通过；黄金基准 `#20261212 → enemy / 17 / 519` 零漂移。
- **线上部署**：已完成推送前核对并将 `951e2a3` 推送至 `origin/main`；经 `gh api repos/vbgewetuio875-byte/sanguo-autochess/pages/builds/latest` 核验 `951e2a33f1d2d82aefb872846939d5ce30962c30` 已完成构建（`status: "built"`, `error: null`, `https_enforced: true`）。
- **线上访问地址**：
  - 游戏主页面：`https://vbgewetuio875-byte.github.io/sanguo-autochess/`
  - 线上自动化测试套件（68 项 + 12 张 PNG 透明解码核验）：`https://vbgewetuio875-byte.github.io/sanguo-autochess/tests/test-runner.html`
  - 12 技能特效与音效独立演出台：`https://vbgewetuio875-byte.github.io/sanguo-autochess/tests/vfx-showcase.html`
- **遗留问题与后续建议**：
  - `sunquan.png`（东吴赤红紫金帝袍/碧眼/紫髯风格适配版）已获 Codex 接受放行，待绘图模型配额恢复后可按需单文件重绘替换。
  - 历史验证文件 `src/smoke-test.js` 继续保留未被入口引用（待用户同意后统一处理）。
  - 等待用户真机横屏试玩反馈后再由 Codex 规划下一阶段。

---

## [2026-12-13] MVP-1.5-R2 暂停生命周期最小范围整改完成（68/68 全通），送交 Codex 最终放行 — 执行者：Antigravity

### 整改内容（严格限定在 Codex R2 授权 4 文件内，`src/core/*` 零改动）
- **`src/ui/playback.js`（关闭最后 1 项 P1-01 缺口）**：
  - `play()` 仅移除 `"manual"` 暂停原因，严禁无条件清除仍然有效的 `"hidden"` 或 `"inspect"`；若仍存在阻塞原因则记录 `wasPlayingBeforeTempPause = true` 并保持 `paused` 与表现层暂停，不启动任何事件定时器；
  - `loadBattle()` 与 `replay()` 清除旧战斗的 `"manual"`/`"inspect"` 但保留或重新检测 `isPageHidden()`，后台开战/重播时保持 `paused`、不启动定时器、不恢复 VFX/SFX；
  - `pause()`/`resume()` 在 `status === "finished"` 时保持 `finished` 不变，绝不因前后台切换重启定时器；全部暂停原因解除且具播放意图时通过 `startPlayingLoop()` 仅启动单个事件定时器；支持可选 `isPageHidden` 与 `timers` 注入以便可控假定时器验证。
- **`tests/presentation.test.js`**：
  - 新增 R2-01..R2-05 共 5 项独立专项回归（后台 `play()`、详情浮层 `play()`、后台 `loadBattle()`/`replay()`、可控假定时器推进 6000ms 游标/音源/特效零增长、终局切换前后台保持 `finished` 且零定时器重启）。

### 验证结果
- **核心冻结证明**：`git diff 5f01d75 -- src/core/` 输出为空。
- **自动化测试（`http://127.0.0.1:8080/tests/test-runner.html`）**：**68 / 68 全部通过（失败 0）**；12/12 PNG 透明资产通过（`495.8 KB`）；黄金基准零漂移（`#20261212 → enemy / 17 / 519`）；`0` 控制台错误、`0` 失败请求、`0` 外部请求。
- **双分辨率冒烟**：桌面 `1280×800` 与横屏 `844×390` 开战 → 暂停 → 继续 → 重播全通过，`seatsOver390 = 0`，无横向溢出，`0` 报错、`0` 外链；验证后已关闭本机临时预览服务。

### 下一步建议
- 提交 `861e5aa..HEAD` 最小范围 R2 diff 给 Codex（`gpt-6.3-astra`）执行最终只读复审，获准放行后推送 `origin/main` 更新 GitHub Pages。

---

## [2026-12-13] MVP-1.5-R1 定向整改闭环（63/63 全通，P1×3 与 P2×4 全部关闭），送交 Codex 复审放行 — 执行者：Antigravity

### 整改内容（全部关闭 Codex 审核 3×P1 + 4×P2，`src/core/*` 严格零改动）
- **P1-01（后台暂停与多原因暂停生命周期）**：`src/ui/playback.js` 引入 `pauseReasons` 集合（`"manual"` / `"inspect"` / `"hidden"`）与 `setHiddenPaused(isHidden)`，`src/main.js` `visibilitychange` 交由播放器统一托管，`src/ui/vfx.js` 在 `paused` 状态下拒绝新特效入队；后台期间事件游标、VFX 队列、新音源均严格归零，且手动暂停/详情浮层未关闭/已终局时切回前台绝不误恢复。
- **P1-02（恢复 `onClear` 回调契约）**：`src/main.js` 恢复 `onClear()` 与 `src/ui/formation.js` 清空按钮完全一致；浏览器实测点击「清空」后首发/后备清零、禁止开战、刷新恢复空存档、点「恢复默认」可正常开战，并新增真实按钮点击回归测试。
- **P1-03（12 种专属粒子物理与 `actorPose` 差异化演出）**：`src/ui/vfx.js` 完整落实全部 12 种 `particleMode` 物理轨迹（月牙切线、3 波分段径向、正弦热流上升、高重力抛落、自身螺旋轨道、二次贝塞尔火羽、双段心跳脉冲、缓慢春晖上升、星轨直线汇聚、窄锥定向钢芒、锁链推进、双臂江潮旋涡）并在 `B02` 中实际步进多帧验证轨迹/重力/角速度差异；`src/ui/battlefield.js` 与 `styles/main.css` 将 11 种 `actorPose` 接入实际起势动画（并在 `prefers-reduced-motion` 下安全禁用）。
- **P2-01（画框 DOM 零隐藏文字、按需动态降级）**：`src/ui/portraits.js` 正常显示仅渲染 `<img>`（以 `data-fallback-*` 缓存降级参数，仅 `error` 时动态创建 `.portrait-fallback-emblem`）；战场 6 席 `.hero-portrait-frame` 实测 `textContent.trim()` 严格为 `["蜀","蜀","魏","蜀","吴","蜀"]`，`.portrait-fallback-emblem` 数为 `0`。
- **P2-02（音量滑块 `44×44px` 触控热区）**：`styles/main.css` 将 `.audio-popover input[type="range"]` 提升为 `min-width: 150px; min-height: 44px; height: 44px`，`844×390` 横屏展开实测滑块 `154×44px`、浮层 `right=696<=844` / `bottom=197<=390`，拖动调节至 `60%` 立即生效。
- **P2-03（真异步测试执行器 + 严格 C03/C05）**：`tests/runner.js` 升级 `async runAllTests()` 并在 `tests/test-runner.html` 使用 `await`；`C03` 改为 `async` 真正等待 `unlock()` Promise；`C05` 区分预约结束 `stop(when)` 与静音主动立即 `stop()`（无参 `immediateStops > 0`）。
- **P2-04（SVG 边框渐变 ID 全局唯一）**：`src/ui/portraits.js` 为每次 `renderFactionFrameSvg()` 递增唯一序列后缀，战场实测 12 个 `<linearGradient id>` 全部唯一（`duplicateGradientIds === 0`）。

### 验证结果
- **核心冻结证明**：`git diff 5f01d75 -- src/core/` 输出为空。
- **自动化测试（`http://127.0.0.1:8080/tests/test-runner.html`）**：**63 / 63 全部通过（失败 0）**；12/12 PNG 透明资产通过（`495.8 KB`）；黄金基准零漂移（`#20261212 → enemy / 17 / 519`）；`0` 控制台报错、`0` 失败请求、`0` 外部请求。
- **双分辨率实测**：桌面 `1280×800` 清空/刷新/恢复默认开战、纯立绘框零隐藏文字、12 个唯一 SVG 渐变 ID 全通过；横屏 `844×390` 音量滑块 `154×44px` 未越界、6 席 `bottom <= 380` 单屏可见、全量触控 `>= 44×44px`、`0` 报错、`0` 外链；验证后已关闭本机临时预览服务。

### 下一步建议
- 提交 `66a7298..HEAD` 整改 diff 给 Codex（`gpt-6.3-astra`）执行只读复审，获正式放行后立即推送 `origin/main` 发布至 GitHub Pages。

---

## [2026-12-13] MVP-1.5 Q版破框立绘、华丽国别边框与 12 技能特效/音效落地完成（60/60 全通），送交 Codex 只读审核 — 执行者：Antigravity

### 修改内容（严格冻结 `src/core/*`，零改动战斗逻辑与黄金基准）
- **12 武将 `384×384` 真透明 Q 版立绘（`assets/portraits/*.png` + `src/ui/portraits.js`）**：
  - 12 张 PNG8+tRNS 透明底 Q 版立绘总计 **495.8 KB**（单张 `36.7–43.7 KB`，远低于 1 MB 预算），浏览器实时 Canvas 像素核验 12/12 全部 `384×384`、透明像素 `65%–71%`；
  - **透明披露**：其中 11 张（关羽、张飞、赵云、诸葛亮、郭嘉、周瑜、夏侯惇、典韦、黄盖、曹操、刘备）由 `image-generator` 统一母提示词生成并抠图；第 12 张孙权（`sunquan.png`，`42.7 KB`）因 `image-generator` 在第 12 次调用触发 4h54m 模型配额上限（`HTTP 429 RESOURCE_EXHAUSTED`），在同画风君主底稿基础上镜像重构并精调为东吴赤红紫金帝袍、碧眼、紫髯（红棕胡须）与吴冠佩剑版本，视觉风格与其余 11 将高度一致，待配额恢复后可单文件无痛替换。
  - `src/ui/portraits.js` 实现统一相对路径映射、异步预加载、防递归 `onerror` 与防后备替换串位的安全文字纹章降级，以及蜀（翡翠暖金龙角祥云）、魏（深靛银金玄铁盾纹铆钉）、吴（朱砂赤金凤羽江潮）三款 6 层内联 SVG 华丽国别边框。
- **战斗“框内仅立绘”与详情浮层（`src/ui/battlefield.js`, `src/ui/formation.js`, `styles/main.css`, `index.html`）**：
  - 战场每个席位严格拆分为框外上方（席位/姓名/替补/阵亡/一次性状态）、中部华丽画框（`.hero-portrait-frame`，框内严格仅显示底纹、轻微破框 Q 版立绘、华丽国别 SVG 边框与左上角独立悬挂国籍角标 `蜀`/`魏`/`吴`，实测 `textContent.trim()` 严格仅含 1 个国籍字）及框外下方（兵力条与兵力值）；
  - 点击任意画框弹出居中详情浮层（大立绘、实时四维、当前状态、携带副将立绘与四类生效技能），支持暂停状态保护（播放中打开临时暂停、关闭恢复播放；用户主动暂停时打开再关闭保持暂停）；
  - 编队页武将池、主副将槽位、选中详情卡与战场后备队列全部复用同一套 12 张本地立绘，零重复资源。
- **12 技能专属 Canvas 2D 特效与 Web Audio 程序化音效（`src/ui/vfx-presets.js`, `vfx.js`, `sfx-presets.js`, `sfx.js`, `presentation.js`, `playback.js`, `main.js`）**：
  - 12 个技能分别配置 12 种独立几何渲染器（青龙月牙弧光、虎啸声波三连突刺、八卦阵烈焰火柱、双戟交叉重劈、银龙螺旋护盾、赤壁火羽弧线、苦肉连触心跳脉冲、仁德甘露光柱与队友祝福弧线、遗计星轨连线与阵亡星陨、刚烈玄铁反刺、奸雄帝王剑柱与压制链、制衡江东蓝潮凤羽）及普攻/受击/治疗/增减益/后备入场/阵亡/胜负演出；
  - 单 rAF 主循环（无活动特效自动休眠）、动态席位坐标、DPR 上限（桌面 2 / 移动 1.5）、粒子上限（160 / 80）、`prefers-reduced-motion` 降级、播放代际 `generation` 清理防异步泄漏；
  - 零外部音频文件的原生 Web Audio 合成器（12 个多层次独立技能音效 + 通用战斗音效 + 限幅压缩 + 最多 8 并发音源限流 + 首次手势解锁 + 静音开关与音量滑块独立存储键 `sanguo.settings.audio.v1` + 切后台 `visibilitychange` 安全静音暂停）。
- **测试与演出验收台（`tests/presentation.test.js`, `tests/test-runner.html`, `tests/vfx-showcase.html`）**：
  - 原有 34 项测试零改动全部保留，新增 A/B/C/D 四组 26 项表现层断言（总计 **60 项**），并新增 `tests/vfx-showcase.html` 供开发验收逐一播放全部 12 个技能及通用演出。

### 验证结果
- **核心冻结检查**：`git diff 5f01d75 -- src/core/` 输出为空（`src/core/*` 零改动）。
- **自动化测试（`http://127.0.0.1:8080/tests/test-runner.html`）**：**60 / 60 全部通过（失败 0）**；12/12 PNG 浏览器实时透明解码通过（`495.8 KB / 1024 KB`）；`0` 控制台报错、`0` 失败请求、`0` 外部请求。
- **固定种子 `#20261212` 黄金基准（零漂移）**：`Winner: enemy | Rounds: 17 | Events: 519 | RemainingReserves: 0/0`。
- **12 技能演出台（`tests/vfx-showcase.html`）**：全部 12 技能、普攻、后备入场、阵亡、我方胜利、减少动态效果、静音按钮全部点击触发无报错，`0` 控制台错误、`0` 外部请求。
- **双分辨率浏览器实测（`http://127.0.0.1:8080/`）**：
  - 桌面 `1280×800`：编队页 25 张立绘全部正常渲染（`0` 破图）；战场 6 个 `.hero-portrait-frame` 框内文字严格仅为 1 个国籍字；详情浮层播放中自动暂停/关闭恢复、手动暂停后关闭保持暂停均验证通过；音效静音与音量滑块正常；4× 播完 `519/519` + 连续 3 次重播与 3 次返回再开战压力测试通过；无横向溢出、`0` 控制台报错、`0` 外部请求。
  - 横屏 `844×390`：6 席全部 `bottom <= 380 <= 390` 单屏完整可见（`seatsOver390 = 0`），存活武将零误显「阵亡」角标，6 个 `.hero-portrait-frame` 均为 `66×64px`，4 个 `.reserve-pill` 均 `>= 79×44px` 且无重叠，全部控制按钮（含 `🔊` 与 `音量`）均 `>= 44×44px`（未达标数 `0`），无横向溢出、`0` 控制台报错、`0` 外部请求；验证完成后已关闭本机临时预览服务。

### 遗留问题与透明说明
- **当前环境音视频录制限制**：当前无头云主机环境无法录制带系统音频的 MP4 视频，已提供可直接离线打开的 `tests/vfx-showcase.html` 十二技能逐一演出验收台与 60 项自动化实测报告。
- **`sunquan.png` 配额说明**：见上文透明披露（视觉风格已对齐，待配额恢复后可按需重绘替换）。
- 历史文件 `src/smoke-test.js` 按“删除文件须征求用户同意”红线继续保留未引用。

### 下一步建议
- 提交本次 MVP-1.5 完整提交与变更清单给 Codex（`gpt-6.3-astra`）执行最终只读审核，获正式放行后再推送至 GitHub Pages。

---

## [2026-12-13] MVP-1.4 正式通过放行并发布 GitHub Pages — 审核官：Codex（`gpt-6.3-astra`）｜发布：Antigravity

### 审核裁决与发布
- **裁决结果**：🟢 **【通过并放行 MVP-1.4（准予推送 GitHub Pages）】**（放行基线 `5f01d75`）
- **闭环统计**：3v3 战场与后备按序补位全部落地，MVP-1.4-R1 的 1 项 P1 阻断（后备胶囊 44×44px 独立点击区）与 4 项 P2 优化（空字符串 v2 边界、v1 迁移写失败提示、编队胜负文案、替补专项断言补强）全部关闭；全量自动化测试 **34 / 34** 通过；固定种子 `#20261212` 黄金基准（`enemy / 17 回合 / 519 事件 / 4 次补位 / 10 独立单位`）10 次连跑逐字一致。
- **线上部署**：已完成推送前 `git status` / `git diff --name-status` / `git diff --check` 核对并将 `5f01d75` 推送至 `origin/main`；经 `gh api repos/vbgewetuio875-byte/sanguo-autochess/pages/builds/latest` 核验 `5f01d750ca1290b5f3971e055082ed5b1357a097` 已完成构建（`status: "built"`, `error: null`, `https_enforced: true`）。
- **访问地址**：
  - 游戏主页面：`https://vbgewetuio875-byte.github.io/sanguo-autochess/`
  - 线上自动化测试套件：`https://vbgewetuio875-byte.github.io/sanguo-autochess/tests/test-runner.html`
- **遗留问题与下一步建议**：
  - 历史验证文件 `src/smoke-test.js` 继续保留未被入口引用（待用户同意后统一处理）。
  - `MAX_RESERVES = 2` 与默认 3+2 阵容、12 武将占位数值均保留为可调设定，待用户手机端实测反馈后再由 Codex 规划 MVP-1.5。

---

## [2026-12-12] MVP-1.4-R1 整改闭环（34/34 全通，全量 44×44px 触控达标），送交 Codex 复审放行 — 执行者：Antigravity

### 整改内容（全部关闭 Codex 审核 1×P1 + 4×P2，未改动任何战斗数值/算法/黄金基准）
- **P1-01（阻断：移动端后备胶囊触控区 ≥ 44×44px）**：
  - `src/ui/battlefield.js` 与 `styles/main.css` 将 `.reserve-pill` 升级为语义化 `<button type="button" class="reserve-pill" aria-expanded="false">` 独立点击容器（`min-width: 44px; min-height: 44px`），内嵌 `.reserve-pill-chip` 保持紧凑视觉，同时同步维护 `aria-expanded` 与 `.is-expanded`；横屏页头测试链接与战场卡片同步保证 ≥ `44×44px` 且维持单屏六席可见。
- **P2-01（v2 键缺失与空字符串损坏区分）**：
  - `src/storage/save.js` 改用严格 `rawV2 !== null` / `rawV1 === null` 判断，使 `v2 = ""` 或坏 JSON 直接回退默认而不再回退迁移旧 v1；在 `tests/storage.test.js` 新增 4 种共存/损坏场景断言。
- **P2-02（v1 迁移写失败提示区分）**：
  - `src/main.js` 根据 `loaded.saveStatus === SAVE_STATUS.SAVED` 区分迁移通知，写入失败时显示 `warn` 警告（“旧版编队已载入，但 v2 保存失败，当前编队仅在本次会话生效。”）并同步底部保存详情。
- **P2-03（编队页胜负文案修正）**：
  - `src/ui/formation.js` 修正为“任一方场上武将全部阵亡且己方后备耗尽时，该方战败；同队 12 武将唯一且四类技能互斥。”与核心引擎及文档完全一致。
- **P2-04（替补专项断言补强）**：
  - `tests/battle.test.js` 补强专项 #05（显式断言阵亡者死前持有非零未消费增伤、替补三项状态均为 0、`allFinalUnits` 保留阵亡者独立档案）、#06（断言两条遗计 `status_apply` 均早于 `reserve_enter`）、#07（断言制衡判定失败后重复调用零 RNG 消耗）、#14（锁定每次补位 `defeatedUnitId`、剩余后备 ID 序列、`allFinalUnits` 10 个独立单位且 ID 全部唯一）。

### 验证结果
- **自动化测试（`http://127.0.0.1:8080/tests/test-runner.html`）**：**34 / 34 全部通过（失败 0）**。
- **固定种子 `#20261212` 黄金基准（零漂移，连跑 10 次一致）**：`Winner: enemy | Rounds: 17 | Events: 519 | RemainingReserves: player=无, enemy=无`。
- **双分辨率浏览器复验**：
  - 桌面 `1280×800`：编队胜负文案更新、编队/战场均无横向溢出、`0` 控制台报错、`0` 外部请求。
  - 横屏 `844×390`：
    - 编队页 `54/54` 可见交互元素全部 ≥ `44×44px`（`.slot-remove-btn` 全部 `44×44`、`#start-battle-btn` `151.69×44`、交换后备顺序 `133.42×44`、`.filter-chip` ≥ `50×44`、页头链接 `147×44`）；无横向溢出（`body=829 <= 844`）。
    - 战场页 `18/18` 可见交互元素全部 ≥ `44×44px`（4 个 `.reserve-pill` 分别为 `75×44`、`75×44`、`86×44`、`75×44`，同侧间距 `6px` 零重叠；顶边内侧 `y+2` 点击实测准确切换 `.is-expanded` 与 `aria-expanded`；全部控制按钮 `>= 48×44`；6 张 `.battle-unit` 均为 `361×60`，最底席 `bottom=364 <= 390` 单屏完整可见）；无横向溢出（`body=844`），`0` 控制台报错，`0` 外部请求；验证后已关闭本机临时预览服务。

### 下一步建议
- 提交 `fc06274..HEAD` 整改 diff 给 Codex（`gpt-6.3-astra`）执行只读复审，获准放行后立即 `git push origin main` 发布到 GitHub Pages。

---

## [2026-12-12] MVP-1.4 3v3 战场与后备按序补位落地完成（33/33 全通），送交 Codex 只读审核 — 执行者：Antigravity

### 修改内容（严格按 Codex MVP-1.4 规划与执行指令书实施）
- **3+2 编队模型与 v2 存档升级（`src/core/heroes.js`, `rules.js`, `src/storage/save.js`）**：
  - 统一常量 `MAX_STARTERS = 3`、`MAX_RESERVES = 2`、`MAX_DEPUTIES = 3`，编队数据结构升级为 `{ starters: [3], reserves: [] }`；
  - 录入双方默认合法 3+2 阵容（双方各独立用满 12 武将池、组内技能零冲突）；
  - 规则层实现空首发禁战、超限后备拦截、跨区（首发与后备）唯一查重、空席禁止携带副将、后备顺序配置/交换顺序/移除前移、卸下首发主将同步清空副将；
  - 存档升级至 `version: 2`（键 `sanguo_mvp_formation_save_v2`），v2 缺失时自动读取旧 v1 映射为首发 1/2 席并写回 v2（保留旧键；写入失败仍允许当前会话使用），主动清理同步移除两代键防复活。
- **战斗引擎与替补管线（`src/core/battle.js`, `skills.js`）**：
  - 单位身份与席位彻底分离：`id` 改为 `${side}-${origin}-${originIndex}`（`player-starter-0` / `player-reserve-0` 等），替补创建全新独立单位对象，不覆盖/不复用阵亡对象；
  - 严格执行致死管线：`hp=0/alive=false/清状态 → unit_defeated → 郭嘉遗计阵亡必发（仅护补位前场上最多 2 名存活队友，排除新替补）→ 己方后备 FIFO 满兵补入原 slotIndex → reserve_enter → 孙权制衡入场判定一次（使用实际回合号、幂等）→ 检查胜负（场上 0 且后备 0 才判负）`；
  - 严格守住技能与行动边界：咆哮击杀停段不打新替补、火计施放快照排除新替补、反间击杀降伤不转移且后续普攻重选可命中新替补、替补入场当回合不主动行动下回合参与统率排序、六席同统率按 `我1→敌1→我2→敌2→我3→敌3`。
- **3v3 2D 舞台、编队与移动横屏 UI（`index.html`, `styles/main.css`, `src/main.js`, `src/ui/*`）**：
  - 编队页分区呈现首发 3 席与后备 2 席，提供「交换后备顺序 ⇅」、后备移除前移、全队占位徽章与敌方 3+2 预览；
  - 战场页左上角展示「我方后备」、右上角展示「敌方后备」（空队列显示「无后备」），中部左右各三固定席位（空席占位不重排），支持 `reserve_enter` 队首出队 + `anim-enter` 动效 + 「替补上阵!」飘字 + `【后备补位】` 日志 + 重播恢复初始后备队列；
  - 移动端横屏 `844×390` 默认折叠日志面板（`#btn-toggle-log` 可随时展开/收起）、支持点击武将卡/后备胶囊展开副将详情，垂直紧凑布局使左上/右上后备、左右全部 6 席与操作栏单屏同屏可见（`stageBottom = 384px < 390px`）。
- **自动化测试与文档（`tests/*`, `GAME_DESIGN.md`, `ARCHITECTURE.md`, `TASKS.md`）**：
  - 保留原有 19 项回归测试意图并全量适配 v2，新增覆盖 Codex 14 项全清单的专项断言，共 **33 / 33** 项全部通过。

### 验证结果
- **自动化测试（`http://127.0.0.1:8080/tests/test-runner.html`）**：**33 / 33 全部通过（失败 0）**。
- **固定种子 `#20261212` 默认 3+2 实测基准（连跑 10 次逐字一致）**：
  - `Winner: enemy | Rounds: 17 | Events: 519 | RemainingReserves: player=无, enemy=无`
  - 终局 6 席：关羽(`player-starter-0@席1`) `0/1050`、典韦(`player-reserve-1@席2`) `0/1300`、张飞(`player-reserve-0@席3`) `0/1150`、刘备(`enemy-reserve-1@席1`) `109/1150`、周瑜(`enemy-starter-1@席2`) `0/950`、关羽(`enemy-starter-2@席3`) `44/1050`
  - 替补事件序列（4 次）：
    1. `[R5] enemy 席1: 张飞(enemy-starter-0) -> 诸葛亮(enemy-reserve-0) | 剩余后备=刘备`
    2. `[R7] player 席3: 郭嘉(player-starter-2) -> 张飞(player-reserve-0) | 剩余后备=典韦`
    3. `[R8] player 席2: 诸葛亮(player-starter-1) -> 典韦(player-reserve-1) | 剩余后备=无`
    4. `[R10] enemy 席1: 诸葛亮(enemy-reserve-0) -> 刘备(enemy-reserve-1) | 剩余后备=无`
- **双分辨率浏览器实测**：
  - 桌面 `1280×800`：编队 3+2 展示、后备顺序交换与刷新 v2 持久化、战场左上/右上后备与左三右三席位、暂停/继续/4×完赛/重播恢复后备队列全部通过；无横向溢出（`bodyWidth=1280`），`0` 控制台报错，`0` 外部请求。
  - 横屏 `844×390`：编队与战场均无横向溢出（`bodyWidth=829 <= 844`），全部核心按钮高度 ≥ `44px`，日志默认折叠可切换展开/收起，点击武将卡/后备胶囊可展开副将详情，全部 6 席（`y=179..373`，`stageBottom=384`）单屏同屏可见，`0` 控制台报错，`0` 外部请求；验证完成后已关闭临时本机预览服务。

### 遗留问题
- 历史验证文件 `src/smoke-test.js` 继续保留未被入口引用（遵循“删除文件须先征求用户同意”红线）。
- `MAX_RESERVES = 2` 及默认 3+2 阵容为 MVP-1.4 临时设计，待用户后续试玩确认是否调整。

### 下一步建议
- 提交本次 MVP-1.4 变更给 Codex（`gpt-6.3-astra`）执行只读审核，获得正式放行后再执行 `git push origin main` 更新 GitHub Pages。

---

## [2026-12-12] MVP-1.3 正式通过放行并发布 GitHub Pages — 审核官：Codex（`gpt-6.3-astra`）｜发布：Antigravity

### 审核裁决与发布
- **裁决结果**：🟢 **【通过并放行 MVP-1.3（准予推送 GitHub Pages）】**（放行基线 `e7c4f65`）
- **闭环统计**：12 武将专属技能全部落地、P1-01（精确整数百分比舍入）与 P2-01..03 全部关闭、全量自动化测试 **19 / 19** 通过、固定种子 `#20261212` 回归基准（`player / 7 回合 / 187 事件`）10 次连跑一致。
- **线上部署**：已通过推送前敏感文件核查，推送至 `origin/main` 发布到 GitHub Pages（`https://vbgewetuio875-byte.github.io/sanguo-autochess/`）。

---

## [2026-12-12] MVP-1.3-R2 测试闭环补强（19/19 全通），送交 Codex 最终放行 — 执行者：Antigravity

### 修改内容（关闭 P2-03 剩余两处测试缺口，不改动业务规则与黄金基准）
- 在 `tests/battle.test.js` 新增 `[MVP-1.3-R2 补强] [P2-03 闭环]`：
  1. **受击减免跨回合保留、次回合抵扣与清零**：构造后手龙胆单位在 R1 挂 45 受击减免（断言 R1 未被消耗），R2 先手敌方普攻实际抵扣 45（`100-15-45=40`）并触发 `status_consume` 清零；
  2. **阵亡前明确持有非零待清除状态于阵亡后清零**：高速仁德在 R1 先给目标施加非零增伤 77（显式断言 `status_apply.value === 77` 且阵亡前 `status_consume` 为 0），中速斩杀直接击杀后断言最终 `alive === false` 且三类状态全部清零为 0。

### 验证结果
- **自动化测试（`tests/test-runner.html`）**：**19 / 19 全部通过（失败 0）**。
- **固定种子 `#20261212` 回归基准**：`Winner: player | Rounds: 7 | Events: 187`（与原基准完全一致），0 控制台报错，0 外部网络请求。

---

## [2026-12-12] MVP-1.3-R1 整改与 18/18 回归完成，送交 Codex 复审 — 执行者：Antigravity

### 整改内容（全部关闭 Codex 审核 1×P1 + 3×P2）
- **P1-01（精确整数百分比舍入）**：在 `src/core/rules.js` 新增 `roundScaled(baseValue, ratio)`（`Math.floor((baseValue * Math.round(ratio * 100) + 50) / 100)`）与 `computeCommandDefense(command)`，全面替换伤害、被动、治疗、自损与状态计算中的浮点乘法舍入；实测验证赵云(统90)+孙权制衡=`104`、黄盖(武85)+典韦强袭=`196`。
- **P2-01（封顶真实增量展示）**：`src/ui/battlefield.js` 与 `src/ui/playback.js` 全面改用 `ev.applied` 展示状态实际变化量，并在 `ev.capped === true` 时标注封顶提示。
- **P2-02 & P2-03（测试补齐至 18/18）**：
  - 恢复 MVP-1.2 五项断言（RNG 0%/100%、同统率固定席位、制衡抢先手、非法 `maxRounds` 拒绝、50 回合精确扣 50 兵）；
  - 新增龙胆受击减免消耗清零、反间存活降伤、仁德队友增伤、遗计孤军阵亡（`noValidTarget=true`）与阵亡清零、刚烈反杀中断咆哮/火计、三类状态跨轮保留与封顶 `applied < amount` 断言。

### 验证结果
- **自动化测试（`tests/test-runner.html`）**：**18 / 18 全部通过（失败 0）**。
- **固定种子 `#20261212` 回归基准**：`Winner: player | Rounds: 7 | Events: 187`（关羽 `436/1050`、诸葛亮 `0/850`、张飞 `0/1150`、周瑜 `0/950`）保持一致且 10 次连跑逐字一致。
- **浏览器实测**：战报日志准确输出 `实际 ±X，当前 ±Y`；0 控制台报错、0 外部网络请求。

### 下一步建议
- 提交给 Codex 执行 MVP-1.3-R1 复审，放行后立即 `git push` 更新 GitHub Pages。

---

## [2026-12-12] MVP-1.3 十二武将专属技能重做与 15/15 回归完成，送交 Codex 审核 — 执行者：Antigravity

### 修改内容（严格按 Codex MVP-1.3 规划执行）
- **12 武将专属技能与类型（`src/core/heroes.js`, `skills.js`, `battle.js`）**：
  - 攻击技（4）：关羽·武圣（破武 2.10× / 基准 1.65×，武力）、张飞·咆哮（3 段武力×0.70，目标死即停）、诸葛亮·火计（敌方全体逐目标智力×1.25）、典韦·强袭（自损 4% 保底留 1 兵，单体武力×2.30）。
  - 控场技（4，攻击前）：赵云·龙胆（武力增伤+受击减免）、周瑜·反间（智力直伤+存活目标降伤，击杀后重选攻击目标）、黄盖·苦肉（自损 3% 留 1 兵，武力增伤，35% 续触最多 3 次）、刘备·仁德（统率自回不溢出+随机存活队友增伤，孤军仅回血）。
  - 卖血技（3）：郭嘉·遗计（受伤 35% / 阵亡独立必发含刚烈反死，最多 2 名存活队友智力减免）、夏侯惇·刚烈（统率×1.10 反击，严禁递归）、曹操·奸雄（统率降低来源输出+提升自身输出）。
  - 被动技（1）：孙权·制衡（开战 80% 概率提升基础统率与智力各 15%，先于首轮排序且幂等不叠加）。
- **一次性状态与统一伤害管线（`src/core/rules.js`, `skills.js`, `battle.js`）**：
  - 实现 `nextDealBonus` / `nextDealPenalty` / `nextTakenReduction`（单项上限 300，单次实际伤害事件消耗清零，阵亡清除）；
  - 伤害顺序：`原始伤害 → +增伤 → -降伤 → 非负截断 → 统率减伤一次 → -状态减免 → 保底 1 伤`；严禁 `self_cost` 与 `counter` 触发存活卖血。
- **新合法 2v2 默认/敌方阵容 & 存档兼容**：更新默认双方阵容（无冲突、允许副将留空），存档版本保持 `1`，冲突旧存档自动安全回退。
- **2D UI 与日志**：彻底清理旧眩晕表现，新增实时 `↑增伤` / `↓输出` / `🛡减免` 状态徽章与飘字，日志详尽记录多段、全体、自损、连触、遗计阵亡必发与状态消费。
- **测试补齐**：全部 12 技能独立断言 + 补齐 MVP-1.2 P2-01（死亡转火显式断言）与 P2-02（事件索引 `>=0` 校验）+ 锁定新 `#20261212` 回归基准。

### 验证结果
- **自动化测试（`tests/test-runner.html`）**：**15 / 15 全部通过（失败 0）**。
- **新固定种子 `#20261212` 回归基准**：`Winner: player | Rounds: 7 | Events: 187`（关羽 `436/1050`、诸葛亮 `0/850`、张飞 `0/1150`、周瑜 `0/950`），10 次连跑完全一致。
- **浏览器实测**：桌面（1280×800）与移动横屏（844×390）旧存档自动回退、零“眩晕”/“速度”残留、12 技能与状态徽章渲染、暂停/继续/4×/重播均通过，0 控制台报错，0 外部网络请求。

### 下一步建议
- 提交给 Codex 执行 MVP-1.3 只读审核，放行后立即 `git push` 更新 GitHub Pages。

---

## [2026-12-12] MVP-1.2 四维属性系统审核通过放行 — 审核官：Codex（`gpt-6.3-astra`）｜归档：Antigravity

### 审核裁决
- **裁决结果**：✅ **【通过并放行 MVP-1.2】**（稳定开发基线 `b8a3ff0`）
- **闭环统计**：R01–R10 核心规则 10/10 通过，P1 阻断 0 项，自动化测试 **15 / 15** 通过，固定种子 `#20261212` 新回归基准（`player / 12 回合 / 162 事件`）10 次连跑完全一致。

### P2 非阻断改进（纳入下次测试维护）
1. **P2-01**：在 `tests/battle.test.js` 恢复对位死亡后自动转火与不攻击阵亡目标的显式断言。
2. **P2-02**：在 `tests/battle.test.js` T10 控场顺序断言前先校验相关 `findIndex() >= 0`。

### 下一步
- 保持本地预览就绪供用户试玩四维版本，等待用户进一步反馈与下一阶段需求确认，暂不自行扩展新玩法。

---

## [2026-12-12] MVP-1.2 四维属性系统落地与 15/15 回归完成，送交 Codex 审核 — 执行者：Antigravity

### 修改内容（严格按 Codex MVP-1.2 规划执行）
- **四维核心模型（`src/core/`）**：
  - `heroes.js`：移除旧统一属性，录入 12 名三国武将差异化四维（`might`/`intellect`/`command`/`troops`），重构三项被动（曹操·魏武武智各+15%、刘备·仁德兵力上限+20%、孙权·制衡统率+20%）。
  - `rules.js`：新增 `isValidFourStats`、`getEffectivePowerInfo`（武/智严格只取高、相等标“武/智”仅结算一次）与 `calculateDamage`（`Math.max(1, Math.round(power * mult) - Math.floor(command * 0.3))`）。
  - `skills.js` & `battle.js`：全面移除 `atk`/`speed`，按生效统率降序（同统率按固定席位）行动；普攻/攻击技/反击技统一经一次统率减伤，伤害事件附带 `effectivePower`/`powerType`/`powerLabel`/`rawDamage`/`command`/`reduction`/`amount`。
- **2D 界面升级（`src/ui/`、`styles/main.css`、`index.html`）**：
  - 编队池、席位卡与详情卡展示四维并高亮主输出维（武力结算 / 智力结算）；战场立牌展示被动后实时武/智/统与当前/上限兵力；日志输出原始伤害、统率减伤与实际伤害；全页面清除“速度”展示。
- **存档兼容**：`SAVE_VERSION` 保持 `1`，旧版存档无缝恢复并自动套用新版四维配置。
- **测试更新**：`tests/rules.test.js`、`tests/battle.test.js`、`tests/test-runner.html` 全面覆盖 Codex T01–T11 必测断言，固化新固定种子 `#20261212` 回归基准并连续跑 10 次验证确定性。

### 验证结果
- **自动化测试（`tests/test-runner.html`）**：**15 / 15 全部通过（失败 0）**。
- **新固定种子 `#20261212` 基准**：`Winner: player | Rounds: 12 | Events: 162`（关羽 `108/1050`、赵云 `398/1200`、张飞 `0/1150`、曹操 `0/1000`），10 次连跑完全一致。
- **浏览器实测**：桌面端（1280×800）与移动横屏（844×390）旧存档恢复、关羽武力结算/诸葛亮智力结算高亮、零“速度”残留、暂停/继续/4×/重播、日志减伤明细均通过；0 控制台报错、0 外部网络请求。

### 下一步建议
- 提交本次 MVP-1.2 变更给 Codex（`gpt-6.3-astra`）执行只读复审。

---

## [2026-12-12] MVP 阶段一复审正式通过放行 — 审核官：Codex（`gpt-6.3-astra`）｜归档：Antigravity

### 审核裁决
- **裁决结果**：✅ **【通过并放行阶段一】**（代码基线 `99b75f5`）
- **闭环统计**：P1 3/3 关闭、P2 4/4 关闭、T01–T05 5/5 通过、全量自动化测试 **17 / 17** 通过、放行门槛 **9 / 9** 通过、固定种子 `#20261212` 回归基准完全一致。

### 非阻塞性维护建议（纳入后续迭代）
1. 统一数字字符串在 `sanitizeSeed` 与 `normalizeSeed` 中的处理语义。
2. 异常种子被自动修正且尚未重新写入时，进一步区分“已恢复”与“已自动保存”。
3. T04 后续可固定已验证测试种子，减少动态搜索场景的维护成本。
4. 历史文件 `src/smoke-test.js` 继续保留且不被入口引用，待后续用户确认统一清理。

### 下一步
- 暂停新增玩法编码，待用户确认阶段二核心玩法决策后，由 Codex 下发《MVP 阶段二规划与执行指令书》，再由 Antigravity 执行与测试。

---

## [2026-12-12] MVP-1.1 整改与 17/17 回归测试完成，送交 Codex 复审 — 执行者：Antigravity

### 整改内容（全部关闭 Codex 审核指出的 3 项 P1 + 4 项 P2 + 5 组测试）
- **P1-01（异常存档与原型链防护）**：`HERO_MAP` 改用 `Object.create(null)` 且 `getHeroById` 强制校验自身属性与结构；`validateSquad` 严格校验席位对象、`mainId` 类型与 `deputyIds` 数组；`loadFormation` 校验与克隆全流程加异常捕获与安全回退。
- **P1-02（顺序副将槽位一致）**：`canAssignHeroToSlot` 与 `formation.js` 同步禁用跨空位副将槽并提示“请按顺序配置副将”；`assignHeroToSlot` 返回 `actualSlotIndex` 与提示完全一致；`removeHeroFromSlot` 返回 `shifted` 并在卸下前位副将时明确提示“后续副将已自动前移”。
- **P1-03（独立存档状态）**：`save.js` 定义 `SAVE_STATUS`（`saved` / `unavailable` / `failed` / `unsaved`）；`main.js` 与 `formation.js` 将编队合法性与存档状态彻底解耦，底部独立展示保存状态且绝不误报保存成功；开战前检查保存结果但存储不可用时仍允许开战。
- **P2-01..04**：种子严格校验并规范为 `1–2147483647` 整数；`playback.js` 仅挂载一次控制栏 DOM 不丢焦点；`battlefield.js` 统一管理并清理飘字/动画计时器；`battle.js` 校验 `maxRounds` 参数且平局文案读取 `ev.round`。
- **触控热区补强**：`styles/main.css` 将 `.slot-remove-btn`、`.filter-chip`、`.header-link` 及所有主控按钮统一补强至 ≥ `44px × 44px`。
- **新增 5 组独立回归测试（T01–T05）**：原型链属性 ID 与非数组 `deputyIds` 回退（T01）、副将禁止跨空位与自动前移（T02）、存储不可用/读写抛错（T03）、重复眩晕不叠加与跨回合恢复出手（T04）、固定种子 `#20261212` 黄金基准回归与 `maxRounds` 校验（T05）。

### 验证结果
- **自动化测试（`tests/test-runner.html`）**：**17 / 17 全部通过（失败 0）**。
- **固定种子 `#20261212` 回归基准**：`Winner: player | Rounds: 8 | Events: 111 | 关羽 60/1000, 赵云 372/1200, 张飞 0/1000, 曹操 0/1000`（与基准 100% 一致）。
- **触控热区实测（`getBoundingClientRect`）**：`#start-battle-btn` 146×44px、`.btn-secondary` ≥62×44px、`.filter-chip` ≥50×44px、`.slot-remove-btn` 44×44px、`.btn-speed` 48×44px，全部满足 ≥44px 要求。
- **浏览器实测**：桌面端（1280×800）与移动横屏（844×390）顺序副将、自动前移、保存状态提示、暂停/继续/4×/重播、横屏无横向溢出均通过；0 控制台报错、23/23 全部本地请求、0 外部网络请求。

### 遗留问题
- 原验证文件 `src/smoke-test.js` 按 Codex 批准暂保留（入口未引用）。
- 6 项玩法决策建议待用户确认后再启动阶段二。

### 下一步建议
- 提交给 Codex 执行 MVP-1.1 复审并确认放行阶段一。

---

## [2026-12-12] MVP 阶段一落地开发与全量实测完成，提交 Codex 审核 — 执行者：Antigravity

### 修改内容（严格按 Codex 规划指令书执行）
- **文档更新**：更新 `AGENTS.md`（明确 Codex 规划/指挥/审核、Antigravity 执行/测试/整改）、`GAME_DESIGN.md`（严格分离用户硬规则、MVP 临时占位设定与待确认项）、`ARCHITECTURE.md`、`TASKS.md`。
- **纯逻辑核心层（`src/core/`，零 DOM / 零 `localStorage` / 零真实时间）**：
  - `src/core/rng.js`：确定性 Mulberry32 种子随机数，严格处理 `0%` 与 `100%` 概率边界；
  - `src/core/heroes.js`：12 名 MVP 占位三国武将（攻/控/卖/被各 3 名，基础 1000/100/100）及默认/敌方 2v2 预设阵容；
  - `src/core/rules.js`：2v2 编队校验、1 主将 + 最多 3 副将、副将零属性加成、全队防重复与 4 类技能类型互斥（UI/核心双拦截）；
  - `src/core/skills.js`：被动防重复叠加、前后置控场眩晕不叠加、攻击技替代普攻判定、卖血技仅 `normal` 伤害存活触发且反击不递归/治疗不溢出；
  - `src/core/battle.js`：2v2 回合制自动战斗引擎、50 回合平局上限与确定性事件流输出。
- **本地存档层**：`src/storage/save.js`（版本号 `1`，支持保存、刷新恢复、JSON 损坏/版本异常/非法编队安全回退默认）。
- **2D 界面与播放层**：`index.html`、`styles/main.css`、`src/main.js`、`src/ui/formation.js`、`src/ui/battlefield.js`、`src/ui/playback.js`（三栏编队、互斥高亮/禁用原因、4 技能槽、2D 战阵立牌/血条/状态/攻防位移/飘字、暂停/继续/1×/2×/4×/重播/战斗日志、移动横屏自适应）。
- **零 Node.js 自动化测试套件**：`tests/test-runner.html`、`tests/runner.js`、`tests/rules.test.js`、`tests/battle.test.js`、`tests/storage.test.js`。

### 验证结果
- **自动化测试套件（`http://127.0.0.1:8080/tests/test-runner.html`）**：**12 / 12 全部通过（0 失败）**，覆盖 Codex 指令书全部 11 组必测断言。
- **固定种子战报（`seed = 20261212`，默认 2v2 阵容）**：`Winner: player | Rounds: 8 | Events: 111`（最终存活：我方关羽 60/1000、赵云 372/1200；敌方张飞 0/1000、曹操 0/1000）。
- **浏览器端到端实测**：
  - 桌面端（1280×800）：编队互斥禁用提示（张飞与关羽同为攻击技）、卸下诸葛亮并放入周瑜、刷新自动恢复存档、恢复默认开战、暂停/继续、4× 倍速完赛、重播完全一致均通过；
  - 移动横屏（844×390）：战斗视图与编队视图均无横向溢出与布局遮挡；
  - 安全与网络：0 控制台报错，35/35 请求全部来自 `http://127.0.0.1:8080/`，0 外部网络请求，测试后已停止临时本地服务器。

### 遗留问题
- 原阶段一验证遗留文件 `src/smoke-test.js` 因规则“删除文件须先征求用户同意”暂保留未删除（当前入口未引用）。
- “攻击技替代普攻不触发卖血技”及 12 名武将占位数值仍待用户最终确认。

### 下一步建议（送交 Codex 审核）
- 请 Codex（`gpt-6.3-astra`）以严格只读模式审核本轮 MVP 阶段一提交，给出审核结论（通过 / 需整改项清单）与下一阶段建议。

---

## [2026-12-12] 双 Agent 串行协作验收闭环（修复 Codex 审查意见） — 执行者：Antigravity（承接 Codex 只读审查）

### Codex 只读审查摘要（执行者：Codex CLI `0.177.3`，沙箱：`read-only`）
- **规范读取确认**：Codex 在未由输入附带 `AGENTS.md` 的情况下，自动从项目根目录加载了 `AGENTS.md`，准确复述了双 Agent 串行协作、轻量化 Web 技术栈（禁止提前安装 Android 工具链）以及 `127.0.0.1` 预览与安全红线。
- **审查统计**：高危 0 项、中危 3 项、低危 9 项、建议 5 项，综合结论“有条件通过”，建议优先加固静态服务器资源白名单、重解析点（符号链接/目录联接）越界防护与 `.gitignore` 凭据规则。

### Antigravity 承接修复内容
- **`scripts/serve-local.ps1`**：
  - 仅允许前端静态白名单扩展名（拒绝 `.ps1`、`.md` 及未知文件类型下载），并禁止访问 `scripts/` 与 `.git/`；
  - 新增 `Test-HasReparsePointInSubpath` 逐级检查重解析点，拦截符号链接与 NTFS 目录联接越界读取；
  - 改为流式输出文件内容（`HEAD` 请求仅读取文件长度）、405 响应补充 `Allow: GET, HEAD`、异常记录脱敏警告。
- **`.gitignore`**：补充 `id_rsa*`、`id_ed25519*`、`.npmrc`、`.pypirc`、`*.secret`、`*.secrets`、`credentials.json`，精简宽泛/重复通配规则。
- **`index.html` 与 `src/smoke-test.js`**：移除禁用无障碍缩放限制，补充 `100dvh` 与低高度横屏适配、添加 `aria-live="polite"`；`localStorage` 探测改用随机临时键 + `try/finally` 清理 + 原文一致校验；按钮改用 `click` 兼容触控与键盘激活。
- 更新 `TASKS.md` 完成阶段一全部验收项。

### 验证结果
- PowerShell AST 语法解析校验 `scripts/serve-local.ps1` 通过，零语法错误。
- `git status` 与 `git diff --cached` 核查无任何敏感凭据或无关文件，已提交本次协作修复基线。

### 遗留问题
- `GAME_DESIGN.md` 中的游戏核心玩法尚未由用户确认，继续严格遵守“不得虚构未确认需求”红线。
- 在 Windows Server 2022 上，`codex exec` 非交互模式默认因 `sandbox backend: disabled` 会拒绝子 shell 命令执行；若在交互式 `codex` TUI 中使用，首次进入项目目录按提示信任并确认审批即可，非交互只读审查则可通过标准输入安全传入文件内容或 `git diff`。

### 下一步建议
- 等待用户在 `GAME_DESIGN.md` 中确认三国自走棋的核心玩法、棋盘规格、棋子羁绊与 MVP 范围后，由 Antigravity 开启阶段二最小原型开发，再交由 Codex 进行代码审查与测试。

---

## [2026-12-12] 初始化项目骨架与环境配置 — 执行者：Antigravity

### 修改内容
- 创建项目根目录：`C:\Users\jty123456\.gemini\antigravity\scratch\sanguo-autochess`
- 新增共享上下文与协作文档：`AGENTS.md`、`GAME_DESIGN.md`、`ARCHITECTURE.md`、`TASKS.md`、`HANDOFF.md`、`.gitignore`
- 新增本地测试预览页 `index.html` 与仅绑定 `127.0.0.1` 的零依赖本地静态服务器脚本 `scripts/serve-local.ps1`
- 初始化本地 Git 仓库并建立初始基线提交（待安装与验证步骤结束后更新提交记录）

### 验证结果
- Git for Windows（用户级）安装完成：`git version 2.56.1.windows.2`（`C:\Users\jty123456\AppData\Local\Programs\Git\cmd\git.exe`）
- Codex CLI（官方独立版，未安装 Node.js）安装完成：`codex-cli 0.177.3`（`C:\Users\jty123456\AppData\Local\Programs\OpenAI\Codex\bin\codex.exe`）
- PowerShell 7（`pwsh 7.6.10`）UTF-8（CodePage `65001`）中文输出正常无乱码；`ExecutionPolicy` 保持 `RemoteSigned` 未放宽
- 本地预览验证通过：运行 `scripts/serve-local.ps1 -Port 8080`（仅绑定 `127.0.0.1`），浏览器访问 `http://127.0.0.1:8080/` 确认中文渲染正常、原生 ES Modules 正常加载、`localStorage` 读写正常、按钮 `pointerup` 计数由 0 次更新为 1 次，且测试完成后已关闭临时本地服务进程
- 资源占用：安装后 C 盘剩余 **32.39 GB / 59.89 GB**（本次增量约 0.95 GB），可用内存 **11.46 GB / 16 GB**
- Git 仓库已初始化（`main` 分支）并提交干净基线，敏感文件均已由 `.gitignore` 防护

### 遗留问题
- Codex CLI 尚未完成用户账号登录授权，需等待用户手动执行 `codex` 登录。
- `GAME_DESIGN.md` 中核心玩法设计尚未由用户确认，现阶段严禁虚构业务需求。

### 下一步建议（交接给 Codex CLI 的首个验收任务）
1. 待用户完成 `codex` 登录授权后，请 Codex 在本仓库执行一次**只读代码审查**：
   - 读取 `AGENTS.md`、`ARCHITECTURE.md`、`index.html`、`scripts/serve-local.ps1` 与 `.gitignore`。
   - 检查 `scripts/serve-local.ps1` 是否严格仅绑定 `127.0.0.1`、是否存在路径穿越风险、以及 `index.html` 是否满足轻量无外链依赖和移动端横屏触控基础约束。
   - 确认规范读取无误后，按约定完成一次小范围交接记录测试。

# Web Game Starter Framework V1.2.1

> 面向中大型商业网页游戏的模块化应用框架、公共基础设施及工程规范
>
> 版本：1.2 \| 设计基准：2026-12-08 \|
> 交付性质：完整架构设计与工程实施规格（不是已实现的代码仓库）

## 0. 阅读指南

本文 V1.2.1 是 V1.2 的兼容性修订版（完整保留 V1.0/V1.1/V1.2 基线）：保留
V1.0/V1.1
的全部基线，并进一步补齐模块装配算法、服务契约、调度与事务语义、资源和内容管线、网络恢复、平台服务集成、CLI
生成、质量门禁、性能预算及垂直切片验收。遇到冲突时，以 V1.2 第 40–64
章及其明确的修订决策为准。本文面向希望长期生产网页游戏的开发者。目标是一次建设可复用的游戏工程底座，后续开发新产品时，主要实现独有玩法、内容、素材、平衡与商业策略，而非重复实现生命周期、输入、资源、存档、联网和发布设施。

- 第 1–5 章：目标、参考工程、架构与依赖边界、目录及装配。
- 第 6–12 章：核心运行机制、设计模式、实体系统、场景及领域模块。
- 第 13–20 章：浏览器基础设施、2D/3D、内容管线、多人网络、数据及商业化。
- 第 21–26 章：工程规范、测试、性能、安全、发布及实施验收。
- 附录：ADR、接口、业务示例、项目生成规范、源码参考及核查清单。

### V1.1 基线与 V1.2 深化章节导航

- 第 27 章：V1.1 架构修订原则与核心决策。
- 第 28 章：能力模块系统、Module Manifest、依赖解析和启动回滚。
- 第 29 章：运行模式、模拟权威与 Game Profile 组合规范。
- 第 30 章：命令流水线、领域事件、阶段调度和确定性边界。
- 第 31 章：ECS 深化、System Scheduler、空间索引和 World Chunk。
- 第 32 章：多人网络模型、协议、预测、重连和反作弊边界。
- 第 33 章：资源 Bundle、场景栈、资产管线与内容版本。
- 第 34 章：存档、迁移、云同步、回放与离线结算的一致性设计。
- 第 35 章：平台服务、商业化插件与跨游戏隔离。
- 第 36 章：错误模型、可观测性、调试和测试策略。
- 第 37 章：包边界、公共 API、插件兼容和框架升级治理。
- 第 38 章：实施路线、验收矩阵和双游戏复用验证。
- 第 39 章：源码吸收记录、ADR 决策和风险清单。
- 第 40–41 章：V1.2 设计目标、抽象准入和基础设施边界。
- 第 42–45 章：模块装配、服务契约、命令事件、Runtime Host 与 Worker。
- 第 46–49 章：ECS、World、存档、回放与确定性验证。
- 第 50–54 章：资源、内容、网络、引擎适配和 UI。
- 第 55–61 章：平台服务、CLI、配置、测试、CI、性能与插件治理。
- 第 62–64 章：垂直切片、迁移、实施任务和验收。
- 附录 V1.2-A 至 V1.2-E：核心接口、Manifest、Profile、评审和取舍清单。

**V1.1 基线摘要：**
从“功能模块齐全”进一步升级为“能力可组合、实现可替换、依赖可验证、版本可演进”。新增
13
个深化章节，明确模块清单契约、能力探测、依赖解析、失败回滚、运行模式决策、命令流水线、ECS
采用门槛、地图分区、网络同步、资源所有权、存档兼容、插件安全、版本治理和双游戏验证。

**规范词：** MUST 表示必须；SHOULD 表示推荐默认；MAY 表示可选。P0
是首次可发布底座必须具备的能力；P1 是明确项目需要时建设；P2
是规模增长后才建设。所有性能数字均是建议验收预算，不是已有基准测试结果。所有
TypeScript、SQL、YAML 片段是设计级接口与示例，需要在真实仓库实现和验证。

------------------------------------------------------------------------

# 1. 定位、目标与非目标

## 1.1 产品定位

Web Game Starter 是游戏**应用开发框架**，不是重新发明
Phaser、Three.js、PixiJS、Colyseus 或物理引擎。将引擎、浏览器 API、网络
SDK、平台 SDK 封装在边界处；将能够独立测试的游戏规则保留在领域层。

最终形态：

1.  `framework`：可版本化、可复用的框架包。
2.  `templates`：可执行且具备闭环的游戏模板，按玩法与运行时分类。
3.  `games`：实际商业游戏，每款独立发布、独立配置、独立游戏数据。
4.  `platform`：可选共享账户、排行榜、支付、遥测及运营服务。
5.  `tooling`：工程生成、内容校验、素材构建、调试、测试和发布工具。

## 1.2 支持范围

| 类型                        | 建议实现                          | 复用基础设施                     | 优先级           |
|-----------------------------|-----------------------------------|----------------------------------|------------------|
| Block Puzzle / Merge / 三消 | Phaser + 本地模拟                 | 棋盘、命令、存档、输入、资源、UI | P0               |
| 塔防 / Roguelike / 2D 动作  | Phaser + 固定步长                 | 实体、状态、战斗、地图、对象池   | P1               |
| 放置 / 经营 / 工厂          | Phaser 或 PixiJS + Worker         | 数值、离线结算、地图、存档       | P1               |
| 卡牌 / 战棋                 | 纯规则核心 + Phaser / React       | 回合、命令、技能、回放           | P1               |
| 3D 赛车 / 体育 / 跑酷       | Three.js +（按需）Rapier          | 输入、固定步长、物理、相机、资源 | P1，可选 Profile |
| 多人 IO / 房间制竞技        | Node.js +（可选）Colyseus + 2D/3D | 协议、房间、同步、重连、结算     | P1，可选 Profile |
| 大型 RTS                    | 独立确定性模拟 + Worker / 服务端  | 命令日志、空间索引、状态校验     | P2               |
| 持久化开放世界/MMORPG       | 分区世界、独立服务端              | 账户、地图、协议、数据、观测     | P2，另做专项设计 |

这里的中大型是指玩法、内容和模块规模可持续扩大；不承诺单个框架天然支持万人同屏、跨区
MMO 或 AAA 级开放世界。并发容量要依真实负载测试确定。

## 1.3 非目标

- 不开发自己的 GPU 渲染器、物理求解器、通用可视化编辑器。
- 不要求每款游戏都使用 ECS、Worker、服务器、微服务、依赖注入容器。
- 不做跨游戏共用虚拟货币钱包；共享账号不等于共享经济。
- 不将 React 用作逐帧模拟或对象渲染循环。
- 不让跨游戏共享包包含某款游戏特有角色、关卡或经济平衡规则。
- 不承诺 2D 与 3D 的场景、碰撞与坐标系统能完全互换。
- 不将第三方仓库代码、素材或商标默认视为可闭源商用。

## 1.4 成功指标

| 目标             | 验收方式                                                                   |
|------------------|----------------------------------------------------------------------------|
| 新游戏只新增业务 | 由 CLI 生成模板，完成安装、运行、构建和测试                                |
| 核心规则可测试   | Node 环境无需 DOM/Canvas/GPU 即可运行规则测试                              |
| 可长期演进       | 公共 API 有版本、迁移说明、依赖检查、契约测试                              |
| 复用而非复制     | 第二款游戏直接依赖同一版本的共享包，不修改共享包私有实现                   |
| 可上线           | 至少一个真实模板具备开始、玩法、结束、暂停、设置、存档、错误处理、发布闭环 |
| 可维护           | 资源释放、故障恢复、存档迁移、发布回滚经过测试                             |

# 2. 优秀开源项目的设计吸收

以下为基于公开仓库、README、架构文档及可见文件的设计映射。不是对全部仓库逐行审计，也不是直接复制源码的清单。引用链接为后续工程验证入口；实施前须锁定
commit、复核许可和路径。

| 参考                                                                                                                                                  | 已公开的结构/特征                     | 应沉淀的框架能力                                           | 不直接继承                           |
|-------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------------------------|------------------------------------------------------------|--------------------------------------|
| [OpenFrontIO](https://github.com/openfrontio/OpenFrontIO) · [Architecture](https://github.com/openfrontio/OpenFrontIO/blob/main/docs/Architecture.md) | 模拟引擎、API、共享规则库与 Worker    | simulation、确定性输入、快照、命令批次、状态哈希、架构测试 | 其 RTS 特定规则及整套多人设施        |
| [PokeRogue](https://github.com/pagefaultgames/pokerogue) · [phases](https://github.com/pagefaultgames/pokerogue/tree/beta/src/phases)                 | 大量游戏内容与阶段化战斗              | phase runner、能力配置、内容校验、测试夹具                 | 同人 IP、角色资产及全局场景耦合      |
| [Shapez](https://github.com/tobspr-games/shapez.io) · [社区版](https://github.com/tobspr-games/shapez-community-edition)                              | 自动化工厂、自研核心、规模化游戏对象  | 系统调度、地图网格、分块、对象索引、序列化、性能测试       | 原版老工具链、专属建筑逻辑           |
| [Biomes](https://github.com/ill-inc/biomes-game)                                                                                                      | ECS、TypeScript、WASM、生成式 ECS     | 组件 schema、空间索引、3D 数据分离、性能与资源预算         | 重型构建栈、全部世界服务             |
| [PixiJS Open Games](https://github.com/pixijs/open-games) · [Puzzling Potions](https://github.com/pixijs/open-games/tree/main/puzzling-potions)       | 多个独立游戏，包括三消                | 资源与场景组织、视觉反馈、小游戏模板、运行时适配           | 把多个示例机械拼成大框架             |
| [Suroi](https://github.com/HasangerGames/suroi)                                                                                                       | client/common/server/tests workspaces | 公共协议、权威服务端、多人测试、状态复制                   | 特定武器、地图、网络实现的无条件复用 |
| [Kaetram](https://github.com/Kaetram/Kaetram-Open) · [Wiki](https://github.com/Kaetram/Kaetram-Open/wiki)                                             | 2D MMORPG、区域与分块、任务数据       | 地图区块、角色、NPC、任务定义、网络兴趣管理                | 直接建设一个 MMORPG 后端             |
| [Bitburner](https://github.com/bitburner-official/bitburner-src)                                                                                      | 复杂数值、脚本玩法、测试目录          | 长期成长、配置、经济模拟、离线结算测试                     | 允许未沙箱化用户脚本、特有经济模型   |
| [Ancient Beast](https://github.com/FreezingMoon/AncientBeast)                                                                                         | 回合制战棋、单位与能力                | TurnScheduler、能力效果、格子寻路、战斗日志                | 其战棋规则及素材                     |
| [Lichess](https://github.com/lichess-org/lila)                                                                                                        | 多模块在线对局系统                    | 匹配、排行榜、对局历史、观战、赛事、反作弊接口             | 复制 Scala 技术栈或整个社区平台      |
| [Freeciv-web](https://github.com/freeciv/freeciv-web)                                                                                                 | 回合策略、城市和地图                  | 地图状态、长局保存、回合提交                               | 文明游戏具体规则                     |
| [Sketchbook](https://github.com/swift502/Sketchbook)                                                                                                  | 3D 角色与车辆技术沙盒                 | 相机、控制器、物理与渲染解耦                               | 归档工程直接作为底座                 |
| [HexGL](https://github.com/BKcore/HexGL)                                                                                                              | 3D 赛车                               | 赛道、速度反馈、计时表现                                   | 老版本 WebGL 工具链                  |
| [A Dark Room](https://github.com/doublespeakgames/adarkroom)                                                                                          | 渐进式解锁与资源经营                  | 进度、事件、状态持久化                                     | 专属叙事内容                         |
| [2048](https://github.com/gabrielecirulli/2048)                                                                                                       | 小型纯棋盘玩法                        | 棋盘模型、规则与 UI 分离                                   | 老式 JS 全局结构                     |
| [Defending Todot](https://github.com/crystal-bit/defending-todot)                                                                                     | 塔防原型、Godot 场景                  | 敌人波次、塔和地图的业务边界                               | 将 Godot 与 Phaser 混用              |

前轮提到的 WebGame、Nordschleife Racer、Open Games（非 PixiJS
官方集合）、GH-Arcade
作为补充候选，不作为核心架构决策的依据；需要进一步核查当前仓库、构建及许可证后再纳入。

## 2.1 吸收方法：观察 → ADR → 契约 → 实现 → 验证

``` mermaid
flowchart LR
  A[阅读上游文档和源码] --> B[提炼设计问题]
  B --> C[独立编写ADR与接口]
  C --> D[实现最小可用模块]
  D --> E[规则和契约测试]
  E --> F[两个真实游戏验证]
  F --> G[版本化公共包]
```

每个公共模块需记录原始问题、设计参考、许可证、为何抽象、哪些部分明确不抽象。不要因为上游仓库使用某个目录名称就照搬其结构。

# 3. 架构总览

## 3.1 核心原则

- **模块化单体优先**：代码包边界不等于网络服务边界。先本地函数调用，出现独立伸缩或故障隔离需求再拆服务。

- **Ports &
  Adapters**：领域层定义它真正需要的端口；运行时和基础设施负责适配。

- **数据驱动**：关卡、角色、技能、经济系数放在版本化内容包；执行规则在代码中。

- **Composition over
  inheritance**：游戏系统由组件、策略与模块装配；不构建庞大的 GameObject
  继承树。

- **单一真相源**：模拟状态、平台持久化、UI
  投影、内容定义各有所有者；禁止双向随意修改。

- **逐帧热路径与常规业务分离**：热路径直接访问数据，不为每个位置变化创建领域事件或
  DTO。

- **显式生命周期与资源所有权**：每个监听器、定时器、Worker、音频、纹理都应能找到创建者和释放者。

- **兼容升级而非永久 fork**：共享包以 SemVer
  发布；游戏通过适配器和插件扩展，升级使用迁移工具。

## 3.2 逻辑架构

``` mermaid
flowchart TB
  Game[游戏业务和内容]
  Compose[Composition Root]
  Gameplay[可选玩法领域模块]
  Core[纯游戏核心: 命令 模拟 生命周期]
  Ports[Core/Domain Ports]
  Web[Web适配: 输入 音频 存档]
  Phaser[Phaser适配]
  Pixi[Pixi适配]
  Three[Three/Rapier适配]
  Server[Node/Colyseus适配]
  SDK[平台SDK]
  API[平台API: 账户 支付 排行榜]
  Game --> Gameplay
  Gameplay --> Core
  Core --> Ports
  Compose --> Game
  Compose --> Web
  Compose --> Phaser
  Compose --> Pixi
  Compose --> Three
  Compose --> Server
  Compose --> SDK
  Web --> Ports
  Phaser --> Ports
  Pixi --> Ports
  Three --> Ports
  Server --> Ports
  SDK --> API
```

箭头代表代码依赖或明确外部接口调用，不代表每帧数据流。纯核心不导入
Phaser、React、Node fs、浏览器全局对象或平台 SDK。

## 3.3 运行时配置 Profile

| Profile           | Simulation driver           | Render          | Authority        | Storage            |
|-------------------|-----------------------------|-----------------|------------------|--------------------|
| local-2d          | fixed-step 或 command-step  | Phaser          | 本地             | IndexedDB          |
| local-3d          | fixed-step                  | Three.js        | 本地             | IndexedDB          |
| local-turn        | command-step                | Phaser 或 React | 本地             | IndexedDB          |
| online-turn       | server command-step         | 客户端可选      | 服务端           | PostgreSQL（对局） |
| online-realtime   | server tick                 | 客户端 2D/3D    | 服务端           | 对局快照/结算      |
| offline-idle      | elapsed-time settlement     | 可选            | 本地或服务器时间 | 本地/云存档        |
| deterministic-rts | lockstep 或服务端确定性模拟 | 可选            | 按项目 ADR       | 输入日志和快照     |

Profile 不决定整个游戏类型。例如在线卡牌游戏可使用
online-turn；离线卡牌使用 local-turn，但复用规则。

## 3.4 依赖规则

| 包               | 允许依赖                                    | 禁止依赖                    |
|------------------|---------------------------------------------|-----------------------------|
| kernel           | TypeScript/纯工具                           | 游戏业务、DOM、引擎、数据库 |
| simulation       | kernel                                      | UI、SDK、网络传输           |
| gameplay-\*      | kernel、simulation、其他模块公开契约（DAG） | 游戏应用、客户端适配器      |
| protocol         | schema、纯数据类型                          | 渲染、存储、服务端实现      |
| runtime-\*       | kernel/ports、simulation 公共 API           | 具体游戏内部模块            |
| web-infra        | ports、浏览器能力                           | 游戏业务                    |
| platform-sdk     | 平台 API 契约                               | 游戏模拟内部实现            |
| game-\*          | 选中的模块和适配器                          | 其他游戏内部模块            |
| composition root | 所有当前启用模块                            | 不被任何下层依赖            |

使用 dependency-cruiser
或等效工具检查：无跨层逆向依赖、无循环依赖、无跨包私有路径导入、无
server-only 进入 browser bundle。公开 API 通过 package exports
暴露；禁止依赖 `@wgs/foo/src/internal/...`。

# 4. 工程目录与版本策略

## 4.1 推荐 Monorepo 目录（目标态）

``` text
web-game-starter/
├── apps/
│   ├── playground/                 # 框架诊断、组件演示、样例选择
│   ├── platform-api/               # 可选 FastAPI 平台服务
│   ├── game-server/                # 可选 Node/Colyseus 服务入口
│   └── ops-console/                # 可选运营后台
├── packages/
│   ├── kernel/                     # 基础类型、模块生命周期、结果、资源域
│   ├── simulation/                 # 时钟、固定步长、命令、阶段调度、随机数
│   ├── world/                      # 实体、组件、系统、查询、空间索引
│   ├── protocol/                   # 消息结构、版本、编解码端口
│   ├── content/                    # manifest、schema、内容加载与校验
│   ├── persistence/                # 存档模型、迁移、序列化端口
│   ├── runtime-phaser/             # 默认 2D 运行时（基础模板安装）
│   ├── runtime-pixi/               # 可选包：仅 Pixi Profile 安装
│   ├── runtime-three/              # 可选包：仅 3D Profile 安装
│   ├── physics-rapier/             # 可选包：仅需要 Rapier 物理时安装
│   ├── runtime-node/               # 服务端/无头模拟宿主
│   ├── runtime-worker/             # Worker 模拟适配
│   ├── web-infra/                  # 浏览器资源、输入、音频、存储、生命周期
│   ├── networking/                 # 房间、同步、重连、传输端口
│   ├── adapter-colyseus/            # 可选包：仅多人 Profile 安装
│   ├── game-ui/                    # HUD/菜单、无障碍、React 绑定（按需）
│   ├── platform-sdk/               # 账户、排行、支付、广告接口
│   ├── observability/              # 结构日志、性能、遥测接口
│   └── testkit/                    # fake clock、seed、transport、fixture
├── modules/                         # 可复用玩法模块，不是强制基础设施
│   ├── board/                      # 格子与规则基础
│   ├── combat/                     # 战斗、伤害、效果
│   ├── abilities/                  # 技能、冷却、条件
│   ├── inventory/                  # 背包、装备
│   ├── progression/                # 成长、解锁、成就条件
│   ├── economy/                    # 游戏内资源、交易规则
│   ├── quests/                     # 任务、触发器
│   ├── turns/                      # 回合与阶段
│   ├── grid-map/                   # 网格、寻路
│   ├── waves/                      # 敌人波次、生成器
│   ├── ai/                         # 策略、行为树（按需）
│   └── replay/                     # 记录、检查点、播放
├── templates/
│   ├── puzzle-2d/
│   ├── action-2d/
│   ├── turn-based/
│   ├── idle-simulation/
│   ├── racing-3d/
│   └── multiplayer-room/
├── games/                           # 验证/自有游戏，可迁至独立仓库
│   ├── demo-puzzle/
│   └── demo-arena/
├── tools/
│   ├── create-game/                # 生成 CLI
│   ├── content-cli/                # 内容 schema 和引用校验
│   ├── asset-pipeline/             # 纹理、音频、模型、manifest
│   ├── replay-inspector/           # 离线回放调试
│   └── architecture-check/         # 依赖和包边界规则
├── fixtures/                        # 基准内容、协议和存档兼容夹具
├── tests/
│   ├── architecture/
│   ├── integration/
│   ├── e2e/
│   ├── determinism/
│   ├── load/
│   └── performance/
├── docs/
│   ├── architecture/
│   ├── adr/
│   ├── conventions/
│   ├── api/
│   ├── operations/
│   └── cookbook/
├── deploy/
│   ├── compose/
│   ├── nginx/
│   └── docker/
├── .github/workflows/
├── .changeset/
├── .env.example
├── .editorconfig
├── .dependency-cruiser.cjs
├── eslint.config.mjs
├── tsconfig.base.json
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
├── package.json
├── LICENSE
├── THIRD_PARTY_NOTICES.md
├── AGENTS.md
└── README.md
```

**目标态不等于初始化任务。** P0 只建立
kernel、simulation、content、persistence、runtime-phaser、web-infra、game-ui、testkit、observability
的必要子集，以及 puzzle 模板、demo-puzzle
和工具。其他目录在存在实际消费者时创建，禁止空包和无实现接口泛滥。

## 4.2 单个游戏的目录

``` text
games/sky-defense/
├── src/
│   ├── main.ts                     # 唯一浏览器入口
│   ├── bootstrap/
│   │   ├── compose-game.ts
│   │   ├── game-manifest.ts
│   │   └── register-modules.ts
│   ├── gameplay/
│   │   ├── match/
│   │   │   ├── domain/
│   │   │   ├── application/
│   │   │   ├── public.ts
│   │   │   └── tests/
│   │   ├── towers/
│   │   ├── enemies/
│   │   ├── rounds/
│   │   └── scoring/
│   ├── presentation/
│   │   ├── scenes/
│   │   ├── views/
│   │   ├── hud/
│   │   ├── animation/
│   │   ├── cameras/
│   │   └── audio-cues/
│   ├── adapters/                   # 游戏专有适配器
│   └── config/
├── content/
│   ├── schemas/
│   ├── levels/
│   ├── enemies/
│   ├── towers/
│   ├── localization/
│   └── balance/
├── assets/
│   ├── source/                     # 可编辑源素材，不直接公开
│   └── attribution/
├── public/                         # 运行时构建产物/静态入口
├── tests/
├── game.config.ts
├── vite.config.ts
├── package.json
└── README.md
```

普通玩法模块不必套四层 DDD。简单领域可用
`rules.ts`、`state.ts`、`commands.ts`、`public.ts` 和
`*.test.ts`；只有存在真实编排、存储和外部边界时增加
application/adapters。

## 4.3 包结构与发布

``` text
packages/simulation/
├── src/
│   ├── clock/
│   ├── command/
│   ├── scheduler/
│   ├── random/
│   ├── snapshot/
│   ├── internal/
│   └── index.ts
├── tests/
├── package.json
├── tsconfig.json
├── README.md
└── CHANGELOG.md
```

- `@wgs/*` 为示意 scope；真实发布前选定可用 npm scope 或私有 registry。

- 首期 pnpm workspace + TypeScript project
  references；只有构建耗时实际成为瓶颈时引入任务缓存工具。

- 游戏独立仓库通过固定版本 npm 包依赖核心；框架仓库中的演示游戏可使用
  `workspace:*`。

- 禁止在生成游戏时复制一整份框架源码造成长期分叉。

- API SemVer、内容版本、存档 schema 版本、网络协议版本分别维护。

- 对新版本执行兼容夹具、至少两个样例游戏 smoke test，再发布。

# 5. 模块装配、依赖注入与生命周期

## 5.1 模块职责与接口

``` ts
export interface Disposable { dispose(): void | Promise<void> }
export interface ModuleContext {
  readonly services: ServiceRegistry;
  readonly signal: AbortSignal;
  readonly scope: ResourceScope;
}
export interface GameModule {
  readonly id: string;
  readonly requires: readonly string[];
  install(ctx: ModuleContext): void;
  start?(ctx: ModuleContext): Promise<void> | void;
  stop?(): Promise<void> | void;
}
```

安装阶段仅注册服务、命令处理器和系统；启动阶段才加载资源或开启异步任务。注册后冻结依赖图；模块启动按照拓扑顺序，停止和资源释放逆序。重复
ID、缺失依赖、循环依赖在启动前失败。

## 5.2 Composition Root

``` ts
// 示例：接口和函数名由框架实现提供，不是现有 SDK API。
export async function composeGame(config: GameConfig) {
  const root = createRootScope();
  const services = createServiceRegistry();
  const modules = [
    createKernelModule(),
    createSimulationModule(config.simulation),
    createContentModule(config.content),
    createWebInfraModule(),
    createPhaserModule(config.render),
    createPersistenceModule(),
    createPuzzleGameplayModule(config.rules),
  ];
  const host = new ModuleHost({ root, services, modules });
  await host.start(); // start 失败须内部回滚已启动模块
  return host;
}
```

业务对象应使用显式构造参数，而非到处调用 `getGlobalService()`。Registry
只在组合根、模块装配及宿主边界使用；热路径通过明确引用访问。

``` ts
class DamageResolver {
  constructor(private readonly rng: RandomSource,
              private readonly formulas: DamageFormula) {}
}
```

## 5.3 生命周期状态

``` mermaid
stateDiagram-v2
  [*] --> Created
  Created --> Installing
  Installing --> Starting
  Starting --> Ready
  Ready --> Running
  Running --> Paused
  Paused --> Running
  Running --> Stopping
  Paused --> Stopping
  Ready --> Stopping
  Installing --> Failed
  Starting --> Failed
  Running --> Failed
  Failed --> Stopping
  Stopping --> Disposed
  Disposed --> [*]
```

- `start`/`dispose` 采用状态保护；`dispose`
  可重复调用且只执行一次实际清理。

- 失败时中止未完成
  I/O、关闭已启动模块、释放已创建资源，保留原始错误及清理错误。

- 每个游戏实例独立拥有 scope；不能靠页面刷新解决泄漏。

- 生命周期分层：App、Match/World、Scene、Entity、临时效果。子 scope
  不得比父 scope 活得更久。

- 联机的 UI Pause 不等于服务端模拟暂停；离线暂停由 SimulationDriver
  决定。

## 5.4 资源域

``` ts
interface ResourceScope extends Disposable {
  add(resource: Disposable): void;
  defer(cleanup: () => void | Promise<void>): void;
  child(name: string): ResourceScope;
  readonly signal: AbortSignal;
}
```

事件订阅、DOM 监听、Worker、帧循环、网络连接、纹理引用都登记清理；`add`
在已经 disposed 的 scope
上须立即释放或拒绝并释放新资源。异步加载完成时再检查
signal，防止旧场景资源回写。

## 5.5 插件机制

P0 只支持构建期插件（静态导入、显式白名单）；模块可以通过 manifest
声明能力和依赖。动态加载仅用于分包与受信任模块，不支持任意第三方
JavaScript 执行。真正的 Mod 沙箱和第三方市场属于 P2，需要独立安全设计。

# 6. 设计模式与使用边界

| 模式                    | 使用位置                         | 要解决的问题         | 禁止误用                |
|-------------------------|----------------------------------|----------------------|-------------------------|
| Composition Root / DI   | bootstrap                        | 依赖可替换、测试注入 | 全局 Service Locator    |
| Adapter                 | Phaser、Three、存储、平台 SDK    | 屏蔽外部接口变化     | 抽象完整引擎 API        |
| Strategy                | 伤害、寻路、AI、匹配、计分       | 同类规则多实现       | 为一个固定公式造十个类  |
| State / FSM             | 游戏状态、角色行为、对局         | 显式合法转换         | 一个全局巨大状态机      |
| Command                 | 玩家动作、回合动作、重放         | 可验证、可记录输入   | 每帧渲染也走命令总线    |
| Observer                | 领域事件、UI 订阅                | 解耦非关键副作用     | 事件代替所有函数调用    |
| ECS / Component         | 大量游戏实体                     | 数据与系统分离       | 所有 UI、账户也用 ECS   |
| Factory                 | 实体、技能实例、运行时           | 组装复杂对象         | 每个普通对象都建工厂    |
| Registry                | 内容类型、系统、命令、效果处理器 | 显式扩展点           | 任意全局对象存储        |
| Repository              | 云存档、对局记录、账户数据       | 持久化边界可替换     | ECS 每帧逐实体写库      |
| Memento                 | 存档、回放快照、撤销             | 恢复状态             | 存储 GPU/DOM 对象       |
| Object Pool             | 粒子、投射物、临时缓冲           | 减少 GC 压力         | 未测量就池化所有对象    |
| Flyweight               | 内容定义、共享纹理、配置         | 共享不可变数据       | 共享可变实例状态        |
| Chain of Responsibility | 有序验证、伤害修正               | 可组合规则           | 不明确顺序的事件链      |
| Pipeline                | 资源加载、内容构建、帧阶段       | 清晰阶段与错误定位   | 大型异步网络链塞进 tick |
| Facade                  | 游戏平台 SDK、会话服务           | 简洁公共入口         | 一个万能 GameManager    |
| Specification           | 技能可用、任务完成、解锁条件     | 复用可组合谓词       | 任意动态 eval           |
| CQRS-lite               | UI view model、指令写入          | 读写边界             | 强制采用全量事件溯源    |
| Transactional Outbox    | 平台结算、支付后通知             | DB 与外部消息一致性  | 用于每个位置更新        |

## 6.1 Strategy 示例：计分策略

``` ts
interface ScoreContext { cleared: number; combo: number }
interface ScorePolicy { calculate(ctx: ScoreContext): number }
class ClassicScore implements ScorePolicy {
  calculate(ctx: ScoreContext) { return ctx.cleared * 100 + ctx.combo * 20; }
}
class TimedScore implements ScorePolicy {
  calculate(ctx: ScoreContext) { return ctx.cleared * 80 + ctx.combo * 50; }
}
```

选择策略应由游戏配置与组合根完成，不由代码到处判断游戏类型。分数为业务示例，不是平衡建议。

## 6.2 反模式

- God Object：`GameManager` 同时操作 UI、数据库、战斗、网络、广告。
- Service Locator：模块通过字符串获取任意服务，依赖图无法分析。
- Event Spaghetti：主流程必须等待多个不透明事件订阅者才能正确结束。
- Inheritance Explosion：`FlyingFireEliteEnemyBoss` 等组合靠深层继承。
- Premature Abstraction：只因未来可能做 3D，就先抽象全部 Phaser 方法。
- Shared Mutable State：UI、模拟、服务端各自改同一逻辑对象。
- Framework Fork：每款游戏复制并修改底座，无法获得安全修复。

# 7. 游戏循环、时钟与确定性模拟

## 7.1 三类时间

| 时钟                | 用途                         | 禁止                                     |
|---------------------|------------------------------|------------------------------------------|
| Simulation tick     | 战斗、位移、冷却、回合等规则 | 直接使用 Date.now 或帧间隔决定规则       |
| Monotonic wall time | 帧测量、网络 RTT、UI 动画    | 当作可持久化绝对时间                     |
| UTC server time     | 云存档、活动、订单、离线奖励 | 信任客户端自行修改的系统时间进行经济结算 |

单机离线纯娱乐允许本地时间，但高价值奖励/竞技不能以其为权威。

## 7.2 固定步长设计

``` mermaid
flowchart LR
  A[采集输入] --> B[命令队列]
  B --> C[验证与固定Tick]
  C --> D[规则系统按序运行]
  D --> E[提交状态与领域事件]
  E --> F[渲染快照/插值]
  E --> G[回放记录或网络复制]
```

示例：客户端每帧调用一次 driver；模拟固定 60
Hz，渲染按设备帧率。联机服务器拥有独立时钟，客户端不控制权威 tick。

``` ts
class FixedStepDriver {
  private accumulator = 0;
  private tick = 0;
  constructor(private readonly stepMs: number,
              private readonly maxSteps: number,
              private readonly simulate: (tick: number, dt: number) => void,
              private readonly onOverload: (lostMs: number) => void) {}
  advance(elapsedMs: number): number {
    const accepted = Math.max(0, Math.min(elapsedMs, 250));
    if (elapsedMs > accepted) this.onOverload(elapsedMs - accepted);
    this.accumulator += accepted;
    let count = 0;
    while (this.accumulator >= this.stepMs && count < this.maxSteps) {
      this.simulate(++this.tick, this.stepMs / 1000);
      this.accumulator -= this.stepMs;
      count++;
    }
    if (this.accumulator >= this.stepMs) {
      const lost = this.accumulator - this.accumulator % this.stepMs;
      this.accumulator -= lost;
      this.onOverload(lost);
    }
    return this.accumulator / this.stepMs;
  }
}
```

此 driver 为允许丢弃过量壁钟时间的本地 profile 示例，不用于服务器权威
tick 或 lockstep。服务器应监测 tick
落后，限制负载、降非关键工作、拒绝新房间或结束异常对局；绝不静默跳过规则
tick。前后台切换后的单机逻辑不应一次补跑数十万
tick；放置游戏走专门的离线结算。

## 7.3 系统调度顺序

| 阶段         | 职责                    | 约束                   |
|--------------|-------------------------|------------------------|
| input        | 接收已经排序的动作      | 外部 I/O 只入队        |
| commands     | 校验与执行规则命令      | 不访问网络/数据库      |
| pre-physics  | AI、移动意图、能力前置  | 不直接操作渲染         |
| physics      | 权威位置/碰撞           | 物理世界有唯一所有者   |
| post-physics | 命中、伤害、效果        | 明确同 tick 顺序       |
| lifecycle    | 创建、销毁、死亡        | 结构修改在阶段边界提交 |
| commit       | 推进 tick、保存必要事件 | 快照状态一致           |
| presentation | 插值、动画、音频、UI    | 不回写规则             |

无物理的棋类游戏只启用必要阶段。`before/after`
约束在系统注册阶段拓扑校验；同优先级通过稳定 ID 约定排序。

## 7.4 确定性等级

- D0：本地非确定性；不承诺完全回放，适合某些纯视觉或物理游戏。
- D1：同版本、同运行环境下 seed + 命令可复现；适用于棋盘、规则模拟。
- D2：经跨浏览器/Node 一致性测试的确定性逻辑；适用于 lockstep。

要求 D1/D2 时：注入可序列化 RNG，固定遍历与排序，禁止在规则中
`Math.random()`、`Date.now()`，哈希使用稳定编码，内容版本固定。浮点运算、物理引擎跨平台行为必须实际验证，不承诺任意
WASM 物理天然确定性。必要时用整数/定点数学，并把碰撞权威放在服务器。

# 8. 命令、事件、阶段与状态管理

## 8.1 命令契约

``` ts
interface CommandEnvelope<T extends string, P> {
  type: T;
  commandId: string;
  actorId: string;
  requestedTick?: number;
  sequence: number;
  payload: P;
}
interface RuleCommandContext {
  readonly tick: number;
  readonly actorId: string; // 联机时来自已认证会话
}
type RuleResult<T> = { ok: true; value: T } |
  { ok: false; code: string; retryable: boolean };
```

命令表示意图，例如
`PlaceTower`、`PlayCard`、`MoveInput`，而非客户端声明已经造成多少伤害。服务端重建
actorId、检查命令体、游戏阶段、拥有权、资源、冷却、范围及速率。

规则命令处理器同步执行；先验证再提交可控状态修改。预期业务拒绝使用稳定错误码，不用异常表达常规分支。内部不变量破坏应停止该对局并记录诊断，而不是继续产生未知状态。

## 8.2 领域事件

``` ts
interface DomainEvent<T extends string, P> {
  eventId: string;
  type: T;
  tick: number;
  matchId: string;
  causationId?: string;
  payload: Readonly<P>;
}
```

事件用于“已经发生的事实”，例如
`TowerPlaced`、`WaveCompleted`、`MatchFinished`。提交后发布给
UI、音效、回放、统计；监听器不得改变本次命令的结果。对规则关键行为使用明确函数/系统调度，不靠不确定事件订阅顺序。

不同总线隔离：

| 总线               | 范围        | 语义                                 |
|--------------------|-------------|--------------------------------------|
| Command dispatch   | 单局/单世界 | 有序、明确结果                       |
| Domain events      | 单局        | 提交后的同步批次通知；处理器隔离错误 |
| UI notifications   | 客户端      | 可合并、节流、丢弃旧投影             |
| Integration events | 平台后端    | 至少一次、幂等消费、Outbox           |

事件不要承载引擎对象或可变状态引用。事件 ID 在需要回放确定性时由
match/tick/序号生成；不是随机 UUID 直接加入规则哈希。

## 8.3 阶段队列（参考 PokeRogue）

战斗、关卡结算、回合使用显式阶段：

``` mermaid
stateDiagram-v2
  [*] --> Prepare
  Prepare --> AwaitInput
  AwaitInput --> Validate
  Validate --> AwaitInput: 非法输入
  Validate --> Resolve: 合法输入
  Resolve --> ApplyEffects
  ApplyEffects --> CheckEnd
  CheckEnd --> AwaitInput: 继续
  CheckEnd --> Settlement: 结束
  Settlement --> Finished
```

PhaseRunner 支持 `enter`、`handleCommand`、`update`、`exit`、可序列化
stage data；保存待执行阶段 ID
和参数，不保存闭包、Promise。规则推进和动画播放分离：动画可跳过、减速，不能决定战斗胜负。等待玩家输入是显式阶段，服务端使用独立超时。

## 8.4 状态分区

| 状态                     | 所有者                       | 持久化           |
|--------------------------|------------------------------|------------------|
| MatchState / WorldState  | Simulation                   | 快照/回放        |
| PlayerProfile            | 平台服务                     | PostgreSQL       |
| Inventory / GameProgress | 对应游戏领域（在线由服务端） | 游戏专属状态     |
| UIState                  | React store/视图             | 通常不存         |
| UserSettings             | Web infra                    | 本地，按需云同步 |
| ContentDefinitions       | Content registry             | 不可变版本包     |
| RenderState              | 运行时                       | 不存             |

UI 通过 selector
获取只读投影（血量、得分、列表）；高频位移由渲染器直接读取快照，不把数千个实体每帧推入
React store。网络状态亦不是业务模型的替代品。

# 9. 实体、组件、系统与世界管理

## 9.1 ECS-lite 与普通模型并存

小游戏棋盘、卡牌规则优先普通对象/数组；大量单位、投射物、粒子、地图实体时采用
ECS-lite。账户、订单、任务管理仍是普通领域模型。不要强迫所有对象都是 ECS
Entity。

``` ts
interface EntityRef { id: number; generation: number }
interface Position { x: number; y: number; z?: number }
interface Health { current: number; maximum: number }
interface Velocity { x: number; y: number }
interface Team { teamId: number }
interface Lifetime { remainingTicks: number }
interface System {
  readonly id: string;
  readonly phase: SystemPhase;
  update(world: WorldAccess, ctx: TickContext): void;
}
```

Entity ID 与 generation 组合避免对象销毁后 ID
复用产生悬空引用。组件只存规则所需数据；GPU
对象、DOM、音效实例由渲染/音频绑定表持有。

## 9.2 World 接口

``` ts
interface WorldAccess {
  exists(ref: EntityRef): boolean;
  read<T>(ref: EntityRef, key: ComponentKey<T>): Readonly<T> | undefined;
  write<T>(ref: EntityRef, key: ComponentKey<T>, value: T): void;
  query(...keys: readonly ComponentKey<unknown>[]): Iterable<EntityRef>;
  deferSpawn(spec: SpawnSpec): void;
  deferDestroy(ref: EntityRef): void;
}
```

结构增删在阶段结束提交，避免迭代时破坏集合。是否采用 SoA/TypedArray
由性能基准决定；P1
默认使用易调试的数据存储。需要更高性能时可替换存储实现，公开组件键和序列化协议保持稳定。

## 9.3 对象池与空间索引

- Pool 适用于生命周期短且大量复用的表现对象（粒子、浮字、子弹视图）。

- `acquire` 重设全部状态；`release` 解除事件/纹理引用；双重释放在 debug
  模式报错。

- 逻辑实体池只有在性能分析证明必要时使用。

- Uniform grid：规则网格及大多数 2D 邻域查询。

- Quadtree：分布不均且频繁空间查询，需基准证明收益。

- 3D 空间采用引擎/物理引擎已有 broadphase，避免维护两套权威碰撞。

- 大地图按 chunk 加载，区分逻辑激活范围与渲染可见范围。

## 9.4 实体工厂

内容定义 `enemy.goblin` 只包含稳定
ID、基础属性、资源引用、行为配置；每次生成创建独立组件实例。工厂通过注册的
archetype 建立组件，禁止把引用共享给每个敌人导致血量同步变化。

# 10. 场景、游戏状态机和呈现层

## 10.1 场景责任

| 场景           | 责任                                    |
|----------------|-----------------------------------------|
| Boot           | 检查设备/能力、建立运行时、加载最小配置 |
| Preload        | 加载首屏资源、错误重试、显示进度        |
| Menu           | 选关、模式、设置、继续存档              |
| Gameplay       | 绑定 world、处理输入、呈现 gameplay     |
| HUD            | 读取投影、产生玩家意图                  |
| Result         | 展示可信结算、重玩、返回                |
| Error/Recovery | 可恢复提示、重试、返回、安全清理        |

Phaser Scene 是框架适配层中的具体呈现机制，业务领域不能依赖
`Phaser.Scene`。业务 MatchState 与 Scene lifecycle 分离：同一局可以重建
HUD、切换相机或断线恢复。

## 10.2 SceneTransition

``` ts
interface ScenePort {
  show(sceneId: string, params: Readonly<Record<string, unknown>>, signal: AbortSignal): Promise<void>;
  hide(sceneId: string): Promise<void>;
}
```

切换步骤：获取导航 token → 预载资源 → 创建候选 scene scope → 校验当前
token → 激活候选 → 释放旧
scope。失败时保留旧场景或进入恢复页。新导航取消旧任务；不可让已经失效的
Promise 覆盖当前画面。

## 10.3 ViewBinding

`entityRef -> renderHandle` 映射由运行时维护，读取只读快照生成表现。插值
`previous/current`
只影响视觉；摄像机震动、镜头缓动、击中特效不影响权威命中判定。动画结束回调仅用于表现排队，不作为规则的唯一驱动。

## 10.4 UI 与无障碍

- Canvas/DOM 混合：高频对象用
  Canvas/WebGL，菜单、设置、账户和复杂文字优先 DOM。

- 键盘导航、焦点陷阱、屏幕阅读器标签、减少动画选项。

- 音量分组、静音、字号、颜色与形状双提示，不只靠色相区分。

- 适配桌面鼠标键盘、移动触控、安全区、不同宽高比；3D
  控制器按设备单独设计。

# 11. 可选领域模块设计

## 11.1 模块清单及不变量

| 模块        | 核心数据                | 公开命令/查询             | 事件                        | 不变量                           | 优先级 |
|-------------|-------------------------|---------------------------|-----------------------------|----------------------------------|--------|
| board       | Board、Cell、Tile       | Place/Swap/Move、getBoard | BoardChanged、ComboResolved | 格子占用唯一、边界合法           | P0     |
| turns       | TurnState、ActionQueue  | EndTurn、SubmitAction     | TurnStarted/Ended           | 当前 actor 合法、动作数不为负    | P1     |
| combat      | Health、DamageSpec      | ApplyDamage、Heal         | DamageApplied、EntityDied   | HP 范围、死亡一次                | P1     |
| abilities   | AbilityDef、Cooldown    | Cast、Cancel              | AbilityResolved             | 资源、目标、冷却有效             | P1     |
| inventory   | ItemStack、Slot         | Add/Remove/Equip          | InventoryChanged            | 数量非负、容量、唯一装备         | P1     |
| progression | XP、Unlocks             | GrantXP、Unlock           | LevelUp、Unlocked           | 解锁条件可验证                   | P1     |
| economy     | CurrencyBalance、Ledger | Spend、Grant              | BalanceChanged              | 金额非负、精度固定、重复请求幂等 | P1     |
| quests      | QuestDef、Progress      | Accept、Claim             | QuestCompleted              | 奖励只能领取一次                 | P1     |
| grid-map    | Grid、NavGraph          | FindPath、PlaceObstacle   | MapChanged                  | 坐标合法、占用一致               | P1     |
| waves       | WaveDef、SpawnSchedule  | StartWave                 | WaveCompleted               | 数量和生成时间一致               | P1     |
| ai          | AgentState、Intent      | ComputeIntent             | 调试事件                    | 不绕过命令验证                   | P1     |
| replay      | CommandLog、Checkpoint  | Seek、Play                | ReplayFinished              | 版本匹配、状态哈希一致           | P1     |

模块之间只通过公开服务和事件协作，例如 Combat 依赖 ability 提供的
`DamageSpec` 契约，但不反向导入技能模块。循环依赖由游戏编排层解决。

## 11.2 Combat：战斗管线

步骤：检查来源/目标 → 基础伤害 → 有序伤害修正 → 防御/护盾 → 舍入与上下限
→ 更新 HP → 死亡判定 → 提交事件。具体公式由游戏策略注入。

``` ts
interface DamageSpec {
  source: EntityRef;
  target: EntityRef;
  baseAmount: number;
  kind: 'physical' | 'magic' | 'true';
  tags: readonly string[];
}
interface DamageModifier {
  readonly id: string;
  readonly order: number;
  apply(amount: number, context: DamageContext): number;
}
```

修正器稳定排序，同序按 ID；禁止 NaN/Infinity；命中和暴击随机使用注入
RNG。测试护盾、免疫、溢出、死亡、同 tick 多次伤害、负伤害拒绝。

## 11.3 Abilities：技能与效果

技能定义示意：

``` json
{
  "id": "ability.fireball",
  "version": 1,
  "cooldownTicks": 120,
  "cost": { "mana": 20 },
  "targeting": { "kind": "enemy", "range": 8 },
  "effects": [
    { "type": "damage", "amount": 30, "kind": "magic" },
    { "type": "status", "statusId": "burn", "durationTicks": 180 }
  ]
}
```

EffectRegistry 将受信任的 `type` 映射为处理器。未知
effect、负消耗、无效引用、循环组合须构建失败。冷却与持续时间存
tick，不存浏览器定时器。堆叠策略、刷新策略、互斥规则明确配置。禁止任意字符串
eval。

## 11.4 Economy：经济与成长

单机资源可用整数计数；真实支付和高价值在线资源由平台账本记录。一个游戏中的金币绝不自动跨游戏通用。若余额涉及服务端持久化，扣减和发放同事务；以
`(gameId, userId, reason, idempotencyKey)`
去重。离线进度计算限制最大时间窗口并记录结算游标，避免重复发奖。

## 11.5 AI：游戏 NPC 与敌人

优先有限状态机、Utility AI、简单行为树；AI
输出移动、攻击、使用技能等意图，通过同一规则校验。寻路分帧执行，远距离或不可见
NPC 降频。大规模服务端 NPC 使用预算调度。LLM NPC
只作为可选对话层，其返回内容不直接改经济、胜负、掉落。

# 12. 完整业务示例：塔防垂直切片

该示例展示新业务如何依赖基础设施，而不向框架写入专有玩法。

## 12.1 用户闭环

菜单 → 选关 → 加载地图 → 放置塔 → 开始波次 → 战斗 → 胜负结算 → 保存进度
→
重玩或返回。暂停、设置、音频、资源、日志、存档使用公共能力。塔的伤害系数、地图、波次、通关条件属于该游戏。

## 12.2 PlaceTower 命令示例

``` ts
interface PlaceTowerPayload { towerType: string; cell: { x: number; y: number } }
class PlaceTowerHandler {
  constructor(private readonly match: TowerDefenseMatch,
              private readonly catalog: TowerCatalog) {}
  execute(cmd: CommandEnvelope<'tower.place', PlaceTowerPayload>, ctx: RuleCommandContext) {
    const def = this.catalog.get(cmd.payload.towerType);
    if (!def) return { ok: false, code: 'UNKNOWN_TOWER', retryable: false } as const;
    // tryPlace 内部完成全部校验后提交：阶段、格子、余额、路线和塔创建。
    return this.match.tryPlace({ actorId: ctx.actorId, def, cell: cmd.payload.cell });
  }
}
```

`tryPlace`
不得先扣资源再发现格子非法。应生成候选放置计划，检查路径可达与余额，验证通过后在同一规则操作内更新地图、资源和实体；提交
`TowerPlaced`
事件。对于阻断路径的塔，寻路策略由游戏实现。失败不产生资源扣减。

``` mermaid
sequenceDiagram
  participant U as HUD/玩家
  participant Q as Command Dispatcher
  participant G as 塔防领域
  participant W as World/Economy
  participant E as Domain Events
  participant V as Render/Audio
  U->>Q: PlaceTower intent
  Q->>G: 执行已验证命令
  G->>G: 校验配置/权限/路径/余额
  alt 合法
    G->>W: 提交放置和扣费
    W-->>G: committed
    G->>E: TowerPlaced
    E-->>V: 更新表现和HUD投影
    G-->>U: accepted
  else 非法
    G-->>U: stable error code
  end
```

## 12.3 测试清单

- 相同种子和命令序列产生相同胜负与状态哈希（D1）。
- 同格重复放置被拒绝；余额不足不创建塔；阻断路径不扣资源。
- 游戏结束不能继续放塔；波次开始两次不重复刷怪。
- 退出关卡后无存活 scene listener、定时器、网络连接或悬空纹理引用。
- 存档加载后从对应波次与 tick 恢复，不重复发奖励。

# 13. 浏览器公共基础设施

## 13.1 服务清单与所有权

| 服务              | 主要职责                       | 生命周期      | P0 默认         |
|-------------------|--------------------------------|---------------|-----------------|
| AssetManager      | manifest、加载、引用计数、释放 | App / Scene   | 是              |
| InputManager      | 设备输入 → Action              | App / Context | 是              |
| AudioManager      | 音效、音乐、混音、解锁         | App / Scene   | 是              |
| ViewportManager   | DPI、分辨率、窗口、自适应      | App           | 是              |
| StorageAdapter    | IndexedDB、设置、事务          | App           | 是              |
| SaveService       | schema、校验、迁移、恢复       | App / Game    | 是              |
| SettingsService   | 音量、键位、画质、语言         | App           | 是              |
| Localization      | 语言包、插值、复数、回退       | App           | 是              |
| VisibilityService | 前后台、焦点、网络变更         | App           | 是              |
| ErrorBoundary     | 故障分类、恢复、报告           | App / Scene   | 是              |
| Telemetry         | 日志、帧指标、事件批次         | App           | 最小实现        |
| PlatformBridge    | 商业平台 SDK 适配              | App           | 本地 no-op 版本 |
| NetworkSession    | 连接、重连、同步               | Match         | P1              |
| WorkerHost        | 后台模拟/重计算                | World         | P1              |
| CachePolicy       | CDN、内容缓存和版本切换        | App           | P1              |

## 13.2 AssetManager

``` ts
interface AssetDescriptor {
  id: string;
  type: 'texture' | 'atlas' | 'audio' | 'font' | 'model' | 'json' | 'shader';
  url: string;
  hash: string;
  bytes?: number;
  dependencies?: readonly string[];
}
interface AssetLease<T> extends Disposable {
  readonly value: T;
}
interface AssetPort {
  acquire<T>(id: string, scope: ResourceScope): Promise<AssetLease<T>>;
  preload(group: string, signal: AbortSignal): Promise<void>;
}
```

- 业务通过 asset ID 引用，不直接写 CDN 文件名。

- 同一资源进行中的加载请求合并；调用者取消只取消自己的等待，只有无其他消费者时中止底层请求。

- 每次 acquire 产生一次 lease，release 只减一次引用；父 scope 自动释放。

- URL 内容寻址/版本化，禁止同 URL 直接覆盖已发布资源。

- 加载失败区分
  404、损坏、超时、离线、格式不支持；重试有上限与退避；关键资源失败进入恢复界面，非关键资源使用占位。

- 资源分组：boot、menu、level-pack、shared、optional；不在首屏加载整款大游戏。

- GPU 资源释放不只删除 JS 引用；Three geometry/material/texture、Phaser
  texture cache 等由适配器处理。共享纹理不得被一个场景擅自销毁。

## 13.3 InputManager

``` ts
interface InputAction {
  action: string;
  phase: 'pressed' | 'held' | 'released';
  value: number | { x: number; y: number };
}
interface InputContext {
  id: string;
  bindings: Readonly<Record<string, readonly string[]>>;
  priority: number;
}
```

物理按键、触摸、Gamepad → 输入动作（move、confirm、pause、fire）→
游戏专有命令。支持重绑、死区、触摸虚拟摇杆、长按和组合动作。UI
弹窗获取更高输入优先级，不向战斗穿透；失焦清空
held，防止按键卡住。在线客户端采集输入后按协议节流发送，不能每个 DOM
事件都发一包。

## 13.4 AudioManager

- Web Audio / 引擎音频后端按适配器选择，用户手势后解锁音频。

- master/music/sfx/voice 分组；用户设置保存，暂停或隐藏时按 profile
  处理。

- BGM crossfade、同类音效最大并发、同 tick 重复音效去重、空间音频可选。

- 表现订阅事件时使用 eventId 去重，避免预测回滚反复播放音效。

- 音频不能决定规则计时；音频失败仍可游戏。

## 13.5 Viewport、设备与环境

提供逻辑分辨率、实际像素、DPR 上限、letterbox/fit/expand
模式；把屏幕坐标转换为世界/棋盘坐标。Canvas resize 防抖，避免不断重建
GPU 资源。运行时探测能力而非通过 UA
推断；移动端启用安全区、触摸手势、降低画质的选项。

## 13.6 浏览器生命周期

| 事件               | 离线游戏             | 联机游戏                                 |
|--------------------|----------------------|------------------------------------------|
| hidden             | 暂停或按玩法保存     | 停止不必要渲染，连接策略不改变服务器规则 |
| visible            | 恢复并重设帧计时     | 校验序号、必要时重同步                   |
| offline            | 本地继续、标记未同步 | 进入断线状态                             |
| pagehide           | 尽力提交轻量保存     | 不依赖离开页面才结算                     |
| WebGL context lost | 暂停呈现、提示恢复   | 保持会话/尝试重建资源                    |

不能依赖 `beforeunload`
完成关键异步存档。关键进度在有效业务操作后、周期检查点及安全场景退出时保存。

# 14. 2D / 3D / Worker 运行时

## 14.1 技术栈决策

本节的“基础默认”指新建普通 2D 游戏时的默认依赖；“可选 Adapter”指通过
CLI/Profile 显式启用后才安装和构建的扩展。P1/P2
表示支持优先级，不表示默认安装。

| 层           | 基础默认                   | 可选 Adapter / 扩展                                       |
|--------------|----------------------------|-----------------------------------------------------------|
| Language     | TypeScript strict          | Rust/WASM 仅性能实证后                                    |
| Build        | Vite、pnpm workspace       | 任务缓存工具按需                                          |
| 2D           | Phaser                     | PixiJS（替代性 2D Renderer，不与 Phaser 默认并装）        |
| 3D           | 不启用 3D Runtime          | Three.js（选择 3D Profile 后安装/加载）                   |
| Physics      | 不强制物理引擎             | Rapier（选择物理能力后安装/加载）；2D 可选 Phaser Physics |
| UI           | DOM/CSS，复杂外围 React    | 引擎内 HUD                                                |
| Realtime     | 单机默认不启用网络房间 SDK | Colyseus（多人 Profile 的可选 Room/Transport Adapter）    |
| Platform API | 无平台服务依赖             | FastAPI + PostgreSQL、Redis、对象存储按项目启用           |
| Test         | Vitest、Playwright         | fast-check、负载工具                                      |
| Quality      | ESLint、Prettier、依赖检查 | Biome 可替换部分工具                                      |

固定稳定版本与 lockfile，而非本文随意指定具体版本号。每次选择 SDK
版本应复核官方兼容性、浏览器范围及许可证，建立 ADR。

## 14.2 运行时最小契约

``` ts
interface PresentationRuntime<TSnapshot> extends Disposable {
  mount(target: unknown, scope: ResourceScope): Promise<void>;
  render(previous: TSnapshot, current: TSnapshot, alpha: number): void;
  resize(viewport: Viewport): void;
}
```

这里仅抽象生命周期和状态投影，不抽象所有引擎绘制、材质、碰撞、相机
API。游戏表现层可使用具体引擎功能；但纯规则层不依赖它。

## 14.3 Phaser 适配（默认）

- 由 Phaser 自身驱动客户端渲染帧；不能再启一个重复 requestAnimationFrame
  循环。

- 适配 Boot/Preload/Menu/Gameplay/HUD 等 Scene，统一 scope 清理。

- 用 Phaser loader、texture、input、audio
  能力；包装必要的所有权和契约，不重复造加载器。

- 规则核心独立运行时，Phaser physics 可用于特定
  profile；若逻辑模型是权威，不得同时让
  Arcade/其他物理自动更新同一坐标。

- Phaser Scene 官方资料：https://docs.phaser.io/phaser/concepts/scenes

## 14.4 Pixi 适配（可选，不默认安装）

适合强调自定义 2D 渲染、特效和画面管线的产品。PixiJS
是渲染器，不意味着自动具备碰撞、关卡和规则；使用相同核心规则，替换
presentation adapter。它是 Phaser 的替代性 2D
Runtime/Renderer，不是默认与 Phaser 并装的第二套渲染器。只有项目明确选择
`2d-pixi` Profile 时，CLI 才添加 `runtime-pixi` 包及 PixiJS
依赖；未选择时基础模板、lockfile 和生产 Bundle 均不包含 PixiJS。

## 14.5 Three.js + Rapier 适配（两个独立可选能力）

Three.js 只在选择 3D Runtime Profile 时安装；Rapier
只在游戏确实需要其物理能力时安装。 两者不是强制绑定：纯展示型 3D
可以只使用 Three.js；需要物理时才额外启用 Rapier。 未选择 3D/物理
Profile 的 2D 游戏不安装这两个包，也不将其打入 Bundle。

``` text
runtime-three/src/
├── renderer/
├── scene/
├── camera/
├── lighting/
├── assets/
├── bindings/
├── postprocessing/
├── quality/
└── index.ts
physics-rapier/src/
├── world.ts
├── bodies.ts
├── colliders.ts
├── contacts.ts
└── index.ts
```

- 统一坐标约定：Three.js profile
  使用右手坐标、Y-up；世界单位及物理尺度明确写入配置。

- 相机策略：Orbit、Follow、TopDown、Chase；具体手感由游戏实现。

- 物理与渲染分离：规则/物理世界位置为权威，mesh 只读位置并插值。

- Physics step 仅一次；刚体、碰撞体、joint 所有权随 world scope 释放。

- 模型资产默认 glTF/GLB；纹理压缩、LOD、实例化与阴影质量按预算启用。

- WebGL context loss 恢复必须测试；高端 WebGPU
  功能采用独立能力探测和降级策略。

- 3D
  赛车模板必须实现操控、赛道检查点、计时、圈数、碰撞、暂停和结果，而不是只有汽车模型能移动。

## 14.6 Worker 运行时

P1/P2
当主线程模拟成为瓶颈时启用。消息结构：`Init(contentVersion, seed, state)`、`CommandBatch`、`TickCommitted`、`Snapshot`、`Dispose`、`Error`。Worker
拥有可变模拟状态，主线程读取投影。

Transferable ArrayBuffer 可降低拷贝；转移后原 buffer
失效，不可继续访问。SharedArrayBuffer
必须具备所需跨源隔离条件并经性能验证；默认不用，避免影响嵌入式游戏平台兼容性。消息携带
worldGeneration，忽略旧 world 回复。

# 15. 内容、配置与资产生产管线

## 15.1 Content Pack

``` json
{
  "gameId": "sky-defense",
  "contentVersion": "1.0.0",
  "schemaVersion": 1,
  "minFrameworkVersion": "1.0.0",
  "bundles": ["boot", "menu", "level-01"],
  "definitions": {
    "levels": "levels.json",
    "towers": "towers.json",
    "enemies": "enemies.json"
  }
}
```

内容加载后先 schema
校验，再跨引用、数值、不变量和关卡可解性检查（按玩法）。生产构建生成内容哈希；运行中的
match 固定内容版本，不能被运营热更新中途改变。游戏重开新局才选择新版本。

## 15.2 配置分层

| 配置           | 示例                          | 生效方式     |
|----------------|-------------------------------|--------------|
| Build config   | 平台、启用 adapter            | 编译时       |
| Game config    | gameId、profile、坐标系、tick | 启动时       |
| Content pack   | 道具、关卡、技能、平衡        | 每局固定版本 |
| Remote config  | 活动展示、实验、功能开关      | 安全边界刷新 |
| User settings  | 音量、键位、画质              | 实时         |
| Server secrets | 支付密钥、数据库              | 仅服务器     |

Remote config
不得替代服务器权限或购买验证；规则相关参数必须纳入内容版本。禁止在客户端环境变量中放密钥；`VITE_*`
视为公开。

## 15.3 资产构建

``` mermaid
flowchart LR
  A[源素材与授权元数据] --> B[转换/压缩/图集]
  B --> C[生成尺寸/哈希/manifest]
  C --> D[检查引用与大小预算]
  D --> E[构建版本化内容包]
  E --> F[CDN/游戏平台发布]
```

- 2D：PNG/WebP、atlas、sprite sheet、骨骼动画按授权和运行时选择。

- 3D：GLB、纹理压缩（支持时）、LOD、碰撞简化模型分离。

- 音频：根据浏览器兼容性输出至少一种可播放格式，测试循环点和大小。

- 所有素材记录 author/source/license/usage/修改说明；禁止只记录 GitHub
  仓库许可证就推断素材授权。

- 内容 ID 持久稳定；改名需 alias/migration，不能让旧存档失效。

## 15.4 Content CLI

``` bash
pnpm content:validate --game sky-defense
pnpm assets:build --game sky-defense
pnpm content:pack --game sky-defense --version 1.0.0
pnpm content:diff --from 1.0.0 --to 1.1.0
```

这些命令是待实现契约，不是目前可直接运行的工具。错误输出包含文件、JSON
path、错误码及修复提示；失败退出码非零，CI 阻止发布。

# 16. 存档、回放、离线与云同步

## 16.1 存档结构

``` ts
interface SaveEnvelope<T> {
  gameId: string;
  slotId: string;
  schemaVersion: number;
  contentVersion: string;
  frameworkVersion: string;
  revision: number;
  savedAt: string;
  checksum: string;
  payload: T;
}
```

payload 是业务领域导出的持久状态，不是把整个游戏对象
`JSON.stringify`。checksum 对明确规范编码的 header（不含 checksum）和
payload 计算，检测损坏；它不是防篡改机制。高价值线上状态由服务器维护。

## 16.2 存储策略

| 数据       | 默认实现                         | 限制                     |
|------------|----------------------------------|--------------------------|
| 用户设置   | localStorage 或 IndexedDB        | 小数据，异常处理         |
| 存档、快照 | IndexedDB                        | 事务、配额错误、用户清理 |
| 大回放     | IndexedDB / 对象存储             | 配额与保留策略           |
| 云存档     | 平台 API + PostgreSQL / 对象存储 | revision CAS、认证       |
| 权威经济   | PostgreSQL 事务                  | 不接受本地存档覆盖       |

本地保存：生成 DTO → schema 校验 → 计算 checksum → IndexedDB 事务写入新
revision 与 previous 备份 →
事务提交成功才提示已保存。设置保存失败要提示，不把 quota exceeded
当成功。

## 16.3 迁移链

``` ts
type Migration = (oldPayload: unknown) => unknown;
class SaveMigrator {
  constructor(private readonly steps: ReadonlyMap<number, Migration>) {}
  migrate(payload: unknown, from: number, target: number): unknown {
    if (from > target) throw new Error('SAVE_FROM_NEWER_VERSION');
    let value = payload;
    for (let v = from; v < target; v++) {
      const migrate = this.steps.get(v);
      if (!migrate) throw new Error(`MISSING_MIGRATION_${v}`);
      value = migrate(value);
      // 实现中每一步必须使用对应版本 schema 校验。
    }
    return value;
  }
}
```

先校验旧存档，迁移到内存副本，再验证目标
schema；原始存档保留备份。未知内容版本应加载兼容包或明确提示不可恢复，不静默丢道具。新版本存档不得被旧版本自动覆盖。

## 16.4 云同步冲突

本地带 `baseRevision` 上传；服务器仅在 revision 匹配时提交。冲突返回 409
和服务器
revision，展示两份存档的进度、时间、设备；玩家选择或进行游戏特定合并。不能对余额、道具、付费内容做通用
last-write-wins。云保存失败可继续本地游玩，但明确未同步。

``` mermaid
sequenceDiagram
  participant C as Client
  participant S as Save API
  participant D as DB
  C->>S: PUT slot (baseRevision=7)
  S->>D: CAS revision 7 -> 8
  alt 成功
    D-->>S: updated
    S-->>C: revision=8
  else 冲突
    D-->>S: current=9
    S-->>C: 409, revision=9
  end
```

## 16.5 回放

回放头包括
gameId、规则版本、内容哈希、seed、tickRate、初始状态；记录已接受的命令及实际
appliedTick，每隔 N tick 保存 checkpoint 和 hash。回放播放器在隔离的
world 中运行，支持
pause、seek、speed。不可确定性游戏记录权威快照和必要事件，不宣称输入日志能完全还原。

- 对战回放只保存需要的数据；隐私信息和访问 token 不进入日志。
- 版本不匹配时拒绝或加载已归档兼容运行时。
- 竞技回放不自动证明无作弊，仍需服务端校验与分析。

## 16.6 放置游戏离线结算

定义
`lastSettledAt`、最大离线时长、收益曲线、资源容量与随机事件策略。计算
`elapsed = clamp(now - lastSettledAt, 0, maxOffline)`，使用积分或分段计算，不逐帧补跑。在线资源由服务器时间和事务游标结算；纯本地游戏明确本地时钟非可信。

# 17. 多人联机架构

## 17.1 网络模式选择

| 模式                      | 适合                     | 主要设计                            |
|---------------------------|--------------------------|-------------------------------------|
| Command/response          | 棋类、卡牌、回合         | 权威命令、版本、超时                |
| Snapshot + interpolation  | IO、动作、赛车           | 服务器固定 tick、状态复制、缓冲插值 |
| Prediction/reconciliation | 对延迟敏感的角色控制     | 输入序号、ack、重放未确认输入       |
| Deterministic lockstep    | 大量单位的 RTS           | 确定性、命令批次、hash、重同步      |
| Rollback                  | 对延迟敏感的部分竞技游戏 | 有界历史与重模拟，需专项评估        |

P1 默认 Colyseus 房间 +
权威状态同步，先实现快照与重连，预测仅对确实需要的移动使用。不同时建设五套网络模式。

## 17.2 进程职责

``` mermaid
flowchart TB
  C[Web Client] -->|HTTPS| P[Platform API / FastAPI]
  C -->|WSS| R[Game Server / Node + Colyseus]
  P --> DB[(PostgreSQL)]
  P --> Cache[(Redis 可选)]
  R --> W[Match Room / Simulation]
  R -->|签名内部结算| P
  R -.->|快照/回放| O[(Object Storage 可选)]
  C --> CDN[CDN 静态资源]
```

FastAPI：身份、账户、进度、支付、排行榜、活动、签发 room ticket。Node
实时服务器：房间、规则
tick、输入校验、权威对局。不要让实时服务器每帧访问 FastAPI/DB，不要通过
HTTP 每帧发送移动指令。

## 17.3 房间生命周期

``` mermaid
stateDiagram-v2
  [*] --> Created
  Created --> Waiting
  Waiting --> Loading
  Loading --> Playing
  Playing --> Finishing
  Finishing --> Settled
  Settled --> Closed
  Waiting --> Closed: timeout
  Loading --> Aborted: load failure
  Playing --> Aborted: unrecoverable crash
  Aborted --> Closed
```

Room 只负责连接、消息路由、tick 调度与状态投影；GameMatch
承载规则。Colyseus schema
是同步投影，不当成领域模型的唯一存储。用同步框架时不要重复维护另一套无用传输协议；自定义消息只用于输入、ack
和需要的控制消息。

参考：https://docs.colyseus.io/ 、https://docs.colyseus.io/state
、https://0-17.docs.colyseus.io/best-practices （实施时匹配锁定版本）。

## 17.4 协议设计

``` ts
interface ClientCommandMessage {
  protocolVersion: number;
  matchId: string;
  sessionEpoch: number;
  inputSeq: number;
  clientTick: number;
  commandType: string;
  payload: unknown;
}
interface ServerAck {
  inputSeq: number;
  appliedTick?: number;
  status: 'accepted' | 'rejected';
  code?: string;
}
interface SnapshotHeader {
  matchId: string;
  serverTick: number;
  snapshotSeq: number;
  baseSeq?: number;
  acknowledgedInputSeq: number;
  contentHash: string;
}
```

消息需 runtime schema
校验、最大长度、字段取值与速率限制。服务器从会话取得身份，不信任 payload
中的 userId、分数、伤害、价格、奖励、时间。sessionEpoch
防止旧连接消息进入新会话。快照有序，增量依赖 baseSeq；缺失 base
则请求全量。具体 Colyseus patch 管理可由 SDK 承担，不需要手写重复机制。

## 17.5 连接和重连

``` mermaid
sequenceDiagram
  participant C as Client
  participant P as Platform API
  participant R as Match Server
  C->>P: 请求加入游戏
  P-->>C: 短时 room ticket
  C->>R: Join + ticket + version
  R->>R: 验签/授权/版本校验
  R-->>C: 全量初始状态
  C->>R: 输入 seq=1
  R-->>C: ack + state update
  Note over C,R: 网络中断
  C->>R: Reconnect + resume token
  R-->>C: 新 epoch + 权威状态 + ack
```

- ticket 短时有效、一次使用或防重放，绑定 gameId/userId/room scope。
- 网络状态：connecting、connected、reconnecting、resyncing、failed。
- 退避 + jitter，限制次数；过期或被踢不是无限重试。
- 重连保留窗口、离线玩家是否暂停/托管/判负，由游戏规则决定。
- 重连后以服务器权威状态覆盖预测；重放仍有效且未确认的输入，拒绝跨 epoch
  旧指令。

## 17.6 插值与预测

客户端渲染延迟缓冲，例如初始 100 ms 作为实验起点，按 jitter
测量调整。对其他角色插值；对本地控制使用有限预测。接收权威状态后丢弃已确认输入、回到服务端状态、重新应用未确认输入。可视平滑不能覆盖权威状态。禁止预测高价值掉落、胜负、支付结果。

## 17.7 权威与结算

- 每个房间只有一个权威
  owner；扩容通过房间分片，而非多个实例同时修改同一局。

- 进程崩溃的 P1
  策略可以是异常结束、保守退款/补偿、保留审计；不承诺自动恢复正在进行的物理竞技。

- 支持恢复的游戏需检查点、命令日志、owner fencing token 与恢复协议。

- 最终结算由受信任游戏服务器调用内部接口，平台使用 matchId +
  settlementVersion 幂等处理。

- 关键结算存入持久队列或可恢复日志后重试；不能只依赖进程内重试队列保证不丢数据。

## 17.8 规模与压测

先用单节点多房间，测每房间 CPU、内存、tick
lag、流量与连接数量。达到阈值再水平扩容。大厅/匹配和实时房间可以后期拆开；Redis
仅做所需共享 presence、匹配队列、短会话缓存，不当作唯一长期账本。

大地图联机采用
AOI/兴趣管理：只同步玩家可见或有权知道的实体。未探索地图、隐身角色、对手手牌不能仅用客户端
UI 隐藏，必须不发送数据。跨世界迁移、分区一致性属于独立 P2 专项。

# 18. 平台服务与多游戏隔离

## 18.1 平台定位

共享一套低成本后端管理多款游戏；每款游戏有独立
gameId、配置、排行榜、进度、订单商品、权限和运营内容。匿名本地游戏不强制登录，也不强制访问平台
API。

``` text
apps/platform-api/
├── app/
│   ├── main.py
│   ├── core/              # config, auth, errors, db, logging
│   ├── modules/
│   │   ├── identity/
│   │   ├── games/
│   │   ├── saves/
│   │   ├── matches/
│   │   ├── leaderboards/
│   │   ├── entitlements/
│   │   ├── billing/
│   │   ├── liveops/
│   │   └── telemetry/
│   └── integrations/
├── migrations/
├── tests/
└── pyproject.toml
```

先做 FastAPI 模块化单体，按功能内部组织
router/service/repository/model/schema（简单模块不必空建全套目录）；SQLAlchemy、Alembic、PostgreSQL。P0
平台非强依赖；P1 根据第一个联机/付费游戏需求实现对应模块。

## 18.2 数据表规格

| 表                  | 主键/关键字段                                                              | 关键约束与索引                                                       |
|---------------------|----------------------------------------------------------------------------|----------------------------------------------------------------------|
| users               | id, status, created_at                                                     | PK；账号唯一规则在 identity 表                                       |
| user_identities     | user_id, provider, subject                                                 | UNIQUE(provider, subject)                                            |
| games               | id, slug, status, config_version                                           | slug UNIQUE                                                          |
| game_players        | game_id, user_id, profile_json                                             | PK(game_id,user_id)                                                  |
| save_slots          | game_id,user_id,slot_id,revision,schema_version,payload                    | 组合 PK；CAS revision                                                |
| matches             | game_id,id,status,content_version,started_at,ended_at                      | 组合 PK；状态索引                                                    |
| match_players       | game_id,match_id,user_id,result                                            | 组合 PK，外键保证 game scope                                         |
| settlements         | game_id,match_id,settlement_version,hash                                   | UNIQUE(game_id,match_id,settlement_version)；同版本 payload 冲突拒绝 |
| leaderboard_entries | game_id,board_id,season_id,user_id,score,updated_at                        | 组合 UNIQUE；按榜单/赛季分数排序索引                                 |
| achievements        | game_id,achievement_id,definition_version                                  | 组合 PK                                                              |
| player_achievements | game_id,user_id,achievement_id,unlocked_at                                 | 组合 PK；幂等发放                                                    |
| products            | game_id,product_id,provider_sku,status                                     | 商品与游戏 scope                                                     |
| orders              | id,game_id,user_id,provider,provider_order_id,status,amount_minor,currency | UNIQUE(provider,provider_order_id)；金额整数                         |
| provider_events     | provider,event_id,received_at,status                                       | 组合 PK 防重复                                                       |
| entitlements        | game_id,user_id,entitlement_key,source_order_id,status                     | 幂等授予/撤销规则                                                    |
| currency_ledger     | game_id,user_id,currency,delta,reason,idempotency_key                      | 组合唯一键；不可变账本                                               |
| currency_balances   | game_id,user_id,currency,balance                                           | 组合 PK；非负约束                                                    |
| liveops_configs     | game_id,version,payload,published_at                                       | 组合 PK；不可变发布版本                                              |
| outbox_events       | id,game_id,event_type,payload,status,next_attempt_at                       | pending 索引                                                         |
| audit_logs          | id,game_id,actor_id,action,target,created_at                               | 游戏/时间索引；敏感字段脱敏                                          |

SQL 迁移示例（只展示复合键与乐观锁原则，完整 schema 随平台模块实现）：

``` sql
create table game_players (
    game_id uuid not null references games(id),
    user_id uuid not null references users(id),
    created_at timestamptz not null default now(),
    primary key (game_id, user_id)
);

create table save_slots (
    game_id uuid not null,
    user_id uuid not null,
    slot_id varchar(64) not null,
    revision bigint not null check (revision > 0),
    schema_version integer not null check (schema_version > 0),
    content_version varchar(64) not null,
    payload jsonb not null,
    updated_at timestamptz not null default now(),
    primary key (game_id, user_id, slot_id),
    foreign key (game_id, user_id) references game_players(game_id, user_id)
);

comment on table save_slots is '按游戏和用户隔离的云存档';
comment on column save_slots.revision is '乐观并发控制版本';
```

`update ... where game_id=:game_id and user_id=:authenticated_user_id and slot_id=:slot_id and revision=:base_revision`；检查受影响行数，0
行区分不存在/冲突/无权访问。业务查询必须包含 game
scope，不依赖用户传来的任意 gameId 作为权限依据。

## 18.3 REST API 契约

| 方法与路径                                     | 作用       | 核心输入                  | 输出/约束                  |
|------------------------------------------------|------------|---------------------------|----------------------------|
| POST /v1/auth/guest                            | 匿名会话   | device nonce              | token、guest id；限流      |
| GET /v1/games/{gameId}/manifest                | 游戏配置   | client version            | 内容与功能版本             |
| GET /v1/games/{gameId}/me                      | 游戏档案   | auth                      | profile、entitlements      |
| GET /v1/games/{gameId}/saves/{slot}            | 读取云存档 | auth                      | envelope、revision         |
| PUT /v1/games/{gameId}/saves/{slot}            | 保存       | baseRevision、payload     | 新 revision；409 冲突      |
| POST /v1/games/{gameId}/match-tickets          | 请求对局   | mode、client versions     | ticket、server URL、expiry |
| GET /v1/games/{gameId}/leaderboards/{board}    | 排行       | season、cursor            | 分页列表                   |
| GET /v1/games/{gameId}/matches/{matchId}       | 对局详情   | auth                      | 结果、可见回放元数据       |
| POST /v1/games/{gameId}/orders                 | 创建订单   | productId、idempotencyKey | provider checkout 数据     |
| POST /v1/billing/webhooks/{provider}           | 支付事件   | raw body、signature       | 验签、幂等、异步处理       |
| POST /internal/v1/matches/{matchId}/settlement | 内部结算   | gameId、version、result   | 受信任服务身份，幂等       |
| POST /v1/games/{gameId}/telemetry/batch        | 遥测       | events、consent/context   | accepted/rejected；有上限  |

错误响应统一 `code, message, requestId, retryable`；不得返回堆栈、SQL
或私密数据。API 版本兼容；schema 通过 OpenAPI 生成 TypeScript SDK
类型，再用契约测试约束运行时。内部结算接口不暴露给普通游戏客户端。

# 19. 商业化与运营插件

## 19.1 Platform SDK

``` ts
interface PlatformCapabilities {
  rewardedAds: boolean;
  interstitialAds: boolean;
  purchases: boolean;
  cloudSave: boolean;
  leaderboards: boolean;
}
interface PlatformAdapter extends Disposable {
  readonly capabilities: PlatformCapabilities;
  initialize(signal: AbortSignal): Promise<void>;
  ready(): Promise<void>;
  showRewarded(placement: string): Promise<AdOutcome>;
  purchase(productId: string): Promise<PurchaseOutcome>;
}
```

提供 LocalAdapter（本地开发与不支持平台）、自有
WebAdapter（用户/支付）、第三方游戏平台 Adapter（需要时接入）。不同平台
SDK 能力、条款、广告与购买规则独立核查；不把 SDK mock
的成功用于生产发放奖励。

## 19.2 广告生命周期

玩家主动选择 → 可用性检查 → 游戏在允许暂停的模式暂停 → 播放 → SDK 回调 →
成功/取消/失败分支 →
安全恢复。联机竞技不能任意暂停整局；仅在大厅、局间或合适场景展示。奖励广告只有满足可信回调/服务器验证（平台支持时）与幂等条件才发放在线价值。失败不扣玩家资源。

## 19.3 支付与权益

订单状态：created → pending → paid → fulfilled；异常分支
failed/expired/refunded/chargeback。客户端跳回页面不是支付证明。服务端验签、验证金额/货币/商品/订单关联、交易去重，事务性授予
entitlement 并写 outbox。退款和撤销按业务规则处理并留审计。

## 19.4 运营能力

| 能力     | P1                                  | P2                      |
|----------|-------------------------------------|-------------------------|
| 排行榜   | 单游戏/赛季、可信分数               | 地区/好友榜、反作弊复审 |
| 成就     | 事件触发、一次发放                  | 多阶段成就              |
| 活动     | 定时内容配置、奖励上限              | 分群、活动编排          |
| 远程配置 | 版本、发布/回滚                     | 灰度、实验平台          |
| 运营后台 | 游戏、用户、订单、日志只读/受控操作 | 权限细分、审核、风控    |
| 分析     | session、start、finish、失败漏斗    | 留存、LTV/CAC、实验分析 |

高价值排行榜默认只接受服务端权威成绩或经过验证的回放/规则记录；本地分数仅用于休闲展示。禁止一律信任客户端
POST score。

## 19.5 运营后台基本权限

viewer、operator、finance、admin
等角色按最小权限划分；退款、发放高价值物品、封禁、修改经济等操作记录理由、操作者、目标、前后值及时间。高风险操作可要求二次确认/审批。游戏运营人员只能管理授权
game scope。

# 20. 日志、监控、诊断与开发工具

## 20.1 日志与指标

| 维度   | 指标/字段                                              | 说明                |
|--------|--------------------------------------------------------|---------------------|
| 客户端 | frameTime P50/P95、long task、load duration            | 采样，不每帧上报    |
| 模拟   | tickDuration、tickLag、entityCount、queueDepth         | 按 profile          |
| 网络   | RTT、jitter、reconnect、snapshotBytes                  | 不把 RTT 当单向延迟 |
| 资源   | bundleBytes、loadError、cache hit、GPU resource count  | GPU 内存多为估算    |
| 平台   | requestLatency、errorRate、DB pool、settlement retries | 服务端告警          |
| 游戏   | starts、finishes、quit、duration、level outcome        | 受隐私策略约束      |

日志上下文字段：gameId、buildVersion、contentVersion、sessionId、matchId、tick、requestId。不要记录
token、支付卡信息、完整个人聊天或其他无关个人数据。结构化日志区分
debug/info/warn/error。

## 20.2 Debug overlay（仅开发/授权模式）

显示 FPS、frame time、tick、world entities、对象池、asset
refs、当前场景、模块、网络序号；支持固定 seed、步进、导入
fixture、录制回放。生产构建剔除作弊入口，在线生产服务器拒绝 debug
命令。不要把隐藏 UI 当安全边界。

## 20.3 故障等级

- Recoverable：素材超时、广告不可用、云存档失败；有重试与降级。

- Match
  fatal：规则不变量破坏、版本不匹配、权威状态损坏；停止对局，记录诊断并结算异常状态。

- App
  fatal：启动失败、不可恢复运行时错误；进入错误页、允许重启并保留合法存档。

# 21. 编码、工程与协作规范

## 21.1 TypeScript 基线

``` json
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": true,
    "forceConsistentCasingInFileNames": true,
    "noEmitOnError": true
  }
}
```

实际配置按 browser / node / worker 分开（不同 lib 和 module
resolution）；纯核心不能引入 DOM lib 作为便利依赖。公开 API
和边界输入必须显式类型与运行时校验。禁止无解释
`any`、`@ts-ignore`、非空断言和不受控类型转换。

## 21.2 命名和代码组织

- 包名 kebab-case；模块/文件名 kebab-case 或统一项目规范；类型
  PascalCase；变量 camelCase。

- 数据库 snake_case 小写，时间 `*_at`，ID `*_id`，金额 `*_minor`。

- 命令 `noun.verb`，事件 `noun.past-tense` 或统一常量；事件名称不含 UI
  动作细节。

- 固定单位后缀：Ms、Seconds、Ticks、Bytes、Radians；禁止秒和毫秒混用。

- 游戏逻辑内避免 magic
  number；将玩法平衡参数放内容配置，技术常数有说明。

- 每个公共包有 README（职责、非职责、依赖、示例、测试），公开入口
  index.ts 小而明确。

- 单文件过长或职责混合时拆分，但不强制所有类都一文件，也不以行数作为唯一质量标准。

## 21.3 业务错误与异常

预期失败使用 Result/稳定错误码；意外异常在宿主边界捕获。禁止 `catch {}`
静默吞异常。错误包含 safe context；UI
将错误码翻译为本地化提示，技术栈不直接暴露给玩家。异步任务有
timeout、AbortSignal、清理及重试策略。

## 21.4 Git、PR 与 ADR

- main 保持可构建；短分支、PR、review、CI gate。

- Conventional Commits；Changesets 记录共享包版本与变更说明。

- 破坏公共契约需 ADR、迁移指南、兼容测试和版本升级。

- PR
  描述：问题、方案、影响包、测试、性能影响、截图/录屏（如需）、回滚路径。

- `AGENTS.md` 写清 AI 编程约束：先读模块
  README/ADR，禁止跨包私有导入，规则层不能依赖引擎，新增依赖须解释，不未经请求改动游戏平衡。

## 21.5 根目录 scripts 契约

``` json
{
  "scripts": {
    "dev": "pnpm --filter @wgs/demo-puzzle dev",
    "build": "pnpm -r --if-present build",
    "typecheck": "pnpm -r --if-present typecheck",
    "lint": "eslint .",
    "format:check": "prettier --check .",
    "test": "vitest run",
    "test:arch": "dependency-cruiser packages modules games --config .dependency-cruiser.cjs",
    "test:e2e": "playwright test"
  }
}
```

示意脚本须根据当前阶段真实存在的目录修正；不得用 `--if-present`
掩盖本应有测试的关键包。CI 额外校验 P0 包必须定义必要 scripts。

# 22. 测试架构与验收门禁

## 22.1 测试分层

| 类型          | 对象        | 示例                               |
|---------------|-------------|------------------------------------|
| Unit          | 纯规则      | 2048 合并、塔防扣费、战斗公式      |
| Property      | 规则不变量  | 棋盘合法性、资源非负、同种子复现   |
| Contract      | 端口/适配器 | IndexedDB/Memory store、SDK、协议  |
| Integration   | 模块协作    | 存档迁移、资源取消、场景切换       |
| E2E           | 真实浏览器  | 启动、玩一局、重玩、设置、保存恢复 |
| Determinism   | 回放        | 跨运行环境状态哈希                 |
| Network fault | 多客户端    | 延迟、断线、重连、重复/过期消息    |
| Load          | 服务器      | 房间数、tick lag、重连风暴         |
| Perf          | 浏览器      | 启动、帧时间、内存趋势、资源释放   |
| Architecture  | 依赖图      | 禁止 core import Phaser，禁止循环  |
| Security      | 权限/输入   | 跨游戏读取、重复结算、伪造请求     |

## 22.2 Testkit

FakeClock、SeededRandom、MemoryRepository、FakeAssetPort、FakePlatformAdapter、FakeTransport、FixtureBuilder、SnapshotAssert。测试不能依赖真实时间等待；异步时钟推进使用可控
clock。所有 fake 遵循与 production adapter 相同的契约测试，防止 mock
与实际行为偏离。

``` ts
// Vitest 设计示例
it('placing a tower on an occupied cell leaves money unchanged', () => {
  const match = createTowerDefenseFixture({ seed: 42, gold: 100 });
  match.place({ towerType: 'basic', x: 2, y: 3 });
  const before = match.gold;
  const outcome = match.place({ towerType: 'basic', x: 2, y: 3 });
  expect(outcome.ok).toBe(false);
  expect(match.gold).toBe(before);
});
```

测试以可观察行为和不变量为主，不锁定内部类方法调用顺序（除非顺序就是契约）。核心规则建议目标分支覆盖率
≥80%，对扣费、支付、结算和迁移重点覆盖边界；覆盖率不能替代有意义的断言。

## 22.3 P0 浏览器 E2E

1.  首次加载，资源进度正常，无未捕获异常。

2.  点击开始进入游戏，真实操作完成一局。

3.  暂停、恢复、音量设置、返回菜单。

4.  再开始一局，不保留旧局监听器或计时器。

5.  刷新浏览器，从合法存档继续。

6.  模拟损坏存档，恢复备份或提示，不覆盖原始数据。

7.  取消资源加载、网络错误、WebGL context loss（适用时）有明确行为。

8.  键盘、触屏和缩放操作；Chromium、Firefox、WebKit smoke
    test，补真机测试。

9.  20 次进出游戏，检查资源计数、监听器计数、内存趋势，无明显持续增长。

## 22.4 网络与经济验收

- 两个真实客户端进入同一房间，对局状态收敛。

- 模拟 100/200 ms RTT 与抖动、断线、重连；无重复发奖。

- 发送无效类型、过大 payload、旧 epoch、重复
  seq、未经授权的动作均被拒绝。

- 同一个结算请求重试 10 次只产生一次有效发放；同键不同内容报冲突。

- 用另一个游戏或用户的 ID 请求存档、订单、回放时必须拒绝。

- 服务器重启演练：符合所选恢复/异常结束策略，不显示虚假胜负。

# 23. 性能预算、资源与容量规划

以下数值为首次建立基准的**建议目标**，不是保证。每个游戏应提交
`performance-budget.json`，记录设备、浏览器、分辨率、场景、实体数、网络与采样时长。

| 指标             | 2D 休闲初始目标                 | 中型 2D/轻量 3D 初始目标           |
|------------------|---------------------------------|------------------------------------|
| 首屏必要压缩资源 | ≤3 MB                           | ≤8 MB（首场景）                    |
| 可操作时间       | 代表设备与网络下 ≤5 s           | ≤8 s，按内容拆包                   |
| 稳态帧时间       | P95 ≤16.7 ms（60 FPS 目标）     | 桌面目标 16.7 ms；低端模式 33.3 ms |
| 模拟时间         | P95 ≤4 ms（60Hz 示例）          | 按 tick 预算，留至少约 30% 余量    |
| 场景进出         | 20 次资源数量回归基线           | GPU/物理句柄无持续增长             |
| 存档             | 小存档异步完成且不阻塞交互      | 大世界分块/增量快照                |
| 网络房间         | P95 tick 时长低于 tick interval | 测并发与流量，确定容量             |

首屏指标从页面导航开始到可操作；测试冷缓存与热缓存，网络条件固定。帧时间测稳定玩法区间，不只空白场景。移动端测试实际发热、后台切换、低内存和触控。

## 23.1 优化顺序

性能采样 → 找到 CPU/GPU/GC/I/O 瓶颈 → 降低无效工作 → 分块/池化/批处理 →
Worker 或 TypedArray → 必要时 WASM。禁止先引入 WASM/ECS
重构再找性能问题。

- 减少每帧临时对象、字符串拼接和日志；复用合理的缓冲。
- 只更新活动实体；空间索引和渲染裁剪分别处理。
- 批渲染、图集、实例化、减少 draw call；3D 控制光源、阴影和后处理。
- 网络流量按消息类型计量；先 AOI/增量/降频，再考虑二进制压缩。
- 内存保留趋势通过重复操作、浏览器 profiler
  和资源计数验证，不能只看某一瞬间 heap 大小。

## 23.2 服务器容量示例

假设单房间 20 玩家、20 Hz tick，只用于压测起点。先测 1/10/50/100 房间的
tick lag、CPU、RSS、GC 和带宽；根据 P95/P99
与目标留余量得出真实最大房间数。超过容量拒绝创建新局或调度到其他节点。不能按机器核心数量简单推算承载玩家数。

# 24. 安全、隐私、许可证

## 24.1 安全基线

| 威胁               | 控制措施                                   |
|--------------------|--------------------------------------------|
| 客户端篡改         | 权威服务端校验输入和结算                   |
| 请求重放           | sequence、epoch、幂等键、短期 ticket       |
| 越权               | 认证主体 + game scope + 对象级权限         |
| 恶意输入           | schema、长度、范围、限流、超时             |
| Web XSS            | 不插入不可信 HTML、CSP 按平台调整          |
| CSRF               | cookie 认证场景配置 SameSite/CSRF token 等 |
| WebSocket 跨站访问 | Origin 校验、认证、会话与房间绑定          |
| 供应链             | lockfile、依赖扫描、授权审计、固定构建     |
| 伪造支付           | 服务端验签、订单匹配、幂等交易             |
| 秘密泄露           | 服务端 secret、日志脱敏、密钥轮换          |

CORS、CSP、跨源隔离要按自有站和嵌入平台分别测试。对有聊天/UGC
功能的游戏另做举报、屏蔽、内容审核及隐私规则。针对儿童、不同市场、广告跟踪、支付等需独立合规审查，框架不代替法律意见。

## 24.2 数据治理

遥测按必要性最小化，区分必要运行日志与可选分析数据。收集前明确告知并根据目标市场和平台要求获取适用同意；尊重退出选择。定义保留期限、删除/导出流程、账户注销与财务记录的独立保留要求。不得默认上传存档全文或用户输入文本。

## 24.3 开源与素材许可

建立 `THIRD_PARTY_NOTICES.md` 与机器可读资产授权清单；记录仓库
URL、commit、license
文件、代码范围、是否修改、分发义务、素材与商标例外。GPL/AGPL
等代码的衍生作品与分发/网络提供义务需逐项评估；MIT
也须保留相关声明。商业闭源底座优先独立实现公开设计理念，具体代码复用经许可证审查。PokeRogue
同人 IP 不作为可商用素材来源；Shapez
原版不再积极维护，不采用其老工具链。

# 25. 构建、部署、发布与回滚

## 25.1 CI pipeline

``` mermaid
flowchart LR
  A[PR] --> B[冻结依赖安装]
  B --> C[lint/type/架构]
  C --> D[unit/contract]
  D --> E[content/asset 校验]
  E --> F[build]
  F --> G[E2E/smoke/perf预算]
  G --> H[不可变制品]
  H --> I[staging]
  I --> J[审批/生产发布]
```

- Node LTS、pnpm 版本通过工具配置和 lockfile 固定。

- CI 扫描
  license/依赖安全；高危漏洞、未知许可按明确策略阻断或留有批准记录。

- 前端生成独立 game build，bundle report 查找误引入
  3D、服务器包或其他游戏内容。

- Python 平台独立 type/lint/test/migration 检查；Node 与 Python API
  契约一起验收。

- 构建制品带 git
  commit、框架版本、内容哈希、协议版本、构建时间；环境配置不打包
  secret。

## 25.2 初始低成本部署

``` text
Internet
  ├── CDN / static origin ── game-web immutable assets
  └── Nginx (TLS)
      ├── /api  -> FastAPI platform (optional)
      └── /ws   -> Node room server (optional)
PostgreSQL (private network)
Redis (only when needed)
Object storage (assets/replay/backups as needed)
```

最早的纯单机网页游戏只需静态托管，不需数据库和实时服务器。平台部署后，数据库不向公网开放；TLS、健康检查、连接数、反向代理
WebSocket 升级和超时配置明确测试。日志轮转、备份和恢复演练必要。

## 25.3 发布策略

- HTML/manifest 使用短缓存或 revalidate，带 hash
  的资源使用长缓存；旧版本资源保留兼容窗口。

- 发布前上传完整资源并校验，再原子切换版本入口，避免新 HTML
  指向不存在的文件。

- 运行中的对局固定 build/content/protocol
  兼容范围；新版本服务器滚动升级先 drain 旧房间。

- DB 迁移先 expand、部署兼容代码、迁移数据、再
  contract；不要期望破坏性迁移后简单回滚代码即可恢复。

- 回滚包括应用制品、内容版本、远程配置、数据库兼容路径与房间处理策略。

## 25.4 备份与应急

初期建议平台数据库每日备份，并按业务价值定义
RPO/RTO；支付/权威经济需要更严格恢复策略。定期恢复到测试环境并验证数据和权限。故障
runbook：关闭新建房间、冻结有风险的付费/奖励、恢复服务、重试幂等结算、公告影响、复盘。

# 26. 实施路线：从框架到可复用商业游戏底座

## 26.1 不要先花几个月写一个没有游戏的框架

采用 vertical slice + 双消费者验证。先建立真正可玩的 Puzzle
模板；第二款使用不同业务的游戏验证抽象。可选模块在真实需求出现时逐步产品化。P0
验收目标是能发布一个离线 2D 商业游戏的技术闭环，不代表所有 P1/P2
能力已经完成。

| 阶段           | 交付物                                             | 退出验收                                           |
|----------------|----------------------------------------------------|----------------------------------------------------|
| S0 工程骨架    | workspace、CI、tsconfig、依赖规则、README、ADR     | clean clone install/typecheck/lint/test/build 通过 |
| S1 核心        | module host、scope、clock、command、event、testkit | 无浏览器规则测试、启动失败回滚、重复 dispose       |
| S2 2D 基础设施 | Phaser adapter、scene、输入、资源、音频、设置      | Boot→Menu→Game→Result；重开无资源泄漏              |
| S3 内容与存档  | content schema、manifest、IndexedDB、migration     | 内容错误阻断、刷新恢复、旧存档迁移                 |
| S4 第一款游戏  | 完整 puzzle template、生成 CLI、静态部署           | 完成一局、重玩、移动适配、E2E、版本发布            |
| S5 第二款游戏  | action/tower defense、world、战斗/波次             | 共享框架不用复制；验证抽象，公共包升级             |
| S6 平台基础    | FastAPI、game scope、账号、云存档/排行榜           | 权限测试、revision 冲突、跨游戏隔离                |
| S7 实时多人    | Colyseus、room、protocol、同步、重连、结算         | 2+ 客户端、故障和压测、幂等结算                    |
| S8 3D          | Three + Rapier、racing template                    | 控制、圈数、碰撞、结果、资源预算                   |
| S9 商业运营    | 平台 SDK、支付/广告、成就、活动                    | 真实 sandbox 验收、隐私和风控检查                  |
| S10 扩展       | RTS Worker、AOI、更多模板                          | 实际负载和消费者驱动                               |

不强制阶段 S6–S9
的固定先后：若第一款付费单机游戏先需要广告，优先接入适合的平台
SDK；如果目标是多人 IO，则优先 S7。框架稳定 API 的发布至少经过 S4、S5
双游戏验证。

## 26.2 P0 模块实施任务（开发顺序）

| ID  | 模块        | 依赖        | 具体任务                               | 验收                           |
|-----|-------------|-------------|----------------------------------------|--------------------------------|
| F01 | Repo        | 无          | pnpm、TS strict、CI、architecture rule | 新环境一键安装构建             |
| F02 | Kernel      | F01         | Result、Scope、ModuleHost、错误契约    | 重复释放、依赖环、启动失败测试 |
| F03 | Simulation  | F02         | clock、driver、seed、commands/events   | 固定 tick 与 replay fixture    |
| F04 | Content     | F02         | manifest、schema、引用校验             | 非法 ID、缺资源时失败          |
| F05 | Web infra   | F02,F04     | input、assets、audio、visibility       | 取消、失焦、共享资源释放       |
| F06 | Phaser      | F03,F05     | runtime、scene、viewport、view binding | 实际画布加载与清理             |
| F07 | Persistence | F02,F04     | save envelope、store、migration        | 刷新、配额、损坏、备份         |
| F08 | UI          | F05,F06     | menu、pause、HUD、result、error        | 键盘触屏与可访问性 smoke       |
| F09 | Board       | F03         | grid、placement、rules interface       | 边界及不变量测试               |
| F10 | Puzzle      | F04,F06–F09 | 完整业务模板和素材                     | 真实一局、胜负/结算/重玩       |
| F11 | CLI         | F10         | generate、validate、readme             | 从零生成第二实例可启动         |
| F12 | Release     | F10,F11     | E2E、预算、静态部署、版本              | 不可变制品、回滚演练           |

## 26.3 Definition of Done

一个模块完成必须满足：明确职责、稳定公共契约、无逆向依赖、错误路径、资源释放、必要测试、README
与示例、许可记录、真实消费者。仅创建接口、TODO 或目录不算完成。P1
功能尚未实现时清楚标注未启用，不用 mock 假装生产功能。

## 26.4 可复用性检验

开发第二款游戏时记录：新增业务文件数、修改共享包次数、复制旧游戏代码情况、接入时间、出现的抽象漏洞。如果每款游戏都必须改框架内部，就重审边界；若一项设计只服务一个游戏，留在业务模块而非强行晋升框架。

------------------------------------------------------------------------

# 附录 A：项目生成器及开发新游戏流程

## A.1 CLI 命令设计

``` bash
pnpm wgs create sky-defense --template action-2d --profile local-2d
pnpm wgs doctor --game sky-defense
pnpm wgs dev --game sky-defense
pnpm wgs validate --game sky-defense
pnpm wgs build --game sky-defense --target web
pnpm wgs package --game sky-defense --target web
```

上述为计划实现的 CLI 契约。第一版可用 Node/TypeScript
脚本和模板文件实现，不需要复杂可视化生成系统。

## A.2 Game Manifest

``` ts
export default defineGame({
  id: 'sky-defense',
  title: 'Sky Defense',
  profile: 'local-2d',
  frameworkVersion: '^1.0.0',
  contentVersion: '1.0.0',
  simulation: { mode: 'fixed-step', tickRate: 30, maxCatchUpSteps: 5 },
  runtime: { type: 'phaser', width: 1280, height: 720, scaleMode: 'fit' },
  modules: ['grid-map', 'combat', 'waves', 'economy'],
  storage: { local: true, cloud: false },
  platform: { adapter: 'local', ads: false, purchases: false },
});
```

发布使用 lockfile 固定框架实际版本；`^1.0.0`
是允许范围，不表示每次部署应自动解析最新版本。生成器检查 profile
与模块兼容性，例如 local 模式不能装配依赖权威房间的功能。禁用能力在 UI
隐藏或明确降级，不能让按钮空点。

## A.3 生成后的工作流程

``` mermaid
flowchart LR
  A[选择模板和profile] --> B[生成项目]
  B --> C[设计玩法与领域状态]
  C --> D[实现规则/命令/系统]
  D --> E[配置关卡/素材/数值]
  E --> F[实现专有表现与UI]
  F --> G[验收/性能测试]
  G --> H[接入商业平台]
  H --> I[独立发布]
```

新游戏仍需自己的玩法设计、视觉、手感、数值、内容、留存、变现和质量测试。基础框架减少重复劳动，但不会自动完成一款有竞争力的商业游戏。

## A.4 模板必须包含的闭环

| 模板             | 实现闭环                                                 | 明确业务占位             |
|------------------|----------------------------------------------------------|--------------------------|
| puzzle-2d        | start → place/merge → score → game over → restart → save | 独特棋盘规则、内容、美术 |
| action-2d        | move → enemies → damage → win/lose → restart             | 敌人、关卡、技能、难度   |
| turn-based       | turn → submit → resolve → end → replay                   | 行动规则、卡牌和 AI      |
| idle-simulation  | production → upgrade → offline settlement → save         | 经济平衡、成长线         |
| racing-3d        | steer → checkpoints → finish → result                    | 赛道、车辆手感、资产     |
| multiplayer-room | lobby → join → match → reconnect → settle                | 专有实时玩法、匹配规则   |

每个模板有至少一个完整可玩示例，不能只是空场景或目录。模板的示例资产必须有明确可再分发许可。

# 附录 B：ADR 初始清单

| ADR | 决策                       | 备选                 | 理由                       | 重审条件                 |
|-----|----------------------------|----------------------|----------------------------|--------------------------|
| 001 | TypeScript + Vite + pnpm   | 自研工具链           | 低成本且可多包复用         | 构建瓶颈实测             |
| 002 | Phaser 默认 2D             | PixiJS / 自研 Canvas | 完整场景/输入/音频能力     | 游戏渲染需求超出         |
| 003 | Three.js + Rapier 可选 3D  | Babylon / PlayCanvas | 适合独立轻量 Web3D         | 需要其他引擎特性         |
| 004 | Pure rules + adapters      | 规则直接放 Scene     | 可测试、可移植、服务端复用 | 特定非规则表现不强行抽象 |
| 005 | Module host + 显式 DI      | 全局单例、重 DI 容器 | 生命周期和依赖可控         | 模块数量与装配复杂度增长 |
| 006 | ECS-lite 按需              | 全 ECS / 全继承      | 避免小项目复杂化           | 性能基准和对象规模       |
| 007 | 权威服务器                 | 客户端 P2P           | 公平性、可信结算           | 特定合作游戏另评估       |
| 008 | Colyseus 默认多人          | 自研 WebSocket       | 房间和状态同步成熟         | 流量/延迟/兼容实证不足   |
| 009 | FastAPI 模块化单体         | 全 Node / 微服务     | 业务与实时计算分离         | 维护复杂度或容量瓶颈     |
| 010 | IndexedDB + versioned save | localStorage 全量    | 结构化异步存储、迁移       | 极大世界存储需求         |
| 011 | 不可变 content pack        | 直接热改规则         | 可回放、兼容、可回滚       | 需要明确安全实时规则更新 |
| 012 | npm 包版本化复用           | 复制框架源码         | 便于升级修复               | 真正无法共享的业务需求   |
| 013 | 本地优先，无服务器强依赖   | 所有游戏必须联网     | 降低成本和首发门槛         | 在线权威业务需要         |
| 014 | 代码/资产独立审查          | 直接复制开源项目     | 商用合规、减少技术债       | 经授权批准的具体复用     |

ADR
文件模板：标题、日期、状态、上下文、备选方案、决策、后果、测试与迁移、重审条件、参考链接。

# 附录 C：公共模块接口索引与交付映射

| 包               | 建议公开接口                                                         | 主要测试                 | 负责人边界 |
|------------------|----------------------------------------------------------------------|--------------------------|------------|
| kernel           | ModuleHost, ResourceScope, Result, ServiceRegistry                   | lifecycle/graph          | 生命周期   |
| simulation       | SimulationDriver, TickContext, RandomSource, CommandBus, PhaseRunner | determinism/commands     | 规则执行   |
| world            | WorldAccess, EntityRef, ComponentKey, SystemScheduler                | entity/generation/query  | 实体与系统 |
| content          | ContentPack, ContentRegistry, Validator                              | schema/references        | 内容版本   |
| persistence      | SaveEnvelope, SaveStore, SaveMigrator, SaveService                   | corruption/migration/CAS | 保存与恢复 |
| runtime-phaser   | PhaserRuntime, ScenePort, ViewBinding                                | scene/resource           | 2D 表现    |
| runtime-three    | ThreeRuntime, CameraStrategy, MeshBinding                            | context/resize           | 3D 表现    |
| physics-rapier   | PhysicsWorldPort, BodyRef, CollisionEvent                            | step/disposal            | 物理       |
| web-infra        | AssetPort, InputPort, AudioPort, VisibilityPort                      | adapters/contracts       | 浏览器设施 |
| protocol         | MessageSchema, VersionNegotiation, Codec                             | invalid input/version    | 网络契约   |
| networking       | SessionPort, SnapshotBuffer, ReconnectPolicy                         | reorder/reconnect        | 连接与同步 |
| adapter-colyseus | RoomHost, RoomClientAdapter                                          | room/authority           | 多人适配   |
| platform-sdk     | PlatformAdapter, PlayerApi, SaveApi, BillingApi                      | SDK/failure              | 平台调用   |
| observability    | Logger, Metrics, TelemetrySink                                       | redaction/batching       | 观测       |
| testkit          | FakeClock, FixtureBuilder, FakeTransport                             | own contract             | 测试工具   |

接口不是为了全部公开；只导出消费者需要的契约。命名和签名可在首个真实消费者中调整，稳定前明确标为实验
API。

# 附录 D：工程验收清单（发布 v1.0 之前）

- [ ] clean clone 可在文档指定 Node/pnpm 版本完成安装及构建。
- [ ] 依赖方向、循环、禁止导入、browser/server bundle 边界检查通过。
- [ ] 规则层可无浏览器运行；seed、命令、tick 可控。
- [ ] 资源 scope、取消、错误清理、重复 dispose 测试通过。
- [ ] 首个 2D 模板完整可玩，设置、暂停、结束、重开无断链。
- [ ] 内容校验、资源 hash、版本清单、授权清单齐全。
- [ ] 存档读取、写入、恢复、损坏、迁移、配额异常均测试。
- [ ] CLI 能生成不同 gameId 的新游戏，独立配置与构建。
- [ ] 第二个真实游戏验证共享包，无长期源码 fork。
- [ ] 核心模块 README、示例、ADR、CHANGELOG、升级说明齐全。
- [ ] E2E、性能基准、设备范围及已知限制记录。
- [ ] 静态部署与回滚演练成功。
- [ ] 如启用联网：权威验证、重连、协议、房间容量和结算测试通过。
- [ ] 如启用平台：用户权限、游戏隔离、支付幂等、隐私策略通过。
- [ ] 所有未实现 P1/P2 能力明确标注，不在发布说明中声称已经完成。

# 附录 E：参考资料与进一步源码研究

以下链接是直接参考入口；本轮重点核实了公开仓库和部分架构/目录文档，而非执行全部仓库构建或审计。建议在实施
S0 时建立 `docs/research/upstream-locks.md`，为每个采用的参考记录
commit、相关文件、许可证、测试和验证结论。

| 资料                                                                      | 建议阅读任务                                           |
|---------------------------------------------------------------------------|--------------------------------------------------------|
| https://github.com/openfrontio/OpenFrontIO/blob/main/docs/Architecture.md | engine、engine-api、engine-lib、Worker、模拟与表现边界 |
| https://github.com/openfrontio/OpenFrontIO/blob/main/CLAUDE.md            | 架构限制、代码包与测试约束                             |
| https://github.com/pagefaultgames/pokerogue/tree/beta/src/phases          | 阶段调度与复杂战斗内容，分析耦合后独立设计             |
| https://github.com/tobspr-games/shapez.io                                 | 系统、地图、存档和实体更新；原版维护状态               |
| https://github.com/tobspr-games/shapez-community-edition                  | 社区维护与现代化改造                                   |
| https://github.com/pixijs/open-games/tree/main/puzzling-potions           | 三消完整示例、资源和渲染组织                           |
| https://github.com/pixijs/open-games                                      | 其他独立游戏的工程方式                                 |
| https://github.com/HasangerGames/suroi                                    | client/common/server/tests、多人通信                   |
| https://github.com/ill-inc/biomes-game                                    | ECS 生成、世界数据、3D 性能工程                        |
| https://github.com/Kaetram/Kaetram-Open/wiki                              | 地图、任务、区域数据                                   |
| https://github.com/bitburner-official/bitburner-src                       | 成长、经济、长周期模拟和测试                           |
| https://github.com/FreezingMoon/AncientBeast                              | 回合、能力、战场规则                                   |
| https://github.com/lichess-org/lila                                       | 多模块竞技平台设计                                     |
| https://github.com/phaserjs/phaser                                        | 2D 引擎实现和 API                                      |
| https://docs.phaser.io/phaser/concepts/scenes                             | Scene 生命周期                                         |
| https://github.com/pixijs/pixijs                                          | 2D 渲染与资源                                          |
| https://github.com/mrdoob/three.js                                        | 3D 渲染与资源释放                                      |
| https://github.com/dimforge/rapier.js                                     | 物理适配和 WASM                                        |
| https://github.com/colyseus/colyseus                                      | 权威房间服务                                           |
| https://docs.colyseus.io/state                                            | 状态复制                                               |
| https://github.com/boardgameio/boardgame.io                               | 回合游戏状态与命令参考                                 |

# 27. V1.1 架构修订原则与核心决策

本章是 V1.1
的规范性补充。它不追求把所有能力一次性实现，而是让框架具备清晰的“核心稳定、能力可选、适配器可换、应用可组合”的长期演进结构。

## 27.1 架构目标重新定义

V1.0 的目标是建立可复用的游戏工程底座；V1.1
将其进一步明确为四个可独立演进的层次：

1.  **Kernel（内核）**：极少量、稳定、无引擎依赖的基础契约和生命周期能力。

2.  **Capabilities（能力模块）**：模拟、ECS、场景、存档、资源、音频、联网、战斗、地图等可选能力。

3.  **Adapters（适配器）**：Phaser、PixiJS、Three.js、Rapier、浏览器
    API、Node、Colyseus、IndexedDB 等具体实现。

4.  **Game
    Composition（游戏组合层）**：每款游戏选择能力、实现专属玩法、配置资源和内容。

平台账户、支付、广告、排行榜等属于第五个可选边界：**Platform
Services**。它们不能进入游戏规则内核。

``` mermaid
flowchart TB
  subgraph APP[Game Composition] 
    GAME[Game Rules + Content + Presentation]
    PROFILE[Game Profile / Module Manifest]
  end
  subgraph CAP[Optional Capabilities]
    SIM[Simulation]
    WORLD[ECS / World / Map]
    SAVE[Persistence / Replay]
    ASSET[Assets / Audio / Input]
    NET[Networking]
    DOMAIN[Combat / Inventory / Quest / Economy]
  end
  subgraph KERNEL[Stable Kernel]
    CONTRACTS[Contracts / Result / IDs / Clock Ports]
    MODULES[Module Host / Lifecycle / Resource Scope]
    EVENTS[Command / Event Contracts]
  end
  subgraph ADAPTER[Runtime Adapters]
    R2D[Phaser / PixiJS]
    R3D[Three.js / Rapier]
    WEB[Browser / Worker / IndexedDB]
    SERVER[Node / Colyseus / Backend]
  end
  PLATFORM[Optional Platform Services]
  PROFILE --> MODULES
  GAME --> CAP
  CAP --> KERNEL
  ADAPTER --> KERNEL
  GAME --> PLATFORM
```

## 27.2 必须坚持的七条架构原则

| 原则           | MUST / SHOULD 规则                                   | 解决的问题                      |
|----------------|------------------------------------------------------|---------------------------------|
| 核心最小化     | MUST：Kernel 不依赖引擎、DOM、数据库、网络 SDK       | 防止底层被具体技术锁死          |
| 能力组合       | MUST：非所有游戏必需的能力通过 profile/manifest 装配 | 避免所有游戏背负完整复杂度      |
| 依赖单向       | MUST：依赖图为 DAG，禁止循环引用                     | 避免大型工程耦合                |
| 实现可替换     | SHOULD：外部技术通过稳定 Port 接入                   | 允许替换 Phaser、存储、网络实现 |
| 规则可测试     | MUST：关键规则可在 Node 环境无 Canvas 执行           | 提高回归效率                    |
| 生命周期可追踪 | MUST：资源有明确 owner 和 dispose 路径               | 避免内存、监听器和 Worker 泄漏  |
| 按需复杂化     | MUST：未被真实游戏验证的能力不得进入 P0              | 避免过度设计                    |

## 27.3 关键架构决策

| 决策     | V1.1 结论                        | 说明                                             |
|----------|----------------------------------|--------------------------------------------------|
| 架构形态 | 模块化单体 + 多包边界            | 代码模块化不等于拆微服务                         |
| 依赖注入 | Composition Root + 显式构造注入  | 不使用全局 Service Locator 作为默认模式          |
| 模块加载 | 构建期静态注册优先               | 运行时任意下载 JS 插件不是默认能力               |
| ECS      | 可选 World Capability            | 不强迫棋盘、卡牌、账户、任务全部 ECS 化          |
| 网络权威 | 竞技实时默认服务端权威           | Lockstep 只在适合的玩法和确定性条件下启用        |
| 渲染     | 多 Runtime Adapter               | 不抽象出一个试图抹平所有引擎差异的万能 Scene API |
| 存储     | Port + 多 Adapter                | 本地、云端、服务端数据库职责不同                 |
| 后端     | 模块化服务优先                   | 只有独立伸缩/隔离需求成立才拆服务                |
| 内容     | Schema 驱动、版本化              | 内容包与程序包独立版本                           |
| 升级     | SemVer + 迁移 + 示例游戏契约测试 | 不允许“升级依赖后祈祷能运行”                     |

## 27.4 不能做的“灵活性”

灵活不等于所有东西都可以随时动态替换。以下做法禁止作为默认设计：

- 不提供没有类型约束的全局 `register(name, any)` 万能注册中心。
- 不允许模块在运行中任意改变其他模块的依赖关系。
- 不允许通过字符串反射或 `eval` 执行玩法逻辑。
- 不允许为每一个小功能创建独立 npm 包。
- 不允许为“未来可能用到”先实现完整 ECS、Rollback、微服务或插件市场。
- 不允许把 Phaser、PixiJS、Three.js 的所有 API
  强行统一为一个最低公分母，导致适配层失去引擎能力。

灵活性的来源应是**稳定契约 + 明确扩展点 + 多种经过验证的
Profile**，而不是无限动态化。

# 28. 能力模块系统、Manifest、依赖解析与生命周期

本章将 V1.0 的模块接口提升为可以直接实施的装配规范。

## 28.1 模块分类

| 类型              | 示例                                              | 默认是否启用 | 能否被游戏替换                 |
|-------------------|---------------------------------------------------|--------------|--------------------------------|
| Kernel Module     | module host、resource scope、logger port          | 必须         | 只能通过兼容版本升级           |
| Runtime Module    | Phaser、Three.js、Browser、Worker                 | Profile 选择 | 可以                           |
| Capability Module | simulation、ECS、persistence、audio               | 按 Profile   | 可以替换 Adapter               |
| Domain Module     | combat、inventory、quest、economy                 | 游戏选择     | 游戏可覆盖策略，不可偷偷改契约 |
| Platform Module   | account、leaderboard、ads、payment                | 可选         | 可以选择不同 Provider          |
| Tooling Module    | asset pipeline、level validator、replay inspector | 开发期/CI    | 可以替换工具实现               |

## 28.2 Module Manifest 契约

每个模块必须声明稳定
ID、版本、依赖、提供能力、可选依赖、冲突能力、生命周期和配置 Schema。

``` ts
export type ModuleId = string & { readonly __brand: 'ModuleId' };
export type CapabilityId = string & { readonly __brand: 'CapabilityId' };

export interface ModuleManifest<TConfig = unknown> {
  readonly id: ModuleId;
  readonly version: string;
  readonly apiVersion: string;
  readonly kind: 'kernel' | 'runtime' | 'capability' | 'domain' | 'platform' | 'tooling';
  readonly requires?: readonly ModuleRequirement[];
  readonly provides?: readonly CapabilityId[];
  readonly optional?: readonly ModuleRequirement[];
  readonly conflicts?: readonly ModuleId[];
  readonly configSchema?: Schema<TConfig>;
  readonly lifecycle: {
    readonly startup: 'eager' | 'on-demand';
    readonly shutdownPriority?: number;
  };
}

export interface ModuleRequirement {
  readonly id: ModuleId;
  readonly range: string;
}

export interface GameModule<TConfig = unknown> {
  readonly manifest: ModuleManifest<TConfig>;
  register(context: RegistrationContext<TConfig>): void;
  initialize?(context: ModuleContext<TConfig>): Promise<void> | void;
  start?(context: ModuleContext<TConfig>): Promise<void> | void;
  stop?(reason: StopReason): Promise<void> | void;
  dispose?(): Promise<void> | void;
}
```

`Schema<T>` 是框架内部的验证抽象；具体实现可使用 Zod、Valibot 或其他
Schema Provider，但 Schema 包不能反向依赖具体游戏。框架 P0 可以直接选择
Zod，只有确实需要替换时才抽象 Validator Port。

## 28.3 requires、optional、provides 的语义

- `requires`：缺少、版本不兼容或冲突时，装配必须失败。

- `optional`：能力存在时接入；不存在时模块必须保持可运行，且通过
  capability check 暴露缺失状态。

- `provides`：模块对外提供的能力标识，供组合根选择实现。

- `conflicts`：同一个 Profile
  中不可同时装配的模块，例如两个互斥的权威模拟 Driver。

- `apiVersion`：模块面向的框架契约版本，不等于自身发布版本。

不要仅凭模块名称推断能力；Profile 应显式指定
Provider。若多个模块提供同一能力，必须在配置中选择一个，不能依赖导入顺序决定胜者。

## 28.4 依赖解析流程

``` mermaid
flowchart TD
  A[读取 Game Manifest] --> B[校验 Schema 与版本]
  B --> C[收集显式模块] 
  C --> D[展开 requires] 
  D --> E{依赖是否满足?}
  E -- 否 --> X[失败并报告缺失模块/版本]
  E -- 是 --> F[检查 conflicts 与重复 provides]
  F --> G{依赖图是否有环?}
  G -- 是 --> Y[输出环路路径并失败]
  G -- 否 --> H[拓扑排序]
  H --> I[注册阶段] --> J[初始化阶段] --> K[启动阶段] --> L[Ready]
```

依赖解析必须在启动副作用之前完成。错误报告要指出完整路径，例如
`game -> online-realtime -> transport-ws -> protocol-v2`，而不是只显示“module
not found”。

## 28.5 Module Host 启动和回滚

推荐状态：`discovered -> validated -> registered -> initialized -> started -> ready -> stopping -> disposed`。失败状态为
`failed`，失败原因和已完成步骤保留在诊断记录中。

``` ts
interface ModuleHost {
  resolve(modules: readonly GameModule[]): ResolvedModuleGraph;
  register(graph: ResolvedModuleGraph): void;
  initialize(signal: AbortSignal): Promise<void>;
  start(signal: AbortSignal): Promise<void>;
  stop(reason: StopReason): Promise<ShutdownReport>;
  getCapability<T>(id: CapabilityId): CapabilityResult<T>;
}
```

启动策略：

1.  `resolve`：检查重复 ID、依赖范围、缺失能力、冲突和循环。

2.  `register`：同步注册 Port、Command Handler、System、Content
    Provider；禁止启动定时器和网络。

3.  `initialize`：读取配置、建立内部数据结构；可以做可取消
    I/O，但不能进入 Running。

4.  `start`：按依赖拓扑顺序启动外部资源。

5.  任一模块失败：取消 root AbortSignal；已启动模块按逆序
    stop/dispose；生成 ShutdownReport；禁止半启动游戏继续运行。

6.  `stop`：停止接收新命令、停止模拟、断开网络、保存允许保存的检查点、释放资源。

关闭时设置总超时；超时资源记录为泄漏风险，不得静默吞掉。开发环境可将未释放
scope、listener、worker 作为测试失败。

## 28.6 Scope 与资源所有权

至少提供
AppScope、SessionScope、WorldScope、SceneScope、EntityScope、EffectScope。它们形成父子树：子
Scope 的生命周期不得超过父 Scope。

| 资源                                      | 默认 Owner              | 释放时机           |
|-------------------------------------------|-------------------------|--------------------|
| WebSocket / Room Session                  | SessionScope            | 离开房间/断线终止  |
| World / ECS Store                         | WorldScope              | 退出对局/卸载世界  |
| Phaser Scene、Pixi Container、Three Scene | SceneScope              | Scene 卸载         |
| 纹理引用、音频实例                        | 对应 Bundle/Scene Scope | 最后一个引用释放   |
| Pointer/Keyboard Listener                 | Input Scope             | 输入上下文销毁     |
| Tween / Particle / Floating Text          | EffectScope             | 动画结束或场景退出 |
| Worker                                    | Simulation Scope        | 模拟停止           |

资源清理必须幂等；释放失败不阻止其余资源继续释放。所有异步资源加载必须支持
AbortSignal 或等效取消令牌。

## 28.7 Service Registry 的使用限制

Registry 仅允许出现在 Composition Root、Module Host
和基础设施装配边界。业务类使用 constructor injection。

``` ts
class WaveDirector {
  constructor(
    private readonly clock: SimulationClock,
    private readonly spawner: EnemySpawner,
    private readonly waveCatalog: WaveCatalog,
  ) {}
}
```

禁止业务代码到处
`container.resolve('enemySpawner')`；禁止运行时通过字符串任意覆盖核心服务。测试中直接注入
FakeClock、FakeSpawner 和 FixtureCatalog。

## 28.8 Feature Detection 与能力缺失

能力可用性必须是显式结果，而不是用 `if (window.someApi)`
散落在业务代码。

``` ts
type CapabilityState<T> =
  | { status: 'available'; value: T }
  | { status: 'unavailable'; reason: 'not-installed' | 'unsupported' | 'permission-denied' }
  | { status: 'degraded'; value: T; limitations: readonly string[] };
```

例如 WebGPU 不可用时可退回 WebGL；Gamepad 不可用不影响键鼠；广告 SDK
被拦截不影响核心游戏。降级路径要在 Profile 中声明并测试。

# 29. 运行模式、模拟权威与 Game Profile 组合规范

V1.1 不再把“2D/3D/多人/单机”当作同一维度的
Profile。一个游戏的运行配置由多个正交维度组合：渲染 Runtime、Simulation
Driver、Authority、Persistence、Network、Platform Capabilities。

## 29.1 六个正交维度

| 维度              | 可选值示例                                                   | 决定什么                   |
|-------------------|--------------------------------------------------------------|----------------------------|
| Renderer          | Phaser、PixiJS、Three.js、Headless                           | 画面和渲染宿主             |
| Simulation Driver | fixed-step、command-step、turn-step、elapsed-settlement      | 规则如何推进               |
| Authority         | local、server-authoritative、deterministic-replica           | 谁对规则结果拥有最终决定权 |
| Persistence       | local-only、cloud-save、server-match、persistent-world       | 状态如何保存               |
| Network           | none、request-response、room-realtime、lockstep、world-shard | 是否及如何通信             |
| Platform          | none、account、leaderboard、ads、payment、analytics          | 是否启用运营能力           |

不能用一个 `isMultiplayer: boolean` 决定全部网络和权威行为。

## 29.2 推荐 Profile

| Profile ID               | Renderer       | Simulation                      | Authority                                   | Network                 | 典型游戏                 |
|--------------------------|----------------|---------------------------------|---------------------------------------------|-------------------------|--------------------------|
| `local-puzzle-2d`        | Phaser/Pixi    | command-step                    | local                                       | none                    | 2048、Block Puzzle、三消 |
| `local-action-2d`        | Phaser         | fixed-step                      | local                                       | none                    | 跑酷、动作、塔防         |
| `local-sim-2d`           | Phaser/Pixi    | fixed-step + offline settlement | local                                       | optional cloud-save     | 放置、工厂经营           |
| `local-3d-physics`       | Three + Rapier | fixed-step                      | local                                       | none                    | 赛车、体育、物理游戏     |
| `online-turn`            | Phaser/DOM     | command-step                    | server-authoritative                        | request-response / room | 卡牌、战棋、棋类         |
| `online-realtime`        | Phaser/Three   | fixed-step                      | server-authoritative                        | room-realtime           | IO、竞技、射击           |
| `deterministic-lockstep` | 任意           | fixed-step deterministic        | deterministic-replica + server coordination | lockstep                | RTS、部分策略游戏        |
| `persistent-world`       | Phaser/Three   | server tick + scheduled jobs    | server-authoritative                        | world-shard             | MMORPG、持久世界         |

Profile 是经过验证的装配配方，不是不可修改的继承类。游戏可以继承一个
Profile 后显式覆盖配置，但必须经过兼容校验。

## 29.3 权威模型选择规则

**Local
Authority**：单机规则在客户端执行。适合单机益智、离线模拟。涉及排行榜或奖励时，服务端必须重新验证成绩或限制可信等级，不能把客户端上报分数当作真实支付凭证。

**Server
Authority（多人竞技默认）**：客户端发送输入/命令，服务器校验并推进权威状态，客户端插值、预测和呈现。适合有竞争、公平性、付费权益、经济资产的游戏。

**Deterministic Replica /
Lockstep（特定优化）**：各客户端用相同输入、相同种子和确定性规则复现状态；服务器协调输入顺序、回合或快照。适合输入带宽小、规则可严格确定、容忍输入等待的
RTS/策略类游戏。它不天然防作弊，也不适合所有实时动作游戏。

**Hybrid**：客户端本地预测，服务器权威裁决；需要明确哪些字段可预测、哪些事件只能由服务器确认。

## 29.4 Simulation Port

``` ts
interface SimulationDriver {
  readonly mode: 'fixed-step' | 'command-step' | 'turn-step' | 'elapsed-settlement';
  start(): Promise<void> | void;
  enqueue(command: GameCommand): EnqueueResult;
  pause(reason: PauseReason): void;
  resume(reason: PauseReason): void;
  step?(count: number): void; // test/replay/headless only or explicit deterministic host
  createSnapshot(): SimulationSnapshot;
  stop(): Promise<void> | void;
}
```

Renderer 不持有 SimulationDriver 的内部状态写权限。Presentation 通过只读
View/Query API 读取状态，玩家操作变成 Command/Intent。

## 29.5 固定步长、渲染帧与时钟分离

- Simulation Clock：规则 tick，固定步长或离散步骤。
- Render Clock：显示帧，可能 30/60/120Hz，允许插值。
- Wall Clock：真实时间，用于离线结算、超时、服务端计划任务。

禁止用 `requestAnimationFrame` 的 delta
直接决定多人服务器权威模拟；禁止把 `Date.now()`
写入需要回放的规则。浏览器切后台后，单机实时游戏应按策略暂停/限速/丢弃渲染积压；放置游戏用离线结算，不补跑数百万
tick。

## 29.6 系统调度器

System
注册声明：`id`、`phase`、`before`、`after`、`requiresComponents`、`writesComponents`、`frequency`、`priority`。启动时拓扑排序并检查冲突。

``` ts
interface SystemDescriptor {
  id: string;
  phase: 'input' | 'commands' | 'pre-physics' | 'physics' | 'post-physics' | 'lifecycle' | 'commit';
  before?: readonly string[];
  after?: readonly string[];
  reads?: readonly ComponentId[];
  writes?: readonly ComponentId[];
  frequency?: 'every-tick' | 'every-n-ticks' | 'when-dirty';
}
```

读写集合用于调试、冲突诊断和未来并行化分析；P0
不自动并行执行系统。系统调度顺序必须稳定且可导出，出现循环依赖时启动失败。

# 30. 命令流水线、领域事件、阶段调度与确定性边界

## 30.1 Command Pipeline

所有玩家输入必须经过明确流水线，UI 不能直接修改领域状态。

``` mermaid
flowchart LR
  A[Input Adapter] --> B[Intent Mapping]
  B --> C[Schema Validation]
  C --> D[Identity / Authority]
  D --> E[Rate Limit / Sequence]
  E --> F[Precondition Check]
  F --> G[Rule Handler]
  G --> H[State Commit]
  H --> I[Domain Events]
  I --> J[Presentation / Persistence / Telemetry]
```

本地游戏可省略 Identity/网络 Rate Limit，但保留
Schema、Precondition、Handler、Commit。服务器端重新构造 actor
身份，绝不信任客户端传来的 userId/role/price/damage。

## 30.2 Command Envelope

``` ts
interface CommandEnvelope<TType extends string, TPayload> {
  readonly type: TType;
  readonly commandId: string;
  readonly matchId: string;
  readonly actorId: string;
  readonly clientSequence?: number;
  readonly requestedTick?: number;
  readonly schemaVersion: number;
  readonly payload: TPayload;
}

interface CommandResult<T> {
  readonly status: 'accepted' | 'rejected';
  readonly code?: string;
  readonly value?: T;
  readonly committedTick?: number;
}
```

`commandId` 用于幂等处理；`clientSequence`
用于检测重复、乱序和重放；`requestedTick`
仅是请求，不是客户端决定的权威时间。

## 30.3 验证与提交必须分开

复杂操作使用 Plan/Validate/Commit：

1.  读取当前状态并生成不可变计划。
2.  检查所有前置条件、成本、目标、权限和容量。
3.  计算最终状态差异。
4.  在单一规则提交边界更新状态。
5.  发布已提交事实事件。

不能先扣金币、再检查格子是否可放置；不能先销毁道具、再发现目标无效。对于服务端数据库事务，多个持久化变更放在同一事务；对于纯内存模拟，使用不可变候选状态或明确的事务缓冲区。

## 30.4 Event Taxonomy

| 事件类别          | 例子                                  | 交付语义                         |
|-------------------|---------------------------------------|----------------------------------|
| Simulation Fact   | EntityDied、WaveCompleted             | 同一模拟提交批次内有序           |
| UI Notification   | ShowDamageNumber、OpenResultPanel     | 可节流、可合并、不可反向修改规则 |
| Integration Event | PurchaseGranted、MatchResultCommitted | 后端至少一次、幂等消费、Outbox   |
| Telemetry Event   | LevelStarted、SessionEnded            | 可采样、允许异步、不能阻塞玩法   |

不要用一个全局 EventBus
处理所有类型。每种事件总线有自己的作用域、可靠性和错误处理策略。

## 30.5 事件处理顺序与递归保护

- 同一 tick 内事件具有稳定序号。

- 规则关键效果通过显式 Effect Pipeline 或 System Scheduler
  执行，不依赖任意订阅者注册顺序。

- UI 监听器异常隔离并记录，不得破坏已提交规则。

- Integration Event 使用 outbox/inbox 或等效幂等机制。

- 设置最大事件深度/批次预算，防止事件 A 触发 B、B 再触发 A 的无限递归。

- 事件只携带不可变数据，不携带
  Entity、Sprite、Scene、数据库连接等对象引用。

## 30.6 PhaseRunner 进阶约束

Phase 应是可序列化状态，不是持有一堆闭包的 Promise 队列。

``` ts
interface PhaseDefinition<TState> {
  readonly id: string;
  enter(state: TState, ctx: PhaseContext): PhaseTransition | void;
  handleCommand?(state: TState, command: GameCommand, ctx: PhaseContext): PhaseTransition | void;
  onTick?(state: TState, ctx: PhaseContext): PhaseTransition | void;
  exit?(state: TState, ctx: PhaseContext): void;
}

interface PhaseSnapshot {
  phaseId: string;
  phaseVersion: number;
  data: JsonValue;
}
```

等待玩家选择时持久化 `phaseId + data + deadline`；不持久化
Promise、回调、运行时对象。动画由 Presentation
根据阶段事件播放；跳过动画不改变结算结果。

## 30.7 随机数和确定性

- 每局保存 `seed`、PRNG 算法 ID、内容版本、规则版本。

- 多个子系统使用派生随机流，例如
  `combatRng`、`lootRng`、`mapRng`，避免某个系统多调用一次随机数导致全局序列偏移。

- 需要确定性时，禁止在规则中直接调用 `Math.random()`、`Date.now()`、网络
  I/O、DOM、未固定排序的 Map/Set 遍历。

- 使用确定性数值函数时必须跨目标运行时做 golden test；不能仅因使用
  TypeScript 就声称跨浏览器完全确定。

- 物理引擎、GPU、浮点数和不同 WASM 构建是否确定，必须单独验证。

# 31. ECS 深化、System Scheduler、空间索引与 World Chunk

## 31.1 ECS 采用门槛

ECS 是处理大量实体与系统组合的工具，不是所有游戏的强制结构。

| 场景             | 推荐模型                           | 理由                               |
|------------------|------------------------------------|------------------------------------|
| 2048、棋盘、三消 | 数组/网格 + 纯规则函数             | 数据规模小、规则清晰               |
| 卡牌、战棋       | Aggregate/Entity + Turn System     | 行为与状态关系明确                 |
| 2D 塔防          | 混合：关卡领域模型 + ECS 敌人/子弹 | 高频实体使用 ECS，关卡规则普通模型 |
| 大量投射物/粒子  | ECS 或专用 SoA Pool                | 连续批处理更有效                   |
| 3D 车辆/角色     | 物理引擎对象 + 业务 Entity 映射    | 避免两套权威物理状态               |
| MMORPG 世界      | ECS/分区实体 + 服务端领域服务      | 实体规模和系统组合复杂             |

P0 实现稳定的 `WorldPort` 和简单 ECS-lite；不要第一天自研 archetype
ECS、并行 scheduler 或编辑器。性能测试证明瓶颈后，再采用成熟库或替换
Storage Adapter。

## 31.2 Entity Identity

EntityRef 必须防止 ID 复用造成旧引用指向新实体：

``` ts
interface EntityRef { readonly index: number; readonly generation: number }
```

网络实体另有 `networkId`；业务角色另有稳定 `playerId`；三者不能混为一个
ID。重建 World 时，旧 EntityRef 全部失效。

## 31.3 Component 规则

- Component 是可序列化数据，不持有 Phaser Sprite、Three Object3D、DOM
  节点、音频实例。

- 组件 Schema 有版本、默认值和迁移。

- 组件拆分以独立读写、生命周期或复用语义为依据，不能为了“细粒度”拆成过多无意义字段组件。

- 组件的结构变更在系统阶段边界提交，避免 query 迭代中途改变 archetype。

- 网络复制、存档和渲染需要不同的组件视图，不要将所有组件都暴露给客户端。

## 31.4 System Scheduler 约束

系统注册阶段生成稳定执行计划；运行期不允许每帧反复做依赖排序。系统必须声明：

- phase / priority / before / after；
- 读写组件集合；
- 运行频率；
- 是否允许在无可见玩家时降频；
- 是否权威执行（client/server/both）；
- 是否可重放。

P1 可增加 read/write 冲突诊断和 query cache。自动并行执行属于
P2，只有无数据竞争、明确确定性语义和基准收益时才启用。

## 31.5 数据布局演进

从易维护到高性能分级演进：

1.  P0：普通对象、Map、数组，优先可读性。
2.  P1：缓存查询、TypedArray、SoA、批量更新，针对热点系统。
3.  P2：Archetype、WASM、Worker 分区、共享内存（需跨域隔离配置），只在
    profiling 证明必要时。

公开 API 不暴露内部数组偏移、内存页布局或具体 ECS 库类型。

## 31.6 World Chunk 与区域加载

地图/世界采用静态内容与动态状态分离：

- Static Chunk：地形、固定装饰、基础碰撞、区域定义，按内容版本缓存。

- Dynamic Chunk
  State：被采集资源、门、任务变化、玩家建筑等，独立持久化。

- Client Render Chunk：仅包含当前可见表现数据，不等同于服务器权威区块。

- Simulation Active Region：当前需要更新的实体区域。

- Interest Region：服务器向某个客户端复制的区域范围。

Chunk Key 必须稳定；内容 Manifest 包含
`worldId`、`mapVersion`、`chunkId`、hash、bounds、dependencies。更新地图时按版本清理旧缓存，不允许新旧
chunk 混用。

## 31.7 空间索引

| 索引                    | 适用场景                  | 注意事项                     |
|-------------------------|---------------------------|------------------------------|
| Uniform Grid            | 2D 大量近邻查询、塔防、IO | 网格尺寸要基准测试           |
| Quadtree                | 2D 分布密度差异大         | 动态插入/删除成本需测量      |
| Spatial Hash            | 动态物体、碰撞候选集      | 哈希冲突要正确处理           |
| BVH / Engine Broadphase | 3D 碰撞与复杂几何         | 优先复用物理引擎，不重复维护 |

碰撞权威只允许一个系统持有。渲染剔除和网络 Interest Management
可以有各自索引，但必须明确用途和数据源。

# 32. 多人网络模型、协议、预测、重连与反作弊边界

## 32.1 网络模型决策矩阵

| 模型                          | 服务端职责                  | 客户端职责           | 适合                 | 主要风险               |
|-------------------------------|-----------------------------|----------------------|----------------------|------------------------|
| Request/Response              | 校验命令、返回结果          | 提交动作、呈现结果   | 棋类、回合、异步游戏 | 请求重复、冲突         |
| Server Authoritative Realtime | 固定 tick、碰撞、伤害、结算 | 输入采样、预测、插值 | 竞技 IO、动作、赛车  | 服务端成本、延迟       |
| Deterministic Lockstep        | 排序/转发输入、校验/快照    | 确定性复现模拟       | RTS、部分策略        | 漂移、作弊、慢玩家拖累 |
| Relay/P2P                     | 房间与信令，视项目而定      | 对等通信             | 小规模协作实验       | NAT、作弊、隐私、断线  |

商业竞技产品默认 Server Authoritative。P2P 不作为默认生产方案。

## 32.2 Transport 与 Protocol 分离

``` ts
interface RealtimeTransport {
  connect(url: string, options: ConnectOptions, signal: AbortSignal): Promise<void>;
  send(message: Uint8Array | string): SendResult;
  subscribe(handler: (message: Uint8Array | string) => void): Disposable;
  close(code?: number, reason?: string): Promise<void>;
  readonly state: ConnectionState;
}

interface ProtocolCodec<TMessage> {
  encode(message: TMessage): Uint8Array;
  decode(bytes: Uint8Array): DecodeResult<TMessage>;
}
```

WebSocket、WebTransport、Colyseus 等只实现 Transport/Room Adapter；协议
schema 不依赖具体连接库。二进制编码必须有 JSON 调试表示和版本兼容测试。

## 32.3 消息 Envelope

``` ts
interface WireEnvelope<TType extends string, TPayload> {
  protocolVersion: number;
  messageType: TType;
  sessionId: string;
  sequence: number;
  ack?: number;
  sentAtServerMs?: number;
  payload: TPayload;
}
```

生产消息需要最大长度、速率限制、Schema
验证、未知版本处理和错误码。不得让任意 JSON
直接进入模拟核心。高频位置更新可采用压缩二进制，但协议语义仍有版本化
Schema。

## 32.4 Server Authoritative Tick

服务端每 tick：接收输入队列 → 验证会话和 sequence → 进行速率限制 →
规则校验 → 执行模拟 → 产生权威状态/事件 → 按兴趣区域生成快照或 delta →
推送客户端。

服务器不能因为客户端要求暂停就暂停整局；单个玩家离线按游戏规则处理。服务器
tick
过载时应告警、降低非关键任务频率、限制房间创建或迁移/结束对局，不得静默跳过会影响公平性的
tick。

## 32.5 Snapshot、Delta 与兴趣管理

- Snapshot：某时刻的权威状态，支持首次加入、重连、纠偏。
- Delta：相对已确认版本的变化，带 `baseSnapshotId` 或 revision。
- Interest Management：只复制玩家附近、可见、相关或具有权限的数据。
- Full Resync：当客户端 revision 过旧、delta
  丢失或版本不兼容时重新快照。

发送 delta 时必须标记基线；客户端不能将基线不匹配的 delta
应用到错误状态。对高频状态使用插值缓冲；对离散事件（得分、购买、胜负）使用可靠语义。

## 32.6 Prediction 与 Reconciliation

客户端只预测允许预测的局部动作，例如本地角色移动；收到服务器确认后对比
input sequence
和权威状态，重放未确认输入或平滑纠正。伤害、命中、金币、掉落、排行榜、购买等不由客户端预测为最终事实。

Rollback/rewind
是高复杂度能力，必须明确快照频率、输入窗口、物理确定性、状态大小和最大回滚帧数；没有经过专项验证不得启用。

## 32.7 重连和房间恢复

连接状态：`connecting -> authenticated -> joined -> active -> degraded -> reconnecting -> resyncing -> active / terminated`。

- 重连使用指数退避 + jitter，设置最大等待时间。

- 每次重连使用新的短期凭证或恢复令牌；服务端验证会话所有权。

- 客户端带最后确认 revision/sequence；服务器决定补发 delta 还是全量
  snapshot。

- 房间有 idle timeout、disconnect grace period、owner/host 迁移策略。

- 断线期间客户端 UI
  明确标识“本地预测/等待服务器”，不能假装动作已经提交。

## 32.8 反作弊边界

反作弊必须是分层策略，不是客户端混淆代码：

1.  服务端权威校验：位置、速度、技能冷却、库存、货币、伤害和结算。
2.  协议防护：鉴权、Schema、大小限制、频率限制、序列号、重放防护。
3.  经济防护：幂等键、服务端账本、奖励唯一性、异常速率检测。
4.  行为检测：异常移动、精准度、重复模式、设备/会话风险信号；只作为风险评分，不应仅凭单一指标自动封禁。
5.  回放审计：保存关键命令、权威结果和内容版本。

客户端存档加密、代码混淆不能作为可信防作弊方案。

## 32.9 分区和房间扩容

P1 使用房间实例化：每个房间有独立 tick、容量、资源和生命周期。P2 才引入
Hub/Matchmaker 调度多个 Game Server、World Shard、迁移和跨区。

容量以真实压测确定：每房间实体数、每 tick
CPU、快照字节数、连接数、GC、网络带宽、尾延迟。禁止仅凭“Node
能支持多少连接”估算玩家容量。

# 33. 资源 Bundle、场景栈、资产管线与内容版本

## 33.1 资源系统必须有清晰的所有权模型

资源管理不是简单 `load(url)`。它需要
Manifest、Bundle、Dependency、Reference、Cancellation、Progress、Cache、Release。

``` ts
interface AssetDescriptor {
  id: string;
  type: 'texture' | 'audio' | 'font' | 'model' | 'tilemap' | 'data';
  url: string;
  hash: string;
  sizeBytes?: number;
  dependencies?: readonly string[];
}

interface AssetBundle {
  id: string;
  version: string;
  assets: readonly string[];
}

interface AssetLease<T> {
  readonly value: T;
  release(): void;
}
```

`acquireBundle` 返回 Lease；Bundle 的最后一个 Lease
释放后可卸载可卸载资源。缓存是否保留由策略决定，但逻辑引用计数归零必须可观测。重复加载相同资源应去重；取消加载不允许晚到资源写入已销毁
Scene。

## 33.2 Bundle 划分策略

建议按用户旅程和场景拆分：

- `boot`: 最小 logo、字体、加载界面。
- `menu`: 首页、按钮、背景、菜单音效。
- `level.common`: 通用玩法资源。
- `level.<id>`: 关卡专属地图和素材。
- `character.<id>`: 角色模型、骨骼、动画。
- `result`: 结算页资源。

不能把所有素材塞进首包；也不能把每个小图标都拆成独立 HTTP 请求。使用
AssetPack/Atlas、压缩纹理和 CDN，具体格式按浏览器兼容矩阵选择。

## 33.3 场景栈与弹窗栈

屏幕导航和弹窗是两种不同的栈：

- Screen Stack：主页面切换，如 Boot → Menu → Gameplay → Result。
- Popup Stack：暂停、设置、确认、奖励等覆盖层。
- HUD Layer：长期附着于 Gameplay 的状态视图。
- Overlay Layer：加载、网络断开、错误、教程遮罩。

弹窗不能默认销毁底层游戏状态。Pause Popup 是否暂停 Simulation
由策略决定；设置弹窗可能只暂停输入，联机游戏不暂停服务器。

## 33.4 场景切换事务

1.  生成 navigation token。
2.  预载目标 Bundle。
3.  创建候选 Scene Scope。
4.  初始化视图和 ViewBinding。
5.  校验 token 仍是最新请求。
6.  原子切换当前 Scene。
7.  释放旧 Scene Scope 和旧 Bundle Lease。

如果第 2–4
步失败，保留旧场景并展示可恢复错误；禁止先清空当前页面再开始加载下一页。

## 33.5 资产构建管线

``` mermaid
flowchart LR
  A[Source Assets] --> B[Validate Names / License / Metadata]
  B --> C[Optimize / Atlas / Compress]
  C --> D[Generate Manifest + Hash]
  D --> E[Build Content Pack]
  E --> F[Upload CDN]
  F --> G[Publish Manifest]
  G --> H[Runtime Verify + Cache]
```

资源构建必须产出：文件
hash、版本、尺寸、格式、依赖、许可证/归属记录、源文件引用。CDN
资源使用内容 hash 或版本化路径；Manifest
最后发布，避免用户读到尚未上传完整的资源。

## 33.6 内容定义与代码分离

内容定义包括关卡、角色、敌人、道具、技能、波次、平衡参数、文本、掉落表。规则实现由受信任
TypeScript 代码执行；JSON/YAML 内容只声明数据，不执行任意脚本。

``` ts
interface ContentPackManifest {
  gameId: string;
  contentVersion: string;
  minFrameworkApi: string;
  schemaVersion: number;
  rulesVersion: string;
  assetManifestHash: string;
  packs: readonly { id: string; hash: string; required: boolean }[];
}
```

构建时校验引用完整、ID 唯一、数值范围合法、依赖无环、语言 key
完整。开发环境可热重载内容；生产环境只接受签名/可信发布流程生成的
Manifest，不在正式对局中随意替换规则数据。

## 33.7 内容编辑器边界

P0 提供 Schema、CLI、JSON/TS 类型、基础预览。P1 可接
Tiled、LDtk、Spine、Blender 导出。P2
才建设自有关卡编辑器。编辑器输出标准 Content
Pack，不直接写游戏运行时内存。

# 34. 存档、迁移、云同步、回放与离线结算

## 34.1 持久化数据分层

| 数据                       | Owner             | 存储                   | 一致性要求         |
|----------------------------|-------------------|------------------------|--------------------|
| User Settings              | 客户端设置服务    | IndexedDB/localStorage | 最终一致，可重置   |
| Single-player Save         | Game Save Adapter | IndexedDB              | 原子写入、版本迁移 |
| Match Snapshot             | 服务端对局服务    | PostgreSQL/对象存储    | 服务端权威、可恢复 |
| Replay Log                 | Replay Service    | 压缩文件/对象存储      | 内容和规则版本固定 |
| Player Profile             | Platform API      | PostgreSQL             | 服务端权威         |
| Purchase / Currency Ledger | Commerce Service  | PostgreSQL             | 事务、幂等、审计   |

## 34.2 Save Envelope

``` ts
interface SaveEnvelope<T> {
  format: 'wgs-save';
  formatVersion: number;
  gameId: string;
  gameVersion: string;
  saveSchemaVersion: number;
  contentVersion: string;
  rulesVersion: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
  checksum: string;
  payload: T;
}
```

checksum
用于检测损坏，不代表可信性。客户端存档可以被用户修改；在线奖励和付费权益不能只依赖客户端
Save。

## 34.3 原子保存

IndexedDB 使用事务写入新 revision；完成校验后再更新 active
pointer。保留最近若干
checkpoint，写入失败不覆盖上一份有效存档。大文件和回放使用独立 Object
Store/文件策略，不将所有数据塞入 localStorage。

## 34.4 Schema Migration

迁移必须是有序、可测试的纯函数：

``` ts
type SaveMigration = (input: unknown) => MigrationResult;
interface MigrationDescriptor {
  from: number;
  to: number;
  id: string;
  migrate: SaveMigration;
}
```

- 只允许 `to = from + 1` 或有明确迁移图的连续路径。
- 每个历史 schema 有真实 fixture。
- 迁移后通过最新 Schema 验证。
- 迁移失败保留原始 Save，进入恢复流程，不直接清空。
- 不支持降级写回旧 schema；旧客户端打开新存档时明确提示兼容策略。

## 34.5 云同步冲突

不要对整个游戏存档做简单的“最后写入胜出”。按数据语义分类：

- Settings：字段级 last-write-wins 可接受。
- 关卡进度：单调解锁可使用合并策略，但必须防止伪造奖励。
- 单机进度：以 revision 和设备时间戳提示冲突，允许用户选择/备份。
- 竞技记录：服务端权威，不做客户端冲突合并。
- 货币/付费权益：账本事件，不允许覆盖余额字段。

## 34.6 Replay Log

回放记录包含：gameId、matchId、rulesVersion、contentVersion、seed、PRNG
ID、起始 snapshot、命令序列、关键 checkpoint、最终状态 hash。

- Replay 不保存动画帧作为唯一真相。
- 事件日志用于诊断，命令日志用于重建规则状态；两者不可混为一谈。
- 内容版本缺失或不兼容时，不得用当前内容伪装重播旧局。
- 对确定性 Profile，定期比较状态 hash；不一致时记录首次偏离 tick。
- 对非确定性物理游戏，可记录服务器权威状态快照和关键事件，而非承诺逐位复现。

## 34.7 离线结算

放置游戏采用 elapsed-time settlement：保存
`lastSettledAt`、生产速率所需状态、最大离线时长、结算版本。恢复时按受限真实时间计算差值并一次提交。服务器端在线经济使用服务器时间；客户端系统时间不能作为可信奖励依据。

# 35. 平台服务、商业化插件与跨游戏隔离

## 35.1 Game Core 与 Platform Boundary

游戏规则只依赖抽象能力，不直接导入 Stripe、Google Play、广告 SDK、分析
SDK、账号供应商。平台服务负责身份、订单、权益、排行榜、广告请求和遥测。

``` ts
interface AccountPort {
  getSession(signal?: AbortSignal): Promise<AccountSession | null>;
  signIn(method: SignInMethod): Promise<AccountSession>;
  signOut(): Promise<void>;
}
interface EntitlementPort {
  listEntitlements(gameId: string): Promise<readonly Entitlement[]>;
  refresh(signal?: AbortSignal): Promise<void>;
}
interface LeaderboardPort {
  submit(input: ScoreSubmission): Promise<SubmissionResult>;
  getTop(query: LeaderboardQuery): Promise<LeaderboardPage>
}
```

接口示意；真正实现需要明确认证、重试、幂等、超时和错误码。

## 35.2 多游戏隔离

每个游戏至少拥有独立 `gameId`、配置、内容版本、排行榜命名空间、存档
namespace、广告 placement、支付商品目录和数据保留策略。

跨游戏共用用户账号不意味着共用：金币、道具、关卡、排行榜、订单商品或反作弊分数。跨游戏权益必须通过显式产品规则授权。

## 35.3 支付与权益

- 订单在服务端创建，客户端只拿支付会话。
- 支付 Provider 回调由服务端验签并幂等处理。
- 订单状态和权益授予在同一事务或 Outbox 流程保证最终一致。
- 游戏内消费记录与真实货币订单分开。
- 客户端恢复购买是查询服务端权益，不是自行加道具。

## 35.4 广告

广告 SDK 不直接决定核心规则。Rewarded Ad 的流程为：申请 placement →
平台返回可用状态 → 展示 → 服务端/可信 Provider 验证回调 →
发放唯一奖励。关闭、加载失败、无广告填充均不得让游戏卡死。

## 35.5 运营配置与远程开关

远程配置必须有
schema、默认值、版本、有效期、灰度范围和回滚策略。配置只能调整允许远程修改的内容；不能任意下载和执行代码。付费、概率、奖励、竞技平衡参数变更应保留审计记录和生效版本。

# 36. 错误模型、可观测性、调试和测试策略

## 36.1 错误分类

| 类别                       | 例子                   | 处理方式                         |
|----------------------------|------------------------|----------------------------------|
| User/Rule Rejection        | 余额不足、目标不可达   | Result + 稳定业务码，不抛异常    |
| Recoverable Infrastructure | CDN 超时、断线         | 有限重试、降级、可恢复 UI        |
| Content/Schema Error       | 关卡引用缺失、配置越界 | 开发/CI 阻断，生产安全失败       |
| Programmer Invariant       | 不可能的状态、空引用   | 报错、捕获上下文、停止受影响实例 |
| Security Violation         | 非法权限、重复购买回调 | 拒绝、审计、风险信号             |

跨边界错误要转换为稳定错误类型；不能把数据库原始错误、网络堆栈或 token
返回客户端。

## 36.2 统一 Result 类型

``` ts
type Result<T, E> =
  | { ok: true; value: T }
  | { ok: false; error: E };

interface AppError {
  code: string;
  category: 'validation' | 'conflict' | 'unavailable' | 'unauthorized' | 'internal';
  retryable: boolean;
  correlationId?: string;
  details?: Readonly<Record<string, string | number | boolean>>;
}
```

不要把所有函数都包成 Result；对程序员错误仍使用异常。Result
用于可预期业务拒绝和外部边界失败。

## 36.3 结构化日志

统一字段：`timestamp`、`level`、`gameId`、`sessionId`、`matchId`、`moduleId`、`correlationId`、`event`、`durationMs`、`errorCode`。

禁止记录 access
token、支付凭证、完整个人资料、原始聊天隐私内容。开发日志可提高详细程度，生产日志应采样并有保留期限。

## 36.4 游戏可观测性指标

| 范畴       | 指标                                               | 用途               |
|------------|----------------------------------------------------|--------------------|
| Frame      | FPS、frame time p50/p95、long task                 | 画面流畅度         |
| Simulation | tick duration、tick lag、dropped render time       | 模拟是否跟得上     |
| Memory     | JS heap、GPU resource estimate、asset cache        | 内存泄漏和资源压力 |
| Network    | RTT、jitter、packet loss estimate、reconnect count | 联机质量           |
| Content    | bundle load time、failure、cache hit               | 首屏和关卡加载     |
| Product    | session、level funnel、retention events            | 运营和产品分析     |

性能采集必须有采样、聚合和用户隐私策略。不要每帧发送遥测请求。

## 36.5 Debug Overlay

开发模式可查看：当前 Profile、模块图、Scene Stack、Popup
Stack、FPS、帧时间、模拟 tick、Entity 数、System 耗时、资源引用、Bundle
状态、存档 revision、网络
RTT、最近错误。生产模式默认关闭或通过受控权限开启。

## 36.6 测试金字塔

| 层           | 测什么                             | 必须覆盖的风险 |
|--------------|------------------------------------|----------------|
| Unit         | 规则函数、命令、迁移、配置 Schema  | 规则正确性     |
| Property     | 随机输入、不变量、边界             | 隐藏边界 bug   |
| Determinism  | seed + command replay              | 状态复现       |
| Contract     | Port、Protocol、Module Manifest    | 模块兼容       |
| Architecture | import boundary、循环依赖          | 结构腐化       |
| Integration  | IndexedDB、Asset Loader、Room、API | 真实适配器协作 |
| E2E          | 首屏、开始、暂停、胜负、存档恢复   | 用户闭环       |
| Load/Soak    | 房间人数、长时间运行、资源释放     | 容量与泄漏     |

## 36.7 必须自动化的架构测试

- Kernel 不得导入 Phaser、PixiJS、Three.js、React、Node
  专属模块或浏览器全局。

- Simulation 不得导入 UI、网络传输、存储 Adapter。

- Domain Modules 不得导入 Game App 私有路径。

- Browser bundle 不得包含 server-only 包、数据库 Driver、支付私钥。

- 所有 Module Manifest 的依赖必须可解析且无环。

- 所有注册的 System 必须有稳定执行顺序。

- 所有 Asset Bundle 引用必须存在且 hash 完整。

- 所有历史 Save Fixture 必须能迁移到当前版本。

## 36.8 性能和稳定性测试

每种 Profile 建立自己的 benchmark 场景：

- Puzzle：连续操作、连锁、撤销、存档。
- Tower Defense：最大敌人波次、投射物、寻路、效果叠加。
- Idle Simulation：长时间离线结算、巨大数值、保存加载。
- 3D Physics：车辆/角色数量、碰撞体数量、资源加载。
- Multiplayer：房间人数、输入速率、断线重连、快照大小。

建立基线并比较
commit；先定位热路径，再优化。对象池、TypedArray、WASM、Worker
不是默认答案。

# 37. 包边界、公共 API、插件兼容与框架升级治理

## 37.1 包边界优化：按稳定性和变更原因拆包

V1.0 目录是目标态能力清单，不要求每个目录第一天都成为独立包。V1.1
推荐按“独立版本/依赖/团队所有权/运行环境”决定是否拆包。

P0 可先采用以下较少的包：

``` text
packages/
├── contracts/          # IDs、Result、Clock/Logger/Storage Ports、公共 Schema
├── kernel/             # Module Host、Scope、DI、Lifecycle
├── simulation/         # clock、command pipeline、scheduler、rng、snapshot
├── content/            # content schema、manifest、validator、loader port
├── persistence/        # save envelope、migration、storage port
├── runtime-phaser/     # Phaser adapter
├── web-platform/       # browser input/audio/viewport/visibility adapters
├── observability/      # logger、metrics、diagnostics
└── testkit/            # fake clock、fixture、fake transport、assertions

modules/
├── world/              # 需要实体系统的游戏才装配
├── board/              # 棋盘/格子玩法
├── combat/             # 战斗能力
├── inventory/          # 背包能力
├── progression/        # 成长能力
└── networking/         # 联机能力

apps/
templates/
games/
tools/
```

当 `runtime-three`、`runtime-pixi`、`adapter-colyseus`、`platform-sdk`
有真实消费者和独立依赖时再拆成独立包。这样可以避免大量空包和过早发布。

## 37.2 依赖规则矩阵

| 层                     | 可以依赖                                                         | 禁止依赖                        |
|------------------------|------------------------------------------------------------------|---------------------------------|
| contracts              | 语言基础、轻量 schema                                            | kernel、runtime、游戏、平台     |
| kernel                 | contracts                                                        | 引擎、业务、浏览器、数据库      |
| simulation             | contracts、kernel 公共 Port                                      | Renderer、UI、Transport、数据库 |
| domain module          | contracts、simulation public API、其他 domain public API（无环） | App、Renderer、平台 SDK         |
| runtime adapter        | contracts、kernel Ports、对应 vendor SDK                         | 具体游戏业务                    |
| infrastructure adapter | contracts、kernel Ports、浏览器/Node/存储 SDK                    | 具体玩法规则                    |
| game app               | 所选模块、适配器、内容                                           | 其他游戏私有源码                |
| composition root       | 当前 Profile 需要的所有公开 API                                  | 被下层反向依赖                  |

## 37.3 Public API 规则

- 每个包只通过 `package.json exports` 暴露公开入口。
- `internal/`、`testing/`、`experimental/` 默认不属于稳定 API。
- 不暴露第三方引擎对象作为核心契约；Adapter 包可以暴露专属扩展 API。
- 公开接口使用只读数据、稳定 ID 和 Schema；避免暴露可变内部集合。
- API 删除/改名必须走 deprecation window、迁移指南和 Changeset。

## 37.4 版本分层

必须分别管理：

- Framework Package Version：公共包 SemVer。
- Framework API Version：模块接口兼容级别。
- Game Version：游戏产品版本。
- Content Version：关卡/平衡/资源内容版本。
- Save Schema Version：存档格式版本。
- Network Protocol Version：客户端和服务端消息版本。
- Replay Rules Version：回放所需规则版本。

这些版本不能共用一个 `version` 字段。

## 37.5 兼容性策略

| 变更                        | 版本规则                                     |
|-----------------------------|----------------------------------------------|
| 修复不改变公开语义的 bug    | Patch                                        |
| 新增可选 API/能力           | Minor                                        |
| 删除/改名公开 API、改变语义 | Major                                        |
| 存档 Schema 变化            | Save Schema + Migration                      |
| 网络字段变化                | Protocol Version + 双向兼容策略              |
| 内容字段变化                | Content Schema + Content Migration/Validator |

公共包发布前运行：typecheck、lint、unit、contract、architecture、template
build、demo E2E、历史 fixture migration。

## 37.6 Adapter 替换的兼容条件

一个 Adapter 可以替换另一个 Adapter，前提是满足相同 Port
的语义契约，不仅是方法签名相同。

例如 Storage Adapter 必须遵守：原子写入语义、revision
规则、错误码、取消行为、容量限制说明。测试套件应可对
IndexedDB、MemoryStorage、CloudStorage 运行同一组 Contract Tests。

## 37.7 插件扩展点

允许扩展点：

- 注册新的 Command Handler、System、Phase、Effect Handler。
- 提供 Asset Provider、Storage Adapter、Transport Adapter。
- 注入计分策略、伤害公式、寻路策略、AI 策略。
- 注册新的 Content Schema/Validator。
- 提供调试面板、编辑器导入器和构建任务。

禁止扩展点：

- 绕过 Command Pipeline 直接改权威状态。
- 替换其他模块私有对象。
- 未经声明访问数据库、支付密钥或用户凭证。
- 任意执行远程下载的 JS。

# 38. 实施路线、验收矩阵和双游戏复用验证

## 38.1 实施策略：先可运行，再抽象，再扩展

不建议先用数月实现完整框架再开始游戏。采用“基础设施最小闭环 +
第一款游戏验证 + 第二款不同类型游戏验证 + 抽象稳定能力”的路线。

## 38.2 Milestone 0：仓库与工程门禁

交付：pnpm workspace、TypeScript
strict、ESLint/Biome（二选一为主）、Prettier（如有需要）、Vitest、Playwright、Changesets、GitHub
Actions、依赖边界检查、统一脚本。

验收：干净 clone 后一条命令安装；`typecheck/lint/test/build`
全部通过；CI 可阻断循环依赖和跨层导入；不允许提交未使用的空包。

## 38.3 Milestone 1：Kernel + Module Host

交付：Result、IDs、Logger Port、Clock Port、ResourceScope、Module
Manifest、Dependency Resolver、Module Host、Startup Rollback。

验收：

- 缺失依赖、版本不兼容、冲突、循环依赖均有可读错误。
- 模块按拓扑顺序启动、逆序关闭。
- 第 N 个模块启动失败时，前 N-1 个已启动模块全部清理。
- dispose 重复调用安全。
- 子 Scope 销毁后不能再发布事件/更新状态。

## 38.4 Milestone 2：Simulation + Command + Content

交付：FixedStepDriver、CommandDispatcher、SeededRandom、SystemScheduler（最小版）、Content
Manifest、Schema Validator。

验收：

- Node 环境无 DOM 执行规则测试。
- 同 seed + 同命令序列输出相同 hash（选定 D1 范围）。
- 非法命令不产生部分状态变更。
- System 顺序稳定，循环依赖启动失败。
- 内容引用缺失在构建时失败。

## 38.5 Milestone 3：Runtime + Web Infrastructure

交付：先 Phaser Adapter、Scene/Popup Navigation、Input Mapping、Asset
Bundle、Audio、Viewport、Browser Visibility。

验收：

- Boot → Menu → Gameplay → Result 完整闭环。

- 场景切换中连续触发导航，不会让旧加载结果覆盖新场景。

- 离开场景后 listener、timer、tween、texture lease、worker
  数量回到基线。

- 资源加载失败有重试和回退页面。

- 移动触控和桌面输入通过 E2E。

## 38.6 Milestone 4：Persistence + Replay + Observability

交付：IndexedDB Save Adapter、Save Migration、Checkpoint、Replay
Recorder、Debug Overlay、结构化日志。

验收：

- 历史 Save Fixture 全部迁移。
- 写入中断不破坏上一份有效存档。
- 同版本确定性回放状态 hash 一致。
- 崩溃/异常日志可关联 gameId、sessionId、matchId。

## 38.7 Milestone 5：第一款游戏验证（建议 Puzzle / Match-3）

选择原因：单机、低网络复杂度，能验证输入、棋盘、阶段、资源、动画、设置、存档、得分、结算、移动适配。

验收：至少有主菜单、开始、规则、暂停、设置、游戏、结果、重新开始、最佳成绩、存档恢复；玩法逻辑不依赖
Phaser Scene；游戏可以在纯 Node 中测试棋盘规则。

## 38.8 Milestone 6：第二款不同类型游戏验证（建议 Tower Defense 或 Online Arena）

塔防验证 ECS/World/地图/寻路/波次/战斗/对象池/性能；Online Arena 验证
Server
Authority、Protocol、Room、重连、预测和反作弊。两者不应同时作为第一个网络项目。

复用验收：第二款游戏不得修改第一款游戏的代码；不得 fork
公共包私有源码；只通过公开 API、Profile、Adapter、Game Module
完成。若为了第二款游戏需要改
Kernel，必须说明为什么这是通用契约，而不是把业务塞入内核。

## 38.9 P0 / P1 / P2 冻结边界

| 优先级 | 必须建设                                                                                                                                        | 不应提前建设                                      |
|--------|-------------------------------------------------------------------------------------------------------------------------------------------------|---------------------------------------------------|
| P0     | 工程门禁、Kernel、Module Host、Simulation 基础、Command、Content Schema、Phaser Runtime、资源/输入/音频、IndexedDB Save、Testkit、Observability | 自研 ECS 高级存储、Rollback、插件市场、分布式世界 |
| P1     | ECS/World、地图 Chunk、Combat、Inventory、Quest、Replay、Server Authoritative Room、Three/Rapier Adapter                                        | 万人世界、复杂跨区迁移、任意脚本沙箱              |
| P2     | Worker 并行、Interest Management 深化、World Shard、Mod 沙箱、热更新、编辑器、跨区服务                                                          | 未经负载证明的微服务拆分                          |

## 38.10 Definition of Done

一个公共能力只有满足以下条件才算“框架已具备”：

- 有清晰问题、ADR 和公开契约。
- 有最小可运行实现，不是空接口。
- 有生命周期和资源释放策略。
- 有正常、失败、取消、重复调用和边界测试。
- 有 Adapter Contract Test（如适用）。
- 有最小示例和文档。
- 至少被一个真实游戏使用；核心通用能力应由第二款不同类型游戏验证。
- 有性能基线或明确说明尚未测量。
- 有许可证和第三方依赖清单。

# 39. 源码吸收记录、ADR 决策和风险清单

## 39.1 V1.1 源码研究结果映射

| 上游项目                | 本轮进一步核查到的事实/结构                                                                                                                    | 转化到 WGS 的设计                                                                   | 需要避免的误用                                                                         |
|-------------------------|------------------------------------------------------------------------------------------------------------------------------------------------|-------------------------------------------------------------------------------------|----------------------------------------------------------------------------------------|
| OpenFrontIO             | `engine`、`engine-api`、`engine-lib`、`shared`、`zbin` 分层；模拟在 Worker；API 契约与 Layer Boundary Tests；Intent 被服务端按 turn 汇总后执行 | 纯模拟核心、宿主注入地图资源、独立 API Schema、架构边界测试、可回放命令流           | 它的客户端确定性副本是特定 RTS 选择，不代表竞技实时游戏都应客户端权威                  |
| PixiJS Puzzling Potions | `screens`、`popups`、`match3`、`ui`、`utils` 分区；Bundle 资源加载；设置/分数持久化；动画与视觉效果                                            | Screen/Popup 分层、Match3 规则和 Piece View 分离、Asset Bundle、Settings/Stats Port | Figma 素材有明确不可直接复用说明；GSAP 许可需另核查                                    |
| PixiJS Open Games       | 仓库是多个独立游戏集合，不是单一大框架；包含 Bubble Shooter 与 Match-3 示例                                                                    | 用于模板与单款游戏结构学习，不把示例强行拼成通用内核                                | 不把其游戏专属代码当作通用基础设施                                                     |
| Suroi                   | `client/common/server/tests` Workspace；Bun scripts；Biome；独立客户端构建与服务端启动；GPL-3.0                                                | Shared Protocol/Definitions、客户端/服务端分离、压力测试和定义校验                  | GPL-3.0 需要法律与分发场景审查；不要默认可闭源复制                                     |
| Kaetram                 | 地图分 Region/Chunk；静态和动态 Tile 分开；客户端缓存地图；Tiled 导入和 map parser；Hub 将连接分配到不同 server                                | World Chunk、静态内容版本、动态状态、地图构建工具、后期 Hub/Shard                   | 这些能力只在大地图/多人世界需要时启用                                                  |
| Biomes                  | 仓库可见 `ecs/`、`voxeloo/`、`deploy/`、`docs/`、Bazel 和 dependency-cruiser 配置；项目描述使用 TS/React/WASM                                  | 大型世界数据/原生性能模块边界、依赖图和构建治理                                     | 不因目录存在就假设所有游戏需要 ECS/WASM/Bazel；其 Next.js 技术选择不作为本项目前端要求 |
| Lichess                 | 80+ Scala 模块、明确依赖层级；纯棋类逻辑在 scalachess 子模块；异步服务端                                                                       | 规则核心独立、领域模块依赖层级、匹配/赛事/观战作为平台能力                          | 不复制 Scala/Play 技术栈；只吸收模块边界思想                                           |
| Shapez                  | 自研引擎与 YORG.io 3 有历史关系；README 明确指出引擎相对整洁而游戏层部分较 hacky；原仓库为旧 ES5 工具链并迁移到社区维护方向                    | 学习模拟/工厂机制、地图和系统性能；不继承旧工具链                                   | 不把它描述为现代 TypeScript 工程标杆；代码复制和许可证须单独审核                       |
| PokeRogue               | `src/phases` 等阶段化业务组织可作为战斗流程研究入口                                                                                            | PhaseRunner、可序列化阶段状态、规则与动画分离                                       | 需要锁定 commit 并继续读具体 Phase/Queue 源码后，才可认定具体实现细节                  |
| Ancient Beast           | 回合制战棋、单位与能力的玩法结构                                                                                                               | Turn Scheduler、Ability/Effect Pipeline                                             | 作为领域机制参考，不直接复用资产                                                       |

## 39.2 关键 ADR 清单

| ADR     | 决策主题              | 当前建议                            | 需要验证的条件           |
|---------|-----------------------|-------------------------------------|--------------------------|
| ADR-001 | Monorepo 与模块化单体 | pnpm workspace                      | 包边界和 CI 时间         |
| ADR-002 | Kernel 最小职责       | contracts + lifecycle + scope       | 是否出现真实跨应用消费者 |
| ADR-003 | Module Manifest       | 静态注册、依赖 DAG                  | 是否需要运行时动态插件   |
| ADR-004 | 2D Runtime            | Phaser 作为 P0 默认                 | 第一款游戏性能/工作流    |
| ADR-005 | PixiJS                | 独立 Adapter，不做 Phaser 替代别名  | 高表现 2D 游戏是否需要   |
| ADR-006 | 3D Runtime            | Three.js + Rapier                   | 赛车/体育垂直切片        |
| ADR-007 | ECS                   | 可选 World Capability               | 实体数量与性能 Profile   |
| ADR-008 | Simulation Authority  | 单机本地；竞技服务端权威            | 具体玩法和作弊风险       |
| ADR-009 | Determinism           | 按 Profile 选择 D0/D1/D2            | 跨环境 golden tests      |
| ADR-010 | Persistence           | IndexedDB + schema migration        | 存档大小、离线需求       |
| ADR-011 | Content Pipeline      | Schema + Manifest + Asset Bundles   | 内容编辑器使用情况       |
| ADR-012 | Network               | WebSocket/Colyseus Adapter          | 房间规模、延迟、协议负载 |
| ADR-013 | Platform API          | FastAPI 模块化后端优先              | 是否需要独立伸缩         |
| ADR-014 | Plugin Security       | 构建期白名单                        | Mod 市场需求和沙箱成本   |
| ADR-015 | Framework Versioning  | SemVer + Changesets + fixture tests | 外部游戏仓库消费模式     |

## 39.3 尚未完成的源码级审计

V1.1
已根据公开架构文档、README、目录、可见配置和部分关键文件进一步修正架构。但以下工作仍应作为实施阶段的
Research Task，而不是宣称已经完成：

- PokeRogue：锁定 commit，逐个追踪 PhaseQueue、Phase 类、BattleScene
  调度和存档恢复路径。

- OpenFrontIO：追踪 GameRunner、Execution、WorkerClient、Snapshot 和
  LayerBoundary Tests 的完整调用链。

- Suroi：追踪
  PacketStream、UpdatePacket、服务器对象更新、客户端预测与对象序列化。

- Biomes：选择一个 ECS Entity 从 schema、component、server simulation 到
  client render 的完整数据链。

- Shapez：选择一个 factory building/transport system，追踪 tick
  更新、实体创建、保存和 mod 扩展。

- Kaetram：追踪 map parser、region packet、cache invalidation、hub
  server selection 的实现和测试。

- Lichess：从一个 game module 追踪 build.sbt
  依赖、service、controller、round state 和 persistence。

每个审计项必须输出 commit
SHA、文件路径、关键类/函数、调用链、测试文件、许可证核查、WGS 对应
ADR。未完成前只标注“架构参考”，不能标注“源码已复刻”或“已验证”。

## 39.4 风险清单

| 风险         | 表现                     | 防护                            |
|--------------|--------------------------|---------------------------------|
| 框架过度设计 | 空包、空接口、抽象层太多 | 以真实游戏消费者驱动能力进入 P0 |
| 万能 Kernel  | 玩法规则进入核心         | Kernel 只保留稳定生命周期和契约 |
| 过度 ECS 化  | 简单玩法难调试           | ECS 可选，按性能数据采用        |
| 引擎泄漏     | 领域模块直接依赖 Phaser  | Adapter + architecture tests    |
| 过度动态插件 | 难审计、难复现、安全风险 | 构建期白名单、固定版本          |
| 错误网络权威 | 客户端决定胜负/经济      | 竞技服务器权威                  |
| 确定性误判   | 不同浏览器模拟漂移       | D0/D1/D2 分级和实测             |
| 存档破坏     | 升级后旧档无法打开       | fixture + migration + 原档备份  |
| 资源泄漏     | 切场景后纹理/监听器残留  | Scope/Lease + leak tests        |
| 许可证误用   | GPL/AGPL/素材许可不兼容  | SBOM、NOTICE、逐项审查          |
| 过早微服务   | 部署复杂、开发成本高     | 模块化单体优先                  |

## 39.5 公开源码与文档核查入口

以下链接用于后续固定 commit
后的源码级审计。仓库默认分支会变化；正式吸收实现前必须记录 commit
SHA、文件路径、许可证版本和审计日期。

- OpenFrontIO
  架构说明：https://github.com/openfrontio/OpenFrontIO/blob/main/docs/Architecture.md

- OpenFrontIO
  工程约束与关键文件：https://github.com/openfrontio/OpenFrontIO/blob/main/CLAUDE.md

- PokeRogue
  阶段代码目录：https://github.com/pagefaultgames/pokerogue/tree/beta/src/phases

- PixiJS Open Games：https://github.com/pixijs/open-games

- Puzzling Potions
  说明：https://github.com/pixijs/open-games/blob/main/puzzling-potions/README.md

- Suroi 仓库与工作区：https://github.com/HasangerGames/suroi

- Suroi package/workspace
  配置：https://github.com/HasangerGames/suroi/blob/master/package.json

- Kaetram 区域、地图和 Hub 说明：https://github.com/Kaetram/Kaetram-Open

- Biomes 工程目录：https://github.com/ill-inc/biomes-game

- Lichess
  模块结构说明：https://github.com/lichess-org/lila/blob/master/AGENTS.md

- Shapez
  原仓库说明及技术栈限制：https://github.com/tobspr-games/shapez.io

- PixiJS 架构指南：https://pixijs.com/guides/concepts/architecture/

# V1.1 基线结论（历史决策，V1.2 继续沿用）

Web Game Starter
应成为一个**可组合、可替换、可测试、可版本化的游戏应用基础设施框架**，而不是把
Phaser、Three.js、ECS、联网、战斗、支付和所有玩法都塞进一个大包。

真正稳定的内核只有：模块装配、生命周期、资源作用域、基础契约、错误模型和可观测性接口。模拟、World、存档、联网、战斗、地图、平台能力均通过模块选择。渲染和外部设施通过
Adapter 接入。每款游戏由 Profile 和 Composition Root 决定实际启用什么。

第一阶段用 Phaser + 本地模拟 + IndexedDB +
一个完整益智游戏跑通；第二款游戏再验证
ECS/塔防或服务端权威联机。只有在两款不同游戏中被验证的共性能力，才提升为稳定公共
API。

**框架成功的标准不是目录有多大，而是新游戏能否只写自己的规则、内容和体验，同时公共底座可以独立升级且不破坏已发布游戏。**

# 结语

V1.1 将 V1.0
的功能性架构进一步收敛为能力可组合的基础设施设计。文档仍属于设计规格；实际成熟度以代码实现、CI、两款不同类型游戏的复用验证和性能测试结果为准。

框架建设的衡量标准不是目录数量或设计模式数量，而是每个公共能力在真实游戏中减少了多少重复工作，是否容易测试、诊断、升级和发布。先让一款小而完整的游戏跑通基础设施，再用中型玩法、多人联机、3D
项目验证模块边界。最终形成共享核心、可选玩法模块、独立模板、平台服务及标准化交付流程。

以上为 V1.1 的历史基线结论。V1.2 的新增工程实施要求、验收与迁移以第
40–64
章为准。尚未进行完整源码审计、实现、编译、性能测试或生产发布，不能把设计规格当成已经可用的框架产品。

------------------------------------------------------------------------

# V1.2 深化：从架构蓝图到可实施的工程契约

> 本部分是 V1.2 新增的工程实施规范。V1.1 第 1–39
> 章继续有效；若与本部分有冲突，以 V1.2 对应章节为准。V1.2
> 不追求增加抽象数量，而是明确默认实现、替换边界、生命周期、失败语义、测试方式和升级规则。

## V1.2 章节导航

- 第 40 章：V1.2 目标、设计原则与决策优先级。
- 第 41 章：基础设施能力矩阵与默认/可选/可替换边界。
- 第 42 章：Module Manifest、依赖解析算法与启动事务。
- 第 43 章：服务注册、依赖注入、Scope 和契约版本。
- 第 44 章：命令执行、事件投递、错误隔离与事务边界。
- 第 45 章：Runtime Host、调度器、帧循环与 Worker 通信。
- 第 46 章：ECS-lite 的默认数据结构、系统调度和升级路径。
- 第 47 章：World/Chunk、地图流式加载和兴趣区域。
- 第 48 章：存档协议、原子写入、迁移、云同步和冲突策略。
- 第 49 章：Replay、Deterministic Test、快照和状态哈希。
- 第 50 章：Asset Pipeline、Bundle、Lease、缓存与资源治理。
- 第 51 章：Content Pipeline、Schema、内容版本和热更新边界。
- 第 52 章：多人网络协议、权威、预测、恢复与反作弊。
- 第 53 章：2D/3D Runtime Adapter 契约与引擎隔离。
- 第 54 章：UI、Screen、Popup、HUD、输入可访问性与视图投影。
- 第 55 章：平台服务、商业化能力和游戏数据隔离。
- 第 56 章：CLI、模板、Profile 和游戏工程生成。
- 第 57 章：配置、环境、密钥、功能开关与远程配置。
- 第 58 章：测试金字塔、契约测试、性能测试和故障注入。
- 第 59 章：CI/CD、版本发布、变更治理和供应链安全。
- 第 60 章：性能预算、运行时健康度和容量验证。
- 第 61 章：插件扩展点、公共 API 和向后兼容策略。
- 第 62 章：三类垂直切片：Puzzle、Tower Defense、Online Arena。
- 第 63 章：V1.1 到 V1.2 的迁移与落地顺序。
- 第 64 章：工程任务清单、验收标准和 Definition of Ready/Done。
- 附录 V1.2-A：核心接口契约。
- 附录 V1.2-B：模块 Manifest 示例。
- 附录 V1.2-C：游戏 Profile 示例。
- 附录 V1.2-D：架构评审清单。
- 附录 V1.2-E：风险、取舍和不做清单。

------------------------------------------------------------------------

# 40. V1.2 目标与架构决策优先级

## 40.1 本版的目标

V1.2 的目标不是把所有能力都实现，而是让工程团队能够明确回答以下问题：

1.  一个能力何时进入 Kernel，何时是可选模块，何时属于单款游戏？
2.  模块如何声明依赖、初始化、失败回滚和释放资源？
3.  运行时如何在浏览器主线程、Worker、Node 服务端之间切换？
4.  规则状态由谁拥有，UI、渲染器和服务端如何读取而不越权修改？
5.  存档、内容、协议和公共包升级后，旧游戏如何继续运行？
6.  新游戏如何通过 CLI 生成可运行项目，而不是得到一堆空目录？
7.  如何通过测试证明基础设施真的可复用，而不是只在文档中声称可复用？

## 40.2 架构决策优先级

出现设计冲突时，按以下优先级决策：

1.  **正确性与数据安全**：不能因为扩展方便而破坏游戏状态、支付、存档或竞技结果。
2.  **明确所有权**：每类状态只有一个权威写入者。
3.  **可测试性**：核心规则必须能在无浏览器环境下测试。
4.  **可诊断性**：错误必须可关联到模块、游戏、会话、对局和资源。
5.  **可替换性**：只对有真实替换价值的外部能力建立 Port/Adapter。
6.  **性能**：热路径优先直接数据访问，不为抽象牺牲帧预算。
7.  **开发效率**：新游戏生成和常见玩法实现要简单。
8.  **未来扩展**：只有存在可信消费者或明确 P1/P2 场景时才新增扩展点。

## 40.3 三类抽象规则

| 类别         | 规则                                        | 示例                                                |
|--------------|---------------------------------------------|-----------------------------------------------------|
| 稳定契约     | 跨多个游戏、变化较少，必须定义公共 API      | `Clock`、`RandomSource`、`SaveStore`、`InputAction` |
| 可替换适配器 | 外部库/平台有更换可能，定义 Port 和 Adapter | Phaser、Three、IndexedDB、Colyseus、支付平台        |
| 游戏内部实现 | 规则只服务于某款游戏，不进入公共框架        | 某款游戏的 Boss AI、特殊连击、独有关卡机制          |

**准入门槛：**
一个模块要成为公共包，至少满足以下任意两项：有两个真实消费者；跨游戏规则确实相同；外部依赖需要隔离；有明确独立测试价值；具有独立版本或发布需求。否则先放在游戏内部。

## 40.4 默认实现与替换实现

框架不能只有抽象接口。每个 P0 能力必须指定一个默认实现和一个可替换边界。

| 能力          | P0 默认                         | 可替换实现                                | 进入替换的触发条件                  |
|---------------|---------------------------------|-------------------------------------------|-------------------------------------|
| 2D Runtime    | Phaser Adapter                  | PixiJS Adapter                            | 渲染需求、性能或工作流不适合 Phaser |
| Simulation    | 主线程 FixedStep/Command Driver | Worker、Node Server Driver                | 主线程预算或权威边界要求            |
| Storage       | IndexedDB Adapter               | Memory、LocalStorage（仅轻量设置）、Cloud | 平台或同步要求                      |
| Asset         | Runtime Bundle Loader           | 自定义 CDN/Addressable Loader             | 内容量、版本、下载策略要求          |
| Input         | Browser Input Adapter           | Gamepad、平台 SDK Adapter                 | 控制设备变化                        |
| Audio         | Web Audio Adapter               | 引擎音频 Adapter                          | 浏览器兼容或空间音频需求            |
| Networking    | WebSocket Port                  | Colyseus、WebTransport（评估后）          | 房间管理、协议或传输需求            |
| Physics       | 无物理默认                      | Rapier Adapter                            | 玩法确实需要刚体/碰撞模拟           |
| Observability | Console/Structured Logger       | Sentry、OTel 等 Adapter                   | 生产诊断需求                        |

不能为了“支持所有可能”预先实现所有
Adapter。接口可以先在使用点定义，出现第二个实现时再提升到稳定公共契约。

------------------------------------------------------------------------

# 41. 基础设施能力矩阵与边界冻结

## 41.1 分层责任表

| 层                | 负责什么                                      | 不负责什么                   | 变化频率 |
|-------------------|-----------------------------------------------|------------------------------|----------|
| Kernel            | 生命周期、Scope、模块契约、结果类型、基础错误 | 游戏规则、引擎 API、账户业务 | 极低     |
| Simulation        | Tick、命令、随机源、系统阶段、状态提交        | DOM、渲染、网络传输          | 低       |
| World             | Entity/Component、空间查询、Chunk             | UI、支付、账户               | 中       |
| Gameplay Modules  | 战斗、技能、任务、背包、回合等可复用规则      | 某款游戏表现和内容           | 中       |
| Runtime Adapters  | Phaser/Pixi/Three/Browser/Node/Worker 适配    | 玩法规则                     | 中       |
| Infrastructure    | 资源、音频、输入、存档、网络、日志            | 具体关卡规则                 | 中       |
| Game Application  | 组合模块、定义玩法、内容、平衡和 UI           | 修改 Kernel 内部实现         | 高       |
| Platform Services | 账户、权益、支付、排行、活动、分析            | 帧级模拟和客户端权威结算     | 中       |
| Tooling           | CLI、构建、校验、资源处理、调试               | 游戏运行时规则               | 中       |

## 41.2 P0/P1/P2 冻结矩阵

| 设施        | P0 必须实现                              | P1 按游戏需要                  | P2 规模化                 |
|-------------|------------------------------------------|--------------------------------|---------------------------|
| Kernel      | ModuleHost、Scope、错误、Logger Port     | 动态能力探测增强               | 受限第三方插件            |
| Simulation  | Clock、Command、Seeded RNG、固定步长     | Rollback、Worker Simulation    | 并行模拟                  |
| World       | 简单棋盘/对象模型                        | ECS-lite、Spatial Index、Chunk | 大世界分区                |
| Content     | Schema、Manifest、引用校验               | 内容编辑工具、热替换           | 在线内容发布平台          |
| Assets      | Bundle、加载、释放、缓存                 | 多 CDN、模型 LOD               | Addressables/远程分发系统 |
| Persistence | IndexedDB、原子写入、迁移                | 云同步、跨设备冲突处理         | 大型世界快照服务          |
| Network     | 先不强制联网；定义 Command/Protocol Port | 权威房间、重连、状态复制       | Shard/跨区                |
| UI          | Screen、Popup、HUD 投影                  | 无障碍增强、复杂导航           | 可视化 UI 编辑器          |
| Platform    | Adapter 契约、Mock                       | 登录、排行榜、云存档、支付     | 跨游戏运营平台            |
| Tooling     | CLI、测试脚手架、配置校验                | 关卡编辑器、回放检查器         | 完整创作工具链            |

## 41.3 禁止进入 Kernel 的内容

以下内容即使很多游戏都会使用，也不自动进入 Kernel：

- `CombatSystem`、`InventorySystem`、`QuestSystem`。
- Phaser Scene、Three Camera、Rapier Body。
- `UserAccount`、`PaymentOrder`、`LeaderboardEntry`。
- 某个游戏的金币、经验、角色、道具定义。
- React Store、Zustand Store、Redux Store。
- HTTP Client、数据库连接池、Redis Client。
- 广告 SDK、支付 SDK、登录 SDK。

Kernel
只定义它真正需要的抽象；游戏模块和平台服务分别拥有自己的领域模型。

------------------------------------------------------------------------

# 42. Module Manifest、依赖解析与启动事务

## 42.1 模块的最小契约

每个模块至少声明：

- `id`：稳定唯一 ID，使用反向域名或组织命名空间。
- `version`：模块自身版本。
- `apiVersion`：所依赖的 WGS 公共契约主版本。
- `requires`：强依赖及版本范围。
- `optional`：可选依赖。
- `provides`：提供的能力标识。
- `conflicts`：互斥能力或模块。
- `lifecycle`：install/start/stop/dispose。
- `profileTags`：适用的 Profile 标签。
- `environment`：browser/client/server/worker/node。
- `order`：仅用于同层稳定排序，不替代依赖关系。

## 42.2 TypeScript Manifest 示例

``` ts
type RuntimeEnvironment = 'browser' | 'worker' | 'node' | 'server';

interface ModuleDependency {
  id: string;
  versionRange: string;
  optional?: boolean;
}

interface ModuleManifest {
  id: string;
  version: string;
  apiVersion: string;
  environment: readonly RuntimeEnvironment[];
  requires?: readonly ModuleDependency[];
  optional?: readonly ModuleDependency[];
  provides?: readonly string[];
  conflicts?: readonly string[];
  profileTags?: readonly string[];
  startupOrder?: number;
}

interface GameModule {
  readonly manifest: ModuleManifest;
  install(ctx: InstallContext): Promise<void>;
  start(ctx: StartContext): Promise<void>;
  stop?(ctx: StopContext): Promise<void>;
  dispose(ctx: DisposeContext): Promise<void>;
}
```

Manifest 是静态声明；模块实现不允许在 `install`
阶段偷偷修改依赖图。所有依赖和能力冲突在执行任何模块代码前完成校验。

## 42.3 依赖解析算法

``` text
1. 收集 Composition Root 提供的模块实例
2. 校验模块 ID 唯一、版本格式、API 主版本
3. 根据当前 Game Profile 过滤不适用模块
4. 校验所有必需依赖都存在且版本范围满足
5. 可选依赖缺失时记录能力降级，不视为错误
6. 校验 conflicts 与重复 provides
7. 构建有向图：dependency -> dependent
8. 使用 Kahn Topological Sort 计算稳定启动序
9. 若剩余入度节点非零，输出完整循环路径
10. 输出不可变 ResolvedModulePlan
```

确定性排序规则：先按依赖拓扑层级，再按 `startupOrder`，最后按 `id`
字典序。不可依赖对象插入顺序或文件系统顺序。

## 42.4 启动事务

``` mermaid
flowchart TD
  A[Resolve Manifest] --> B{Validation passed?}
  B -- No --> X[Return diagnostics]
  B -- Yes --> C[Create root and module scopes]
  C --> D[Install in dependency order]
  D --> E{All installed?}
  E -- No --> R[Rollback installed modules in reverse]
  E -- Yes --> F[Start in dependency order]
  F --> G{All started?}
  G -- No --> R
  G -- Yes --> H[Mark Host Ready]
  R --> I[Stop started modules]
  I --> J[Dispose all created scopes]
  J --> K[Return startup failure]
```

模块启动属于一个整体事务：任何模块启动失败，Host 不进入
Ready。回滚时停止已启动模块、释放已安装资源，并收集 cleanup
errors；清理失败不能覆盖原始启动错误。

## 42.5 模块启动阶段

| 阶段    | 允许操作                                | 禁止操作                 |
|---------|-----------------------------------------|--------------------------|
| resolve | 读 manifest、解析依赖、验证 profile     | 执行游戏代码、访问浏览器 |
| install | 注册服务、命令、事件处理器、内容 schema | 开始游戏循环、创建房间   |
| start   | 建立连接、预加载必需资源、启动 worker   | 未验证内容就接受玩家操作 |
| ready   | 接受外部输入、开放游戏入口              | 修改静态依赖图           |
| stop    | 停止接收新输入、完成/取消当前工作       | 创建新的业务任务         |
| dispose | 释放资源、监听器、连接、Scope           | 再次启动已销毁实例       |

## 42.6 循环依赖处理

不允许通过延迟 import、动态查找或全局单例掩盖循环依赖。常见处理方式：

- 抽取双方共享的稳定类型/Port 到更低层契约包。
- 用领域事件解除非同步调用耦合。
- 将流程编排上移到 Game Application。
- 如果 A 与 B
  永远共同变化，合并成一个领域模块，而不是伪装成两个独立模块。

## 42.7 失败诊断格式

``` ts
interface ModuleDiagnostic {
  code:
    | 'MODULE_DUPLICATE_ID'
    | 'MODULE_DEPENDENCY_MISSING'
    | 'MODULE_VERSION_UNSATISFIED'
    | 'MODULE_API_INCOMPATIBLE'
    | 'MODULE_CONFLICT'
    | 'MODULE_CYCLE'
    | 'MODULE_INSTALL_FAILED'
    | 'MODULE_START_FAILED'
    | 'MODULE_CLEANUP_FAILED';
  moduleId?: string;
  dependencyId?: string;
  path?: readonly string[];
  message: string;
  cause?: unknown;
}
```

CLI 和启动诊断必须显示模块 ID、版本、依赖路径和建议修复动作，不只打印
`Cannot start module`。

------------------------------------------------------------------------

# 43. 服务注册、依赖注入与资源 Scope

## 43.1 Service Token

``` ts
export interface Token<T> {
  readonly key: symbol;
  readonly description: string;
}

export function createToken<T>(description: string): Token<T> {
  return { key: Symbol(description), description };
}

export const CLOCK = createToken<Clock>('Clock');
export const LOGGER = createToken<Logger>('Logger');
export const SAVE_STORE = createToken<SaveStore>('SaveStore');
```

注册和解析只发生在 Composition Root/Module
Host。领域类使用构造函数注入：

``` ts
class SaveProgress {
  constructor(
    private readonly store: SaveStore,
    private readonly clock: Clock,
  ) {}

  async execute(snapshot: GameSnapshot): Promise<SaveResult> {
    return this.store.write(snapshot, this.clock.utcNow());
  }
}
```

业务类不允许 `container.resolve()`。这避免隐藏依赖和 Service Locator
膨胀。

## 43.2 生命周期 Scope

| Scope         | 创建时机      | 释放时机             | 典型资源                          |
|---------------|---------------|----------------------|-----------------------------------|
| Application   | 页面/进程启动 | 页面/进程退出        | Logger、配置、平台 SDK            |
| Game Session  | 新游戏会话    | 退出主菜单或关闭会话 | Input Mapping、Save Context       |
| Match/World   | 新对局/世界   | 对局结束或离开世界   | Simulation、World、网络房间       |
| Scene         | 场景激活      | 场景切换             | 纹理 Lease、Tween、Scene Listener |
| Entity/Effect | 实体生成      | 实体销毁             | 临时表现、音效、计时器            |

资源释放采用 LIFO（后创建先释放）。异步 dispose
要有超时和诊断，但不能在未确认底层 API 支持时强制终止不可中断资源。

## 43.3 ResourceScope 规则

``` ts
interface Disposable {
  dispose(): void | Promise<void>;
}

interface ResourceScope {
  readonly disposed: boolean;
  readonly signal: AbortSignal;
  own<T extends Disposable>(resource: T): T;
  defer(cleanup: () => void | Promise<void>): void;
  child(name: string): ResourceScope;
  dispose(reason?: unknown): Promise<void>;
}
```

必须覆盖：

- 释放时取消未完成的资源加载。
- 子 Scope 先于父 Scope 释放。
- dispose 幂等。
- 已释放 Scope 不允许新增资源。
- 清理异常被收集，不阻止其他资源继续释放。
- 监听器和定时器有统一注册方式。
- 开发模式可查询未释放资源及其创建位置。

## 43.4 端口的稳定性

Port 只表达业务需要的最小操作，不要复制底层 SDK 的全部方法。例如
`LeaderboardPort.submitScore()` 不应该暴露厂商 SDK 的 40 个接口。Adapter
负责翻译、重试、超时、错误码映射和数据脱敏。

------------------------------------------------------------------------

# 44. Command、Event 与事务语义

## 44.1 命令处理流水线

``` mermaid
flowchart LR
  A[Command Input] --> B[Parse]
  B --> C[Authenticate Actor]
  C --> D[Validate Schema]
  D --> E[Validate Phase/Ownership]
  E --> F[Rule Handler]
  F --> G[Commit State]
  G --> H[Publish Domain Events]
  H --> I[Projection / Replay / Analytics]
```

命令流水线区分三种结果：

- `Rejected`：业务规则不允许，例如资源不足；属于正常结果。
- `RetryableFailure`：依赖暂时不可用，调用方可按策略重试。
- `FatalInvariantViolation`：内部状态不可能成立，应停止该对局并上报。

## 44.2 原子性原则

单机模拟中，一个 Command Handler
要么完成其规则状态变更，要么保持原状态。简单规则使用先校验再写入；复杂规则使用局部副本/变更集：

``` ts
interface StateMutation<TState> {
  readonly nextState: TState;
  readonly events: readonly DomainEvent<string, unknown>[];
}

interface CommandHandler<TCommand, TState> {
  execute(
    state: Readonly<TState>,
    command: TCommand,
    ctx: RuleContext,
  ): RuleResult<StateMutation<TState>>;
}
```

模拟核心不使用数据库事务；其原子边界是单个命令或单个 Tick
的状态提交。平台后端使用数据库事务。两种事务不要混为一谈。

## 44.3 事件顺序

- 同一对局内按 `tick + sequence` 排序。
- 规则事件在状态提交后产生。
- UI 订阅者可异步执行，不能改变命令结果。
- 订阅者异常被隔离并记录；不能阻断其他非关键订阅者。
- 必须影响胜负/结算的规则必须在命令或系统中显式执行，而不是靠事件监听器副作用。
- 跨进程事件使用 schema version、eventId 和幂等消费。

## 44.4 幂等键

在线结算、购买、领奖、云存档提交等命令需要
`idempotencyKey`。服务端按用户/游戏/业务范围建立唯一约束，重复请求返回首次结果。客户端生成的键只用于去重，不代表权限证明。

------------------------------------------------------------------------

# 45. Runtime Host、调度器与 Worker 模型

## 45.1 Runtime Host 责任

Runtime Host
将模块系统、模拟驱动、渲染驱动、输入、资源和平台能力装配成可运行实例。它不实现具体玩法。

``` ts
interface RuntimeHost {
  readonly status: 'created' | 'starting' | 'ready' | 'stopping' | 'disposed';
  start(): Promise<void>;
  pause(reason: PauseReason): void;
  resume(reason: PauseReason): void;
  requestFrame(): void;
  shutdown(reason?: unknown): Promise<void>;
}
```

Pause
使用原因集合而不是单个布尔值，避免一个系统恢复时意外解除另一个系统的暂停：

``` ts
type PauseReason =
  | 'user'
  | 'document-hidden'
  | 'network-disconnected'
  | 'modal-blocking'
  | 'debugger';
```

联机客户端暂停仅暂停本地呈现/输入，服务端模拟继续运行；本地单机是否暂停规则由
Profile 指定。

## 45.2 主线程与 Worker 的边界

| 工作                    | 默认线程           | 原因                                   |
|-------------------------|--------------------|----------------------------------------|
| DOM、菜单、焦点、无障碍 | Main               | 浏览器 DOM 限制                        |
| Canvas/WebGL 渲染       | Main（按引擎能力） | 渲染上下文与引擎运行时                 |
| 轻量本地模拟            | Main               | 减少消息开销、便于调试                 |
| 大量寻路/批量模拟       | Worker 可选        | 降低主线程阻塞                         |
| 竞技权威模拟            | Server             | 客户端不可作为最终权威                 |
| 资源解码                | 浏览器能力/Worker  | 使用可用解码 API，不假设所有浏览器一致 |
| 内容构建、压缩、校验    | Build Worker/Node  | 不占用游戏运行时                       |

Worker 是部署位置，不是业务模块。`Simulation`
不应知道自己运行在主线程还是 Worker。

## 45.3 Worker Message Contract

``` ts
type SimulationRequest =
  | { type: 'INIT'; sessionId: string; seed: number; contentVersion: string }
  | { type: 'COMMAND_BATCH'; tick: number; commands: SerializedCommand[] }
  | { type: 'ADVANCE'; targetTick: number }
  | { type: 'SNAPSHOT_REQUEST'; requestId: string }
  | { type: 'DISPOSE'; reason: string };

type SimulationResponse =
  | { type: 'READY'; sessionId: string }
  | { type: 'TICK_COMMITTED'; tick: number; hash?: string }
  | { type: 'SNAPSHOT'; requestId: string; snapshot: SerializedSnapshot }
  | { type: 'FAILED'; code: string; message: string }
  | { type: 'DISPOSED' };
```

消息应使用可序列化数据；禁止传递闭包、Phaser Sprite、DOM
节点或数据库连接。Transferable
仅用于大块二进制数据，并明确所有权转移。消息协议带
`protocolVersion`，旧版本不兼容时启动失败并提示升级。

## 45.4 Backpressure

- 主线程到 Worker 的 Command Batch 设最大队列长度。
- 超限时合并可合并的输入（例如方向持续状态），不可合并的离散操作返回明确拒绝。
- Snapshot 只保留最新未消费版本，避免渲染追赶过期快照。
- 统计队列长度、消息大小、往返耗时和丢弃数量。
- 竞技服务端不能因为客户端慢就跳过权威命令；应限速、拒绝或断开异常客户端。

------------------------------------------------------------------------

# 46. ECS-lite 默认实现与演进

## 46.1 P1 默认数据结构

建议先使用可调试的 Sparse Set ECS，而不是一开始上 Archetype/Chunked
SoA：

- Entity Registry：ID + Generation。
- Component Store：按 Component Type 分开的 Sparse Set。
- System Registry：显式注册和稳定排序。
- Query：按必需组件集合查询。
- Deferred Command Buffer：统一结构变更。
- Serializer：按组件 Schema 序列化，避免保存内存布局。

## 46.2 Sparse Set 选择理由

| 维度         | Sparse Set   | Archetype          |
|--------------|--------------|--------------------|
| 实现复杂度   | 较低         | 高                 |
| 组件动态增删 | 方便         | 需要迁移 Archetype |
| 连续内存遍历 | 中等         | 通常更好           |
| 调试         | 直观         | 需要工具           |
| 首期适用     | 中等规模游戏 | 高实体、高吞吐模拟 |
| 推荐         | P1 默认      | 经基准证明后替换   |

不要将 Sparse Set 的选择永久写死。`WorldStorage` 内部可以替换，但公开的
`EntityRef`、组件 schema 和序列化格式保持稳定。

## 46.3 System Scheduler

``` ts
interface SystemDescriptor {
  id: string;
  phase: SystemPhase;
  reads: readonly ComponentKey<unknown>[];
  writes: readonly ComponentKey<unknown>[];
  before?: readonly string[];
  after?: readonly string[];
  optional?: boolean;
}
```

调度器构建时检查：

- 同一阶段的显式 before/after 不形成循环。
- 写冲突是否允许并行。
- 读写集合是否准确。
- 同步阶段顺序稳定。
- 并行执行只在没有冲突且结果可合并时开启。

第一版所有 System 在一个线程串行运行。`reads/writes`
首先用于调试和依赖检查，不代表马上支持并行。并行 ECS 是 P2。

## 46.4 组件 schema 和版本

组件序列化必须有 schema
version。运行时组件结构可调整，但存档迁移器负责旧版本映射。组件字段不允许依赖类实例原型、函数、引擎对象或浏览器对象。

------------------------------------------------------------------------

# 47. World、Chunk、流式加载与兴趣区域

## 47.1 World 分层

- Static Content：不可变地形、建筑定义、碰撞轮廓、资源引用。
- Dynamic State：玩家、敌人、掉落物、可破坏对象。
- Runtime Index：空间查询、可见列表、寻路缓存。
- Presentation Cache：Sprite、Mesh、音频和特效对象。

只有 Static Content 和 Dynamic State 需要按项目要求持久化；Runtime Index
和 Presentation Cache 可重建。

## 47.2 Chunk 生命周期

``` mermaid
stateDiagram-v2
  [*] --> Unloaded
  Unloaded --> Requested
  Requested --> Loading
  Loading --> Ready
  Loading --> Failed
  Failed --> Requested: Retry
  Ready --> Active
  Active --> Ready: Out of simulation range
  Ready --> Unloading
  Unloading --> Unloaded
```

Chunk Manifest 至少包含：

- `chunkId`、坐标和边界。
- 静态内容版本/hash。
- 资源 Bundle 引用。
- 邻接关系。
- 进入/离开触发数据。
- 最低运行时版本。
- 可选的预取优先级。

## 47.3 逻辑激活与渲染可见分离

一个 Chunk
可以不在屏幕内但仍在模拟范围内；也可以已加载资源但尚未激活模拟。必须区分：

- loaded：数据在内存。
- active：参与规则模拟。
- visible：进入摄像机可见范围。
- persisted：有权威持久化状态。

不能因对象不可见就自动销毁其逻辑状态。

## 47.4 兴趣管理

多人游戏兴趣区域根据玩家位置、视野、队伍、交互距离和游戏规则过滤复制对象。服务端为每个客户端生成可见状态集合。客户端发送的视野范围只能作为提示，不可作为安全授权。远距离状态可以降频，但关键战斗状态不能因降频丢失。

------------------------------------------------------------------------

# 48. Persistence：存档协议、原子写入和云同步

## 48.1 存档 Envelope

``` ts
interface SaveEnvelope<T> {
  format: 'wgs-save';
  formatVersion: number;
  gameId: string;
  gameSaveSchema: number;
  contentVersion: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
  checksum: string;
  payload: T;
}
```

校验 `gameId`、schema、content version 和
checksum。未知的新版本不允许降级覆盖。checksum
用于检测意外损坏，不是防作弊签名。

## 48.2 本地原子写入

IndexedDB 是默认游戏存档存储。推荐写入流程：

1.  读取当前 revision。
2.  在内存中构造完整新 Envelope。
3.  写入临时记录或使用单个事务原子替换。
4.  写入成功后更新 active revision 指针。
5.  保留上一份有效快照（按空间策略保留 1–3 份）。
6.  读取时验证 checksum 和 schema。
7.  当前记录损坏时尝试恢复最近有效快照。

不能先删除旧档再写新档。LocalStorage
仅用于小型设置，不用于大型游戏世界存档。

## 48.3 迁移管线

``` ts
interface SaveMigration {
  from: number;
  to: number;
  migrate(input: unknown): unknown;
}
```

迁移规则：

- 只允许相邻版本迁移，或明确经过验证的组合迁移。
- 每个迁移纯函数化、可重复测试。
- 迁移前保留原始快照。
- 迁移失败时只读旧档并提示恢复，不覆盖原始数据。
- 历史 fixture 必须进入 CI。
- 不在启动时静默删除未知字段。

## 48.4 云存档冲突

| 场景                             | 策略                       |
|----------------------------------|----------------------------|
| 云端 revision 更高，本地无新改动 | 下载云端                   |
| 本地 revision 更高且用户离线     | 暂存本地，联网后提交       |
| 两端都修改同一游戏进度           | 按游戏语义合并或显示冲突   |
| 设置类字段                       | 可按字段时间戳合并         |
| 竞技/付费资产                    | 服务端权威，不做客户端合并 |
| 两个世界快照分叉                 | 保留两个分支，不能自动覆盖 |

“最后写入胜出”只适合明确可接受的数据类型，不适合通用游戏进度、付费权益或多人世界。

## 48.5 离线结算

离线经营游戏将
`lastClaimedAt`、服务器签发时间和结算策略记录在可信存储。客户端离线时间只能作为
UX
提示；高价值资源由服务器校验时间窗、速率和最大累计时长。结算命令必须幂等，重复领取返回同一结果。

------------------------------------------------------------------------

# 49. Replay、Deterministic Test 和状态哈希

## 49.1 回放记录格式

``` ts
interface ReplayHeader {
  formatVersion: number;
  gameId: string;
  gameBuild: string;
  rulesVersion: string;
  contentVersion: string;
  profileId: string;
  seed: number;
  startedAt?: string;
}

interface ReplayCommand {
  tick: number;
  sequence: number;
  actorId: string;
  command: SerializedCommand;
}

interface ReplayCheckpoint {
  tick: number;
  stateHash: string;
  snapshotRef: string;
}
```

记录规则输入而非所有渲染结果。随机数由 seed 和明确 RNG
流推进。若存在多个 RNG 子系统，按稳定名称派生独立 RNG
stream，避免新增一个粒子效果随机调用就改变战斗随机序列。

## 49.2 Hash 规则

状态哈希只覆盖权威规则状态：

- 按稳定 Entity ID 排序。
- 按 schema 定义字段顺序编码。
- 数值采用明确精度/编码规则。
- 排除 Sprite、Mesh、纹理、时间戳、调试信息。
- 排除未参与规则的 UI 状态。
- 版本不兼容时标记不可直接比较。

## 49.3 Replay 兼容

回放 Header
绑定游戏构建、规则版本、内容版本和协议版本。跨版本回放不保证兼容；若要支持，应通过
Replay Migration 或旧版本模拟器实现，不能默认用最新规则播放旧输入。

## 49.4 测试用途

- 相同 seed + 相同命令序列重复执行，结果 hash 一致。
- 在指定 tick 写快照，恢复后继续执行，最终 hash 一致。
- 随机测试生成非法命令，验证规则不变量不被破坏。
- 同一对局在 Node 和浏览器运行时比较 D1/D2 范围。
- 性能测试测量序列化和 hash 成本，避免每帧全量哈希。

------------------------------------------------------------------------

# 50. Asset Pipeline：资源 Bundle、Lease 与治理

## 50.1 资源 Manifest

``` ts
interface AssetManifest {
  id: string;
  version: string;
  assets: readonly {
    id: string;
    type: 'image' | 'atlas' | 'audio' | 'font' | 'model' | 'data';
    url: string;
    hash: string;
    bytes: number;
    optional?: boolean;
    fallbackId?: string;
  }[];
}
```

实际文件名可以带 content hash，Manifest
作为资源入口。不要在业务代码中散落原始 URL。资源文件的 hash
与内容版本一起记录，以支持缓存和回滚。

## 50.2 Bundle 分类

- `boot`：启动必须的 logo、字体、错误页资源。
- `menu`：菜单、头像、主界面音效。
- `gameplay-core`：开始游戏必需资源。
- `level:<id>`：特定关卡资源。
- `character:<id>`：角色资源。
- `optional`：可选皮肤、额外语言音频等。

Bundle 之间允许依赖，但不能循环。Manifest 构建时验证引用完整性和依赖图。

## 50.3 Lease 资源所有权

``` ts
interface AssetLease<T> {
  readonly value: T;
  release(): void;
}

interface AssetLoader {
  acquire<T>(assetId: string, scope: ResourceScope): Promise<AssetLease<T>>;
}
```

资源被使用者 acquire，离开作用域时 release。底层 loader
负责去重加载、引用计数、缓存和真正销毁。业务模块不能直接 destroy
一个可能被其他场景共享的纹理。

## 50.4 加载策略

- 优先并行下载互不依赖资源。
- 按优先级和网络状态限制并发。
- 大文件显示进度和取消。
- 可选资源失败不阻断核心游戏启动。
- 必需资源失败进入可恢复错误页。
- 场景切换可预加载下一 Bundle，当前场景在候选场景成功前保持可用。
- 资源 URL 不可变；更新内容通过 Manifest 版本或 hash 切换。

## 50.5 浏览器缓存策略

- 带内容 hash 的静态资源：长缓存、immutable。
- Manifest：短缓存或版本化 URL。
- HTML 入口：按部署策略快速更新。
- 用户存档：不进入 CDN 缓存。
- 用户上传资源：校验 MIME、大小、权限和病毒/恶意内容策略。

------------------------------------------------------------------------

# 51. Content Pipeline：Schema、版本和数据驱动

## 51.1 内容与规则分离

内容定义描述“是什么”，规则代码描述“如何执行”。

| 内容数据                  | 规则代码                            |
|---------------------------|-------------------------------------|
| EnemyDef、TowerDef        | EnemySpawnSystem、TowerAttackSystem |
| LevelDef、WaveDef         | WaveScheduler                       |
| AbilityDef、EffectDef     | AbilityResolver                     |
| ItemDef、DropTable        | Inventory/Reward Handler            |
| DialogueDef、Localization | Dialogue Runtime                    |

配置不能使用任意 JavaScript 表达式或 eval。复杂逻辑通过白名单
`effectType`、`conditionType` 和参数 schema 注册。

## 51.2 Schema 校验层次

1.  JSON/YAML 语法。
2.  字段类型、必填、枚举和数值范围。
3.  稳定 ID 唯一。
4.  引用完整性（角色引用技能、关卡引用资源）。
5.  规则约束（波次时间递增、奖励不为负、技能冷却范围）。
6.  资源文件存在、hash 正确。
7.  本地化 key 完整。
8.  内容包与最低 Runtime 版本兼容。

## 51.3 内容版本

每个 Content Pack 有
`contentId`、`version`、`minRuntimeVersion`、`schemaVersion`、`manifestHash`。已开始的对局固定内容版本；更新只影响新对局，除非项目有明确的在线迁移策略。竞技回放需要保留规则与内容版本。

## 51.4 内容发布流程

``` mermaid
flowchart TD
  A[Author Content] --> B[Schema Validate]
  B --> C[Reference Validate]
  C --> D[Asset Validate]
  D --> E[Rule Simulation Tests]
  E --> F[Build Content Pack]
  F --> G[Preview/Staging]
  G --> H[Publish Version]
  H --> I[New Sessions Use New Version]
```

发布失败不能改变已发布版本指针；回滚指向上一份已验证
Manifest。内容热更新不等于运行中的世界无缝变更。

------------------------------------------------------------------------

# 52. Multiplayer：协议、权威、预测与恢复

## 52.1 权威模式

| 模式                 | 客户端提交 | 权威方                     | 适用               |
|----------------------|------------|----------------------------|--------------------|
| Local                | 本地命令   | 本地模拟                   | 益智、离线经营     |
| Server Authoritative | 输入/意图  | 服务端                     | 实时竞技、射击、IO |
| Server Turn-based    | 回合动作   | 服务端规则核心             | 卡牌、战棋、棋类   |
| Lockstep             | 带序号输入 | 参与方同步执行或服务端协调 | RTS/部分确定性策略 |
| Async                | 行动提交   | 服务端                     | 异步对战、赛季任务 |

任何涉及付费资产、排名、竞技结果的关键操作都不能只信任客户端。

## 52.2 Command Envelope

``` ts
interface NetworkCommandEnvelope<T> {
  protocolVersion: number;
  gameId: string;
  roomId: string;
  matchId: string;
  commandId: string;
  clientSequence: number;
  clientTick?: number;
  payload: T;
}
```

`actorId`、权限、当前回合、服务端 Tick
由服务端会话补充，不接受客户端伪造。协议 schema 必须限制 payload
字节、数组长度、嵌套深度和频率。

## 52.3 Server Authority 处理

1.  验证连接身份和房间成员。
2.  校验消息大小、schema、速率和协议版本。
3.  由服务端确定 actor。
4.  校验对局阶段、操作权限和冷却。
5.  在权威 Simulation 中执行命令。
6.  提交状态与事件。
7.  生成每客户端可见的状态更新。
8.  按需持久化快照和结算。

## 52.4 Snapshot 与 Delta

- 首次进入房间发送完整 Snapshot。
- 后续发送 Delta 或 Schema Patch。
- 每个更新带 serverTick、revision、baselineId。
- 客户端发现 baseline 缺失或 revision 跳跃时请求完整快照。
- 不可见实体不发送；离开兴趣区域时发送明确 despawn。
- 重要结算事件不能只存在于瞬时 Delta，应可查询/重放。

## 52.5 客户端预测

只对体验敏感、可回滚且经过验证的输入使用预测。客户端保留最近 N
个输入，服务端回传权威状态与已确认序号，客户端丢弃已确认输入并重放剩余输入。预测不能决定奖励、伤害最终值或排名。

## 52.6 重连流程

``` mermaid
sequenceDiagram
  participant C as Client
  participant G as Gateway/Room
  participant S as Simulation
  C->>G: Reconnect(ticket, lastRevision)
  G->>G: Verify identity and room membership
  G->>S: Resolve current match state
  S-->>G: Snapshot + revision
  G-->>C: Snapshot + missed events
  C->>C: Rebuild view and reconcile input
  C->>G: Resume acknowledgement
  G-->>C: Active
```

重连票据短时有效、绑定用户和房间、单次或受控重放。不能仅凭 `roomId`
恢复会话。若对局已结束，返回可信结算而不是重新加入。

## 52.7 反作弊边界

- 服务端校验移动速度、射速、资源、冷却、目标范围和操作频率。
- 随机数、奖励和掉落由权威端生成或验证。
- 客户端校验仅用于 UX，不是安全措施。
- 关键日志可关联账号、设备会话、对局和命令序号。
- 不将反作弊设计成未经用户知情的侵入式设备扫描。
- 检测策略需要误报复核和申诉机制。

------------------------------------------------------------------------

# 53. Runtime Adapter：引擎隔离的真实边界

## 53.1 不做“万能渲染接口”

不要抽象 `Sprite`、`Mesh`、`Camera`、`Scene` 的全部功能。2D 与 3D
的坐标、材质、动画和生命周期差异太大。框架只抽象游戏真正需要的最小能力：

``` ts
interface ViewportPort {
  readonly width: number;
  readonly height: number;
  readonly pixelRatio: number;
  onResize(listener: (size: ViewportSize) => void): Unsubscribe;
}

interface RenderEntityBinding<THandle> {
  attach(entity: EntityRef, handle: THandle): void;
  detach(entity: EntityRef): void;
  updateFromSnapshot(snapshot: RenderSnapshot): void;
}
```

## 53.2 Phaser Adapter

负责：

- 创建/销毁 Phaser Game 实例。
- Scene 注册和导航。
- Input 映射到 `InputAction`。
- Asset Bundle 到 Phaser Loader 的转换。
- Sprite/Animation 与领域 Entity 的绑定。
- 游戏暂停、恢复、Resize 和 Context Lost 处理。

不负责：

- 战斗规则。
- 任务进度。
- 背包经济。
- 权威多人结算。
- 领域状态持久化。

## 53.3 PixiJS Adapter

作为独立渲染适配器。可以复用 Asset Manifest、Input Port、Simulation 和
UI Port，但不强行复用 Phaser Scene 接口。若某款游戏只需要 PixiJS
渲染，则不安装 Phaser 依赖。

## 53.4 Three.js + Rapier Adapter

- Three.js 管理 Render Scene、Camera、Mesh 和渲染资源。
- Rapier 管理物理世界和刚体。
- Simulation 决定物理步进权威归属。
- `PhysicsBodyRef` 映射到领域 Entity，不把 Rapier Body 放入存档。
- 物理事件转为经过校验的规则事件。
- 服务器权威 3D
  游戏必须单独验证物理确定性，不能默认客户端与服务端同一结果。

## 53.5 Runtime Contract Test

每个 Adapter 至少通过：

- 启动/关闭幂等。
- Resize 与 DPI 变化。
- 资源加载失败和取消。
- Scene 销毁无资源泄漏。
- 输入映射和取消订阅。
- 浏览器后台/前台切换。
- WebGL Context Lost 恢复或明确降级。
- Adapter 不向领域层暴露引擎对象。

------------------------------------------------------------------------

# 54. UI、Screen、Popup、HUD 与无障碍

## 54.1 UI 分层

| 层               | 实现建议            | 生命周期       |
|------------------|---------------------|----------------|
| App Shell        | React/DOM           | Application    |
| Screen Navigator | Screen Stack        | Game Session   |
| Popup Layer      | Modal/Toast/Confirm | Screen/Session |
| HUD              | Canvas 或 DOM       | Match          |
| World View       | Phaser/Pixi/Three   | World/Scene    |
| Debug Overlay    | DOM/Canvas          | Debug Session  |

## 54.2 Screen Stack

支持 `push`、`replace`、`pop`、`reset`，明确每种操作对底层 Screen
的可见、输入和模拟暂停策略。弹窗关闭后恢复原焦点；多层 Modal
不能同时抢夺输入。

## 54.3 HUD 投影

UI 从 ViewModel/Selector 读取只读数据。命令通过 Application Use Case
发起。UI 不直接修改 Simulation State，也不保存权威金币、血量或对局结果。

## 54.4 Input Action

``` ts
type InputAction =
  | 'move.left' | 'move.right' | 'move.up' | 'move.down'
  | 'confirm' | 'cancel' | 'pause' | 'primary' | 'secondary';

interface InputMapping {
  action: InputAction;
  bindings: readonly InputBinding[];
}
```

同一个 Action 可以绑定键盘、鼠标、触屏和手柄。输入层提供 dead
zone、按键重复、指针捕获、触控取消和输入焦点策略。

## 54.5 可访问性验收

- 菜单全键盘可操作。
- 弹窗打开时焦点进入，关闭后焦点返回。
- 重要信息不只用颜色表达。
- 支持减少动态效果。
- 文本缩放不遮挡关键操作。
- 音频提示有视觉替代。
- 移动端点击目标满足可用尺寸。
- 游戏规则不能只依赖精细拖拽；提供替代操作方式。

------------------------------------------------------------------------

# 55. Platform Services：平台服务与商业化集成

## 55.1 游戏框架与平台后端的边界

Web Game Starter
主要是游戏客户端/模拟基础设施。账户、支付、权益、排行榜、广告回调和运营后台属于平台服务，不应该塞入浏览器游戏内核。

推荐：

``` text
Game Client
  ├── Game Runtime / Simulation
  ├── Game Platform SDK
  └── Game-specific API
         |
         v
Platform API (FastAPI modular monolith)
  ├── Identity & Session
  ├── Game Registry
  ├── Entitlement
  ├── Purchase Verification
  ├── Leaderboard
  ├── Cloud Save
  ├── Achievement
  ├── Analytics Ingestion
  └── LiveOps / Remote Config
         |
         v
PostgreSQL + Redis + Object Storage
```

## 55.2 平台服务模块

| 模块          | 负责                     | 不负责                     |
|---------------|--------------------------|----------------------------|
| Identity      | 登录、身份、会话         | 游戏角色属性               |
| Game Registry | gameId、版本、区域、开关 | 游戏玩法                   |
| Entitlement   | 已购买权益、订阅资格     | 客户端 UI 显示             |
| Purchase      | 订单验证、回调、幂等     | 仅凭客户端支付成功         |
| Leaderboard   | 排名、赛季、榜单快照     | 客户端自报可信分数         |
| Cloud Save    | 存档版本、上传下载、冲突 | 直接解释所有游戏业务       |
| Achievement   | 成就定义、可信进度       | 纯本地动画                 |
| Analytics     | 事件接入、聚合           | 每帧位置采集               |
| LiveOps       | 活动、配置、公告         | 未验证就修改正在运行的对局 |

## 55.3 多游戏隔离

所有业务记录必须带 `game_id`，但不能只依赖客户端传入值。服务端从 API
Key/应用身份/会话声明中确定当前 gameId，并与请求上下文交叉验证。

建议数据库约束：

- 唯一键包含 `game_id`。
- 查询必须从服务层注入 game scope。
- 重要表使用索引 `(game_id, user_id, created_at)` 等实际访问模式。
- 平台运营权限与游戏运营权限分开。
- 一款游戏的管理员不能默认读取另一款游戏的玩家数据。
- 支付权益、货币、库存按游戏命名空间隔离。

## 55.4 FastAPI 模块化单体

P0/P1 优先一个 FastAPI 部署、清晰模块边界、PostgreSQL 事务和 Redis
缓存。不要为了每个游戏模块建一个微服务。

当出现独立扩容、独立发布、安全隔离、队列吞吐或团队自治需求时，再将
Analytics Ingestion、Leaderboard Worker 等拆分。

## 55.5 API 约定

- REST JSON 用于账户、存档、购买、榜单查询。
- WebSocket/游戏协议用于实时房间。
- 事件写入使用 Outbox。
- 请求带 `requestId`、`idempotencyKey`（适用时）。
- 错误统一为 `code`、`message`、`retryable`、`requestId`。
- 公开 API 带版本策略，生成 TypeScript Client。
- 服务端时间作为活动和离线结算依据。

------------------------------------------------------------------------

# 56. CLI、模板和项目生成

## 56.1 CLI 命令面

``` bash
pnpm wgs create my-game
pnpm wgs create my-puzzle --template puzzle-2d
pnpm wgs profile list
pnpm wgs validate
pnpm wgs content validate
pnpm wgs assets build
pnpm wgs test
pnpm wgs doctor
pnpm wgs upgrade
```

P0 先实现
`create`、`validate`、`doctor`。其他命令在相应管线具备后开放，不创建空命令。

## 56.2 Create Wizard

创建时只询问必要维度：

- 游戏 ID、显示名称、包名。

- 模板：puzzle-2d / action-2d / turn-based / idle-simulation / racing-3d
  / multiplayer-room。

- Runtime：Phaser / Pixi / Three。

- Profile：local-2d / local-3d / local-turn / online-turn /
  online-realtime。

- 是否需要账号/排行榜/云存档等平台能力。

- 是否使用 TypeScript strict。

- 是否生成 Docker/Server。

CLI 根据选择生成模块依赖，而不是复制所有
packages。模板必须可运行、可构建、可测试。

## 56.3 模板契约

每个模板需要包含：

- `template.manifest.json`。
- 最小完整玩法闭环。
- 内容 schema 和示例内容。
- 游戏内部模块。
- 对应 Testkit。
- 性能预算文件。
- README、运行命令、架构图。
- 第三方许可证清单。

模板不应依赖未发布的私有路径。升级模板使用
Changeset/迁移脚本，而不是覆盖用户代码。

## 56.4 生成后验收

CLI 生成完成后自动执行：

1.  安装依赖。
2.  校验模块 Manifest。
3.  类型检查。
4.  单元测试。
5.  浏览器开发服务器启动检查。
6.  生产构建。
7.  输出 `doctor` 报告和下一步指令。

------------------------------------------------------------------------

# 57. 配置、环境、密钥和功能开关

## 57.1 配置分层

| 配置           | 来源           | 是否可变     |
|----------------|----------------|--------------|
| Build Config   | 构建环境       | 构建时       |
| Game Config    | 版本化配置包   | 内容版本固定 |
| Runtime Config | 启动参数       | 会话内受控   |
| Remote Config  | 平台服务       | 按策略刷新   |
| User Settings  | 用户本地/云端  | 用户可修改   |
| Secret         | 服务端密钥管理 | 不进入客户端 |

## 57.2 配置优先级

建议
`defaults -> game config -> environment -> remote config -> user settings`，但每类字段有明确允许覆盖范围。远程配置不能覆盖客户端安全策略、支付金额、服务端权限或权威规则常量。

## 57.3 Feature Flag

Flag 分为：

- Release Flag：控制功能是否发布。
- Experiment Flag：实验分组。
- Kill Switch：紧急关闭故障功能。
- Ops Flag：运营活动开关。

每个 Flag 有 owner、默认值、到期日期、回滚动作。临时 Flag
需要清理任务。对局开始时将影响规则的 Flag 固定到 Match
Context，避免同一局中途规则变化。

## 57.4 密钥规则

- 客户端 Bundle 中不存在服务端私钥、支付密钥或数据库凭证。
- 公共 API Key 只用于识别应用，不代表玩家身份。
- 服务端密钥通过环境注入/密钥管理系统获取。
- 日志脱敏 Token、邮箱、支付标识和个人数据。
- 开发、Staging、Production 凭证分离。

------------------------------------------------------------------------

# 58. 测试体系：从单元测试到长时间运行验证

## 58.1 测试分层

| 层级              | 目标                         | 工具建议                       |
|-------------------|------------------------------|--------------------------------|
| Unit              | 纯规则、算法、迁移           | Vitest                         |
| Property-based    | 不变量、随机输入             | fast-check                     |
| Determinism       | seed/command/hash            | Vitest + Testkit               |
| Contract          | Adapter、Protocol、SaveStore | Vitest                         |
| Integration       | 模块组合、生命周期、持久化   | Vitest + IndexedDB mock        |
| Browser E2E       | 真实输入、场景、存档恢复     | Playwright                     |
| Visual Regression | UI/画面基准                  | Playwright screenshot          |
| Performance       | Tick、渲染、资源加载         | 自建 benchmark + browser trace |
| Load              | 房间、消息、并发连接         | k6 或自定义负载工具            |
| Soak              | 长时间运行、泄漏             | Playwright/Node soak harness   |

## 58.2 必须有的 Testkit

``` ts
interface GameTestkit {
  clock: FakeClock;
  rng: SeededRandom;
  commandRecorder: CommandRecorder;
  eventCollector: EventCollector;
  assetLoader: FakeAssetLoader;
  saveStore: MemorySaveStore;
  network: FakeTransport;
  fixtures: FixtureRegistry;
}
```

测试中不允许使用真实随机数和不可控系统时间。异步行为必须可等待、可取消、可超时。

## 58.3 属性测试示例

- 棋盘任何一次合法操作后，每个格子最多一个 Tile。
- 经济账户余额始终不小于 0。
- 背包数量始终不为负数。
- 实体销毁后 generation 增加，旧引用无法访问新实体。
- 任务奖励对同一 claimId 最多发放一次。
- 非法命令执行前后状态 hash 不变。
- 同 seed + 同命令序列状态 hash 相同。
- 存档迁移后仍满足 schema 与业务不变量。

## 58.4 生命周期故障测试

主动注入：

- 第 N 个模块 install/start 抛错。
- 资源下载超时、取消、404、损坏。
- Scene 连续切换。
- Worker 崩溃或无响应。
- IndexedDB 写入中断。
- 网络断开/重连。
- 用户刷新或关闭页面。
- 浏览器后台冻结。
- GPU Context Lost。
- 平台 API 限流或返回 5xx。

验收重点不是“没有错误”，而是系统进入明确状态、保留可恢复数据、释放资源并提供诊断。

------------------------------------------------------------------------

# 59. CI/CD、版本发布与供应链安全

## 59.1 Pull Request Pipeline

``` mermaid
flowchart TD
  A[Pull Request] --> B[Format + Lint]
  B --> C[Typecheck]
  C --> D[Architecture Boundary]
  D --> E[Unit + Property Tests]
  E --> F[Contract + Integration Tests]
  F --> G[Content/Asset Validation]
  G --> H[Build All Affected Packages]
  H --> I[Browser E2E]
  I --> J[Bundle/Performance Budget]
  J --> K[License/SBOM Scan]
  K --> L[Review + Merge]
```

## 59.2 包发布

- 使用 SemVer。
- `patch`：兼容 bug 修复。
- `minor`：向后兼容能力增加。
- `major`：破坏性 API 变化。
- 每个包独立 Changeset。
- 发布前运行消费者模板测试。
- Canary/预发布版本供游戏验证。
- 不发布依赖 `workspace:*` 未解析的包元数据。
- 保留上一个可用版本和回滚说明。

## 59.3 兼容测试矩阵

至少测试：

- 当前主版本。
- 前一个主版本（如果承诺支持）。
- 所有官方模板。
- 两款验证游戏。
- 历史 Save Fixtures。
- 历史 Content Fixtures。
- 协议兼容测试（在线游戏）。

## 59.4 供应链与许可证

- 锁定 pnpm lockfile。
- CI 使用最小权限 Token。
- 依赖更新先跑测试和构建。
- 生成 SBOM。
- 检查 GPL/AGPL/MPL 等许可义务。
- 第三方代码、图片、字体、音乐、模型分别记录许可来源。
- 不把开源游戏的 IP、角色和美术视为可自由商用素材。
- 生产构建记录 commit、依赖清单、内容版本和资源 hash。

------------------------------------------------------------------------

# 60. 性能预算、健康度与容量验证

## 60.1 预算原则

性能预算是每个游戏 Profile
的工程门槛，不是对所有设备的绝对保证。必须用目标设备和真实内容测量。

建议初始目标：

| 指标             |          2D 休闲 |    2D 大量实体 |             3D 轻量 |
|------------------|-----------------:|---------------:|--------------------:|
| 目标渲染帧率     |           60 FPS |         60 FPS |           30/60 FPS |
| P95 主线程帧耗时 |        ≤ 16.7 ms |      ≤ 16.7 ms |          按目标帧率 |
| 非游戏 UI 长任务 |    尽量 \< 50 ms |  尽量 \< 50 ms |       尽量 \< 50 ms |
| 启动首屏         |       分阶段显示 |     分阶段显示 |          分阶段显示 |
| 资源释放         | 场景退出回到基线 |           同左 |                同左 |
| 内存             |   按设备档位设定 | 按设备档位设定 | 按模型/纹理预算设定 |

不能只测平均 FPS。应记录 P50/P95/P99 帧耗时、GC 暂停、资源加载、Worker
队列、网络 RTT、丢包和服务器 Tick 延迟。

## 60.2 性能采样

- 只在诊断模式进行高频采样。
- 正常生产遥测使用低采样率。
- 采样不记录玩家敏感输入内容。
- 性能事件带游戏版本、Profile、设备档位和内容版本。
- 性能阈值回归要进入 CI 或定期基准任务。

## 60.3 服务器容量

容量必须由真实房间负载测试确定。记录：

- 房间数、每房间玩家数。
- 每秒入站/出站消息数和字节数。
- 每个 Tick CPU 时间。
- GC、内存、事件循环延迟。
- 房间创建/销毁时间。
- 快照大小与持久化延迟。
- 重连成功率。
- 单实例最大稳定负载和安全余量。

达到阈值时按顺序考虑：减少消息频率、减少复制字段、优化查询、限制房间规模、垂直扩容、房间分区，再考虑独立服务拆分。

------------------------------------------------------------------------

# 61. 插件扩展点、公共 API 与版本兼容

## 61.1 插件类型

| 类型             | 例子                     | 安全等级                   |
|------------------|--------------------------|----------------------------|
| Built-in Module  | Combat、Board、Save      | 框架可信代码               |
| Runtime Adapter  | Phaser、Three、IndexedDB | 框架/项目可信代码          |
| Game Extension   | 自定义 Boss、技能效果    | 游戏自身代码               |
| Platform Adapter | 支付、排行榜、分析       | 受信任外部集成             |
| User Mod         | 用户自定义脚本           | 不默认支持，需沙箱专项设计 |

## 61.2 扩展点设计

稳定扩展点必须：

- 明确输入输出 schema。
- 有版本号。
- 有生命周期。
- 有超时/错误策略。
- 有权限边界。
- 有契约测试。
- 有迁移说明。

示例：新增伤害修正器只注册 `DamageModifier`；不能通过修改 Combat
内部私有数组或 monkey patch 引擎类实现。

## 61.3 公共 API 稳定性等级

- `public`：文档化、SemVer 保护。
- `experimental`：可变化，需显式导入子路径。
- `internal`：不保证兼容，禁止外部游戏导入。
- `deprecated`：标记替代 API 和删除时间。
- `removed`：只在主版本升级中移除。

## 61.4 兼容策略

- 小版本增加 API 不应破坏现有游戏。

- 旧 API 至少给出迁移窗口。

- 配置 schema、Save Schema、Content Schema、Network Protocol
  各自版本化，不共享一个总版本号。

- 运行时检测不兼容时明确拒绝，不做静默降级。

- 模板升级通过 codemod/迁移脚本，不能直接覆盖用户的 gameplay 文件。

------------------------------------------------------------------------

# 62. 三类垂直切片验证

框架不是通过目录检查成熟，而是通过不同类型游戏验证边界。

## 62.1 Slice A：Puzzle 2D（P0）

目标：验证最小内核、2D Runtime、输入、资源、场景、棋盘规则、存档和 UI。

模块装配：

``` text
Kernel
Simulation(CommandStep)
Content
Persistence(IndexedDB)
WebInput
AssetManager
Audio
PhaserRuntime
GameUI
BoardModule
ScoreModule
PuzzleGame
```

关键验收：

- 规则在 Node 中运行。
- UI 只提交命令、读取 ViewModel。
- 断电/刷新后能恢复最后有效存档。
- 连续开始/退出 50 次无监听器和纹理持续增长。
- 资源失败可重试。
- 移动端触控和桌面输入通过 E2E。

## 62.2 Slice B：Tower Defense（P1）

目标：验证 ECS、地图、寻路、波次、战斗管线、对象池、性能。

模块装配：

``` text
Kernel
Simulation(FixedStep)
World(ECS-lite + SpatialIndex)
GridMap
Waves
Combat
Abilities
AssetManager
PhaserRuntime
Replay
TowerDefenseGame
```

关键验收：

- 敌人移动与攻击规则不依赖 Phaser。
- 同一 seed 的波次生成一致。
- 系统调度稳定。
- 目标查询和寻路有基准测试。
- 暂停/恢复不造成模拟时间跳跃。
- 结束关卡能释放实体和资源。

## 62.3 Slice C：Online Arena（P1，独立阶段）

目标：验证 Server Authority、Protocol、Room、Snapshot、重连、反作弊。

模块装配：

``` text
Kernel
Simulation(ServerTick)
Protocol
Networking
ColyseusAdapter
World
Combat
Matchmaking
Replay
PlatformSDK
ArenaClient
ArenaServer
```

关键验收：

- 客户端不能决定伤害/奖励。
- 重复 commandId 不重复执行。
- 断线重连恢复权威状态。
- 非法速度、冷却、范围命令被拒绝。
- 房间销毁后资源释放。
- 负载测试确定真实容量。
- 对局结算与排行榜提交幂等。

## 62.4 为什么不先做 MMORPG

持久化世界涉及区域服务、角色所有权、跨区迁移、交易一致性、反作弊、运营和大规模可观测性。它不是“多人
Arena 再加一张大地图”。在没有真实产品需求和容量指标之前，不将 MMO
服务端列入 P0。

------------------------------------------------------------------------

# 63. V1.1 → V1.2 迁移策略

## 63.1 保留项

V1.1 中以下设计继续有效：

- 模块化单体和 Ports & Adapters。
- Kernel 精简原则。
- Profile 驱动运行方式。
- 纯规则核心和引擎适配器。
- 固定步长和确定性分级。
- 可选 ECS。
- 资源 Scope 和 Lease。
- 存档版本迁移。
- 权威服务器与协议隔离。
- SemVer、ADR 和双游戏验证。

## 63.2 新增冻结项

V1.2 新增必须落地的契约：

- Module Manifest 和依赖解析。
- 模块启动事务与逆序回滚。
- Service Token 和资源 Scope 规则。
- Command/Domain Event 的执行语义。
- Worker 消息协议和 Backpressure。
- ECS-lite 默认数据结构。
- Save Envelope、原子写入和迁移测试。
- Asset Manifest、Bundle、Lease。
- Content Pack 版本与引用校验。
- Network Snapshot/Delta/Resume 协议。
- CLI 生成与模板契约。
- CI 质量门禁和性能预算。

## 63.3 不做大规模重写

如果已有代码符合契约，不因版本升级重写。迁移步骤：

1.  为现有模块补 Manifest。
2.  为已有生命周期补 Scope。
3.  为规则补 Command/Result。
4.  为资源补 Asset Manifest/Lease。
5.  为存档补 Envelope/Schema。
6.  为 CI 加依赖边界和 fixture tests。
7.  逐模块迁移，不同时替换 Runtime、ECS 和网络层。

------------------------------------------------------------------------

# 64. 工程任务清单与验收

## 64.1 Milestone 0：Repository Governance

交付：

- pnpm workspace、TypeScript strict、Lint/Format。
- package exports、Changesets、dependency-cruiser。
- CI 基础流程、AGENTS.md、ADR 模板。
- 许可证与第三方依赖清单。

验收：

- 新建空包不能绕过边界检查。
- browser bundle 不含 Node-only 依赖。
- 循环依赖在 CI 失败。
- 所有包可独立 typecheck/build/test。

## 64.2 Milestone 1：Kernel & Module Host

交付：

- Token/Service Registry。
- Module Manifest。
- Dependency Resolver。
- Module Host。
- ResourceScope。
- Logger/Clock/Result/Error 契约。

验收：

- 缺依赖、版本冲突、循环依赖有明确诊断。
- 启动失败逆序回滚。
- dispose 幂等。
- Scope 释放后不能再发事件。
- 不依赖 DOM/Phaser。

## 64.3 Milestone 2：Simulation & Testkit

交付：

- Clock、RNG、Command Dispatcher。
- FixedStep/CommandStep Driver。
- System Scheduler 最小版。
- Snapshot/State Hash。
- FakeClock、Seeded RNG、MemorySaveStore。

验收：

- 同输入可复现。
- 非法命令不部分提交。
- Tick 顺序稳定。
- Node 中可跑核心规则测试。

## 64.4 Milestone 3：Web Runtime

交付：

- Phaser Adapter。
- Screen/Popup Navigator。
- Input Mapping。
- Asset Bundle/Lease。
- Audio Adapter。
- Viewport/Visibility。
- Debug Overlay。

验收：

- Boot→Menu→Gameplay→Result 闭环。
- 50 次场景切换后资源回到基线。
- 输入焦点和触控通过测试。
- 资源加载失败有恢复路径。

## 64.5 Milestone 4：Persistence & Content

交付：

- IndexedDB Save Adapter。
- Save Envelope/Migrations。
- Content Schema/Manifest。
- Asset Pipeline。
- 历史 fixture。

验收：

- 旧存档迁移通过。
- 中断写入不破坏旧档。
- 内容引用错误在构建时失败。
- 未知版本不覆盖存档。

## 64.6 Milestone 5：Puzzle Vertical Slice

交付一款具备完整闭环的益智游戏，验证 P0。不得把玩法写进公共 Kernel。

验收：

- 桌面和移动浏览器可运行。
- 开始/暂停/继续/结束/重玩。
- 设置、最高分、存档恢复。
- 核心规则纯 Node 测试。
- 生产构建与部署可复现。

## 64.7 Milestone 6：第二款游戏复用验证

选择 Tower Defense 验证 ECS/World/Combat；或 Online Arena
验证联网权威。不能只做第二款换皮 Puzzle。

验收：

- 不修改第一款游戏。
- 不 fork 公共包内部实现。
- 只使用公开 API、模块、Profile、Adapter。
- 第二款游戏提出的公共改动通过 ADR 论证。
- 性能和资源释放有独立基准。

## 64.8 Definition of Ready

一个能力开始实施前必须具备：

- 使用场景与消费者。
- 责任边界和非目标。
- 公开接口草案。
- 生命周期和错误语义。
- 数据/版本策略。
- 测试用例。
- 性能预算（适用时）。
- 上游参考与许可证核查（如有）。

## 64.9 Definition of Done

一个公共能力只有同时满足以下条件才可标记完成：

- 有 ADR 和契约文档。
- 有真实实现，不是空接口。
- 正常、失败、取消、重复调用、边界测试通过。
- 有 Adapter Contract Test（如适用）。
- 有最小示例。
- CI 自动检查。
- 有资源释放和故障恢复。
- 有版本/迁移策略。
- 至少被一个真实游戏使用；稳定公共能力应经第二款不同类型游戏验证。
- 性能指标有实测或明确标注尚未测量。

------------------------------------------------------------------------

# 附录 V1.2-A：核心接口契约

## A.1 Result

``` ts
export type Result<T, E> =
  | { ok: true; value: T }
  | { ok: false; error: E };

export interface AppError {
  code: string;
  message: string;
  retryable: boolean;
  cause?: unknown;
  context?: Readonly<Record<string, string | number | boolean>>;
}
```

## A.2 Clock

``` ts
export interface Clock {
  monotonicNow(): number;
  utcNow(): string;
}

export interface SimulationClock {
  readonly tick: number;
  readonly fixedDeltaSeconds: number;
}
```

## A.3 RandomSource

``` ts
export interface RandomSource {
  nextUint32(): number;
  nextFloat(): number;
  int(minInclusive: number, maxExclusive: number): number;
  fork(streamId: string): RandomSource;
  snapshot(): unknown;
  restore(snapshot: unknown): void;
}
```

## A.4 SaveStore

``` ts
export interface SaveStore {
  read<T>(key: SaveKey): Promise<Result<SaveEnvelope<T> | null, AppError>>;
  write<T>(key: SaveKey, value: SaveEnvelope<T>, expectedRevision?: number):
    Promise<Result<{ revision: number }, AppError>>;
  list(gameId: string): Promise<Result<readonly SaveMetadata[], AppError>>;
  remove(key: SaveKey): Promise<Result<void, AppError>>;
}
```

`expectedRevision` 用于乐观并发控制。写入失败不能覆盖较新的版本。

## A.5 ContentRegistry

``` ts
export interface ContentRegistry {
  get<T>(type: string, id: string): Readonly<T> | undefined;
  has(type: string, id: string): boolean;
  list<T>(type: string): readonly Readonly<T>[];
  readonly version: string;
}
```

注册完成后只读；热更新使用新 Registry
版本，不原地修改正在运行对局的内容定义。

## A.6 NetworkTransport

``` ts
export interface NetworkTransport {
  connect(options: ConnectOptions): Promise<void>;
  send(message: Uint8Array): Result<void, AppError>;
  onMessage(handler: (message: Uint8Array) => void): Unsubscribe;
  onState(handler: (state: ConnectionState) => void): Unsubscribe;
  close(reason?: string): Promise<void>;
}
```

Transport 不解释游戏规则；协议层负责编解码和版本检查。

## A.7 Observability

``` ts
export interface Logger {
  debug(event: string, fields?: LogFields): void;
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
}

export interface Metrics {
  counter(name: string, value?: number, tags?: MetricTags): void;
  gauge(name: string, value: number, tags?: MetricTags): void;
  histogram(name: string, value: number, tags?: MetricTags): void;
}
```

禁止在 Metrics 标签中使用高基数玩家 ID、完整 URL、任意文本或敏感数据。

------------------------------------------------------------------------

# 附录 V1.2-B：模块 Manifest 示例

``` ts
export const puzzleModuleManifest = {
  id: 'com.example.wgs.puzzle',
  version: '1.0.0',
  apiVersion: '^1.0.0',
  environment: ['browser', 'node'],
  requires: [
    { id: 'com.example.wgs.kernel', versionRange: '^1.0.0' },
    { id: 'com.example.wgs.simulation', versionRange: '^1.0.0' },
    { id: 'com.example.wgs.content', versionRange: '^1.0.0' }
  ],
  optional: [
    { id: 'com.example.wgs.replay', versionRange: '^1.0.0' }
  ],
  provides: ['gameplay.board', 'gameplay.score'],
  conflicts: [],
  profileTags: ['local-2d', 'local-turn'],
  startupOrder: 100
} as const;
```

该 Manifest 是设计示例。正式实现必须使用 schema 校验、SemVer
库和构建期静态注册，不能仅靠 TypeScript `as const` 保证运行时安全。

------------------------------------------------------------------------

# 附录 V1.2-C：Game Profile 示例

``` ts
export const localPuzzleProfile = {
  id: 'local-2d-puzzle',
  runtime: {
    environment: 'browser',
    renderer: 'phaser',
    simulation: 'command-step',
    authority: 'local'
  },
  capabilities: [
    'input.pointer',
    'input.keyboard',
    'storage.indexeddb',
    'assets.bundle',
    'audio.web'
  ],
  modules: [
    'kernel',
    'simulation',
    'content',
    'persistence',
    'runtime-phaser',
    'web-input',
    'asset-manager',
    'audio',
    'game-ui',
    'gameplay.board',
    'gameplay.score'
  ],
  quality: {
    deterministicLevel: 'D1',
    replay: false,
    multiplayer: false
  }
} as const;
```

Profile 负责选择能力，不负责定义游戏规则。游戏 Composition Root 将
Profile、模块实例和业务模块组合成实际运行时。

------------------------------------------------------------------------

# 附录 V1.2-D：架构评审清单

## 模块评审

- [ ] 模块有唯一 ID 和版本。
- [ ] Manifest 依赖完整且无循环。
- [ ] 强依赖与可选依赖明确。
- [ ] install/start/stop/dispose 有清晰语义。
- [ ] 启动失败可回滚。
- [ ] 无跨层私有路径导入。
- [ ] 没有隐藏全局状态。

## 模拟与规则评审

- [ ] 规则不依赖 DOM、Renderer 或平台 SDK。
- [ ] 随机源和时间来源显式注入。
- [ ] 命令先验证再提交。
- [ ] 规则事件在提交后发布。
- [ ] 系统调度顺序确定。
- [ ] 非法输入不会部分修改状态。

## 资源与存档评审

- [ ] 每个资源有明确 owner。
- [ ] Scene/World 退出能释放资源。
- [ ] 存档有 schema 和版本。
- [ ] 写入失败保留旧档。
- [ ] 迁移有历史 fixture。
- [ ] 未知新版本不会被旧客户端覆盖。

## 网络与平台评审

- [ ] 权威方明确。
- [ ] 客户端不能决定高价值结果。
- [ ] 命令有身份、序号和幂等策略。
- [ ] 重连恢复流程经过测试。
- [ ] gameId 由可信服务端上下文确定。
- [ ] 支付和奖励处理有幂等约束。

## 工程与交付评审

- [ ] CLI 生成的游戏可运行、可构建、可测试。
- [ ] CI 检查类型、依赖边界、测试和许可证。
- [ ] 公共 API 有版本和迁移说明。
- [ ] 生产构建可追溯到 commit 和内容版本。
- [ ] 性能数据来自目标设备/真实负载，而不是猜测。
- [ ] 第三方源码、素材、字体、音乐许可证分别登记。

------------------------------------------------------------------------

# 附录 V1.2-E：关键取舍与不做清单

| 不做                    | 原因                       | 重新评估触发条件              |
|-------------------------|----------------------------|-------------------------------|
| 一开始拆微服务          | 运维复杂度大于收益         | 独立扩缩容/发布成为真实瓶颈   |
| 所有实体强制 ECS        | 简单玩法成本过高           | 实体规模和性能分析证明需要    |
| 自研渲染引擎            | 不属于独立开发者的优势投入 | 有非常明确的渲染差异化需求    |
| 自研物理引擎            | 维护和验证成本高           | 现有物理库无法满足核心需求    |
| 任意动态 JS 插件        | 安全和版本风险             | 明确 Mod 生态、沙箱和审核机制 |
| 默认支持 MMO            | 世界分区、经济和运营极重   | 有真实用户、容量和商业模型    |
| 全量事件溯源            | 存储、迁移和查询复杂       | 审计/回滚需求超过普通日志能力 |
| 所有功能抽象成 Port     | 产生空洞接口               | 有第二实现或清晰外部边界      |
| 任何情况下都使用 Worker | 消息序列化和调试有成本     | 主线程预算被实际突破          |
| 自动热更新权威规则      | 对局一致性和作弊风险       | 有版本固定和迁移方案          |

------------------------------------------------------------------------

# V1.2 基线架构结论（V1.2.1 补充修订见第 65 章）

Web Game Starter 的最终形态应当是：

**一个小而稳定的
Kernel，一组经过真实消费者验证的基础设施模块，一组按需启用的领域能力，一组独立
Runtime Adapter，以及由 CLI 生成的游戏模板。**

V1.2 把 V1.1 的设计进一步落到了；V1.2.1 再明确了可选 Adapter
的安装、加载和构建边界：

- 模块如何声明、解析、启动、失败回滚和销毁。
- 服务如何注入、Scope 如何拥有和释放资源。
- 命令、事件和状态如何保持一致。
- 主线程、Worker 和服务端如何共享同一套规则契约。
- ECS、地图、存档、资源、内容、网络如何有明确默认实现。
- 平台商业化如何与游戏内核隔离。
- 新游戏如何生成、测试、发布和升级。
- 公共 API 如何长期保持兼容。

## V1.2 的实施边界

V1.2.1
是完整工程设计规格，不代表这些能力已经写成可运行代码。实施时应先完成 P0
的 Kernel、Module Host、Simulation、Content、Phaser
Runtime、资源、输入、音频、存档和 Testkit，再用完整 Puzzle
游戏验证；随后用 Tower Defense 或 Online Arena 验证第二类架构。

**不要以“文档写完”作为框架完成标准。以两个不同类型的真实游戏能够共享同一套公共包、独立升级、通过
CI 和资源/性能验收，作为基础框架成熟的标准。**

------------------------------------------------------------------------

# 65. V1.2.1 修订：可选 Adapter、依赖隔离与按需加载规范

本章是 V1.2.1
的规范性修订。若本章与前文任何“默认引擎/默认依赖”表述冲突，以本章为准。

## 65.1 核心原则

**基础框架只安装通用 Kernel、通用能力和默认 Phaser 2D
Runtime。其他引擎、物理和联网 SDK 均为独立可选 Adapter。**

| 组件            | 包职责                     | 是否进入基础 2D 模板 | 启用条件                                |
|-----------------|----------------------------|---------------------:|-----------------------------------------|
| Phaser          | 默认 2D Runtime Adapter    |                   是 | 新建普通 2D 游戏                        |
| PixiJS          | 替代性 2D Renderer Adapter |                   否 | 项目选择 `2d-pixi` Profile              |
| Three.js        | 3D Runtime Adapter         |                   否 | 项目选择 `3d-three` Profile             |
| Rapier          | 物理引擎 Adapter           |                   否 | 项目选择 `physics-rapier` Capability    |
| Colyseus Client | 多人房间/状态同步 Adapter  |                   否 | 项目选择 `multiplayer-colyseus` Profile |
| Colyseus Server | 服务端房间宿主             |                   否 | 项目部署 Colyseus 权威房间服务          |

不得因为框架“支持”某项能力，就把该能力对应的 npm 包放进根
package.json、基础模板或默认生产 Bundle。

## 65.2 包边界与依赖方向

推荐将契约、实现和游戏组合入口分离：

``` text
packages/
├── kernel/                    # 零游戏引擎依赖
├── contracts/                 # Runtime/Renderer/Physics/Room 等端口
├── simulation/                # 固定步长、命令、时钟、随机数
├── content/                   # 内容 Schema、Manifest、校验
├── persistence/               # 存档契约与通用实现
├── runtime-phaser/            # 默认 2D Adapter
├── runtime-pixi/              # 可选；依赖 PixiJS
├── runtime-three/              # 可选；依赖 Three.js
├── physics-rapier/             # 可选；依赖 Rapier WASM
├── adapter-colyseus/           # 可选；依赖 colyseus.js
└── testkit/                    # Fake/Fixture/Contract Test

apps/
├── game-puzzle/                # 只安装 Phaser 相关包
├── game-3d-runner/             # 安装 Three；需要物理时再装 Rapier
└── game-online-arena/          # 安装所选 Renderer 和 Colyseus Client

servers/
└── colyseus/                   # 可选独立服务端入口，不进入浏览器 Bundle
```

依赖方向必须保持：

``` text
Game Composition Root
   ├── Kernel / Capabilities
   └── Selected Adapters
          ├── Phaser OR PixiJS
          ├── Three.js (3D only)
          ├── Rapier (physics only)
          └── Colyseus (multiplayer only)

Kernel / Domain / Simulation
   └── Contracts only
```

约束：

- `kernel`、`simulation`、`domain` 不得 import
  Phaser、PixiJS、Three.js、Rapier 或 Colyseus。
- `contracts` 只定义接口、稳定 DTO 和生命周期语义，不依赖具体引擎包。
- 每个 Adapter 包只依赖自身所需的第三方 SDK 和公共契约。
- 不允许建立一个 `all-adapters` 包，把所有可选 SDK 重新聚合进来。
- 不允许在公共 `index.ts` barrel 中静态 re-export 所有可选 Adapter。
- 浏览器端包不得依赖 Colyseus Server、数据库驱动或 Node-only 模块。

## 65.3 安装策略：按 Profile 添加包，而不是全量预装

CLI 根据游戏 Profile 生成依赖：

| Profile               | 默认 Adapter | 可选依赖                        |
|-----------------------|--------------|---------------------------------|
| `2d-phaser-local`     | Phaser       | 无                              |
| `2d-pixi-local`       | PixiJS       | 无                              |
| `2d-phaser-online`    | Phaser       | Colyseus Client                 |
| `3d-three-local`      | Three.js     | 无                              |
| `3d-three-physics`    | Three.js     | Rapier                          |
| `3d-three-online`     | Three.js     | Colyseus Client；Rapier 按需    |
| `headless-simulation` | 无 Renderer  | Worker/Node Host 按部署方式选择 |

示例命令（名称为建议的 CLI 语法）：

``` bash
# 默认轻量 2D 工程
wgs create puzzle --profile 2d-phaser-local

# 明确选择 PixiJS，不安装 Phaser Runtime
wgs create visual-game --profile 2d-pixi-local

# 明确选择 3D + 物理
wgs create runner-3d --profile 3d-three-physics

# 明确选择 Phaser 多人房间
wgs create arena --profile 2d-phaser-online
```

包管理约定：

- 根 workspace 可以登记所有 Adapter 的 workspace package
  路径，但这不等于所有游戏都将其列为运行依赖。
- 每个游戏 App 的 `package.json` 只声明当前 Profile 的直接依赖。
- 可选 Adapter 包在自己的 `package.json` 声明对应 SDK 依赖；不要让
  Kernel 反向依赖这些 SDK。
- 共享 lockfile 允许锁定 workspace 中已存在的包版本，但不代表未被 App
  引用的 SDK 会进入该 App 的生产 Bundle。
- 若采用单仓库统一安装，CI 仍必须对每个 App 分别检查依赖图和产物，不得把
  workspace hoisting 误认为运行时依赖隔离。

补充：pnpm Monorepo 的根目录全量 `pnpm install` 可能会安装所有已纳入
workspace 的 Adapter 包及其开发依赖。因此，面向具体游戏的本地开发、CI
和部署应优先使用过滤安装，例如：

``` bash
# 只安装 puzzle App 及其 workspace 依赖，不安装未被它依赖的可选 Adapter
pnpm install --filter @games/puzzle...

# 单独验证 Three Adapter 时，再安装/测试该 Adapter 及其依赖
pnpm install --filter @wgs/runtime-three...
pnpm --filter @wgs/runtime-three test
```

框架维护者可以在专门的 Adapter CI Job 中安装并测试全部 Adapter；
普通游戏开发者不应为了开发一款 Phaser 2D 游戏而下载 Three.js、
Rapier、PixiJS 或 Colyseus。根 `package.json` 也不得把这些 SDK 列为全局
`dependencies` 或 `devDependencies`。

## 65.4 加载策略：构建期选择，运行期懒加载

按需加载分为两个不同问题：

1.  **按需安装**：项目未选择某 Adapter，就不将对应 npm 包声明为该 App
    的依赖。
2.  **按需加载**：项目已安装某 Adapter，但在真正创建对应
    Runtime/Capability 前，不初始化其重资源和运行时对象。

推荐由 CLI 根据 Profile 生成 Composition Root。使用明确的字面量
`import()`，让 Vite 能识别并拆分独立 Chunk：

``` ts
// generated/composition-root.ts
// 此文件由 CLI 根据当前游戏 Profile 生成，不是一个全量通用入口。

export async function createRuntime(profile: GameProfile) {
  switch (profile.runtime) {
    case 'phaser': {
      const adapter = await import('@wgs/runtime-phaser');
      return adapter.createPhaserRuntime();
    }

    case 'pixi': {
      const adapter = await import('@wgs/runtime-pixi');
      return adapter.createPixiRuntime();
    }

    case 'three': {
      const adapter = await import('@wgs/runtime-three');
      return adapter.createThreeRuntime();
    }

    default:
      throw new Error(`Unsupported runtime: ${profile.runtime}`);
  }
}
```

注意：上面的示例表达生成代码的目标形态。CLI 生成的文件只能包含当前 App
已安装的 Adapter 分支。例如 Phaser 游戏的生成文件不应出现
PixiJS、Three.js 的 import
分支。不能依赖运行时变量拼接模块名来赌打包器能正确摇树。

Rapier 和 Colyseus 也采用相同原则：只有对应 Capability 被 Profile
选中、包已安装，生成的 Composition Root 才能 import 对应 Adapter。昂贵的
WASM 初始化、物理 World 创建、网络 Room
连接应在功能真正启动时执行，而不是模块被 import 时执行。

## 65.5 Module Manifest 与缺失依赖处理

每个可选 Adapter 至少声明：

``` ts
interface AdapterManifest {
  id: string;
  version: string;
  kind: 'runtime' | 'renderer' | 'physics' | 'network';
  provides: string[];
  requires: string[];
  conflicts?: string[];
  npmPackages: string[];
  startup: 'eager' | 'on-demand';
  browserOnly?: boolean;
  serverOnly?: boolean;
}
```

规则：

- Profile 声明必需
  Adapter，但包未安装：构建或启动前失败，并给出安装命令。
- Profile 未声明的 Adapter：不安装、不 import、不初始化。
- 可选 Capability 未启用：相关系统不注册，不创建 Worker/World/Socket。
- 运行时环境不支持某项非关键增强：只有 Manifest 明确声明 fallback
  时才允许降级；不能静默伪装为完整支持。
- Adapter 启动失败：释放该 Adapter 已获取的资源，并按 Module Host
  的回滚语义处理。
- Adapter 停止：断开网络、释放 GPU/物理资源、销毁事件订阅和
  Worker，保证可重复启动/销毁。

## 65.6 冲突与替代规则

- `runtime-phaser` 与 `runtime-pixi` 默认互斥：一个游戏只能有一个主 2D
  Presentation Runtime。确有嵌入式特殊需求时，必须单独
  ADR，不得默认双引擎。
- `runtime-three` 与 `runtime-phaser`
  并非同一类互斥：可在产品不同页面或独立游戏模式中共存，但单个游戏场景必须明确主
  Runtime；不要因为共存就同时初始化两个 Renderer。
- `physics-rapier` 不绑定 Three.js。它通过 Physics Port
  工作，渲染器只读取物理状态；未来可被其他 3D Renderer 复用。
- `adapter-colyseus`
  不等于所有游戏都联网。单机游戏不得建立房间、WebSocket 或重连循环。
- Colyseus Client 与 Colyseus Server 分包、分部署；服务端 SDK
  和密钥永远不能进入浏览器 Bundle。

## 65.7 CI 与验收门禁

必须增加以下自动化检查：

| 检查项               | 默认 2D Phaser App |   3D Physics App |               Online App |
|----------------------|-------------------:|-----------------:|-------------------------:|
| 不含 PixiJS          |               必须 |             必须 |                     必须 |
| 不含 Three.js        |               必须 |           不适用 |               按 Profile |
| 不含 Rapier          |               必须 |           不适用 |               按 Profile |
| 不含 Colyseus Client |               必须 | 必须（除非在线） |                   不适用 |
| 不含 Server-only SDK |               必须 |             必须 |       浏览器 Bundle 必须 |
| Adapter 契约测试     |             Phaser |   Three + Rapier | 所选 Renderer + Colyseus |
| 构建产物检查         |               必须 |             必须 |                     必须 |

具体验收：

- 对每个 App 生成依赖清单（例如 `pnpm list --depth ...` 或 lockfile
  分析），验证没有未选择的可选 SDK。
- 对生产 Bundle 生成模块分析报告，验证未选 Adapter 没有进入静态 Chunk
  或动态 Chunk。
- CI 对默认 Phaser 模板执行一次干净安装、类型检查、单测、E2E
  和生产构建。
- Adapter 各自运行契约测试；不得要求 Kernel 测试环境安装所有引擎。
- Profile 变更必须经过 CLI 修改依赖、生成 Composition Root、更新
  lockfile 和 CI
  产物检查，不允许只改一个字符串配置就假装依赖已完成切换。

## 65.8 本次修订的最终决策

**默认 2D 模板 = TypeScript + Phaser + Vite + 通用
Kernel/Capabilities。**

PixiJS、Three.js、Rapier、Colyseus 全部是可选
Adapter/Capability。它们独立封装、独立依赖、独立版本、独立测试；由
CLI/Profile 决定是否安装，由生成的 Composition Root 决定何时加载，由
Module Host 管理生命周期。

这样既保留未来支持
2D、3D、物理和多人游戏的扩展能力，也不会让每一个简单网页游戏都背负全部引擎和
SDK 的依赖、下载体积、初始化成本与升级风险。

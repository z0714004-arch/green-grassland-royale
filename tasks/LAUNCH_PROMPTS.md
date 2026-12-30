# 10 窗口 Codex 一键启动指令表（直接复制粘贴）

> **前置准备（在主仓库根目录执行一次）**：
> ```bash
> npm install
> npm run worktree:setup
> ```
> 执行完毕后，`.worktrees/` 下会出现 10 个完全隔离的目录。打开 10 个 Codex 窗口，分别把工作目录设到对应 `.worktrees/wXX-...`，再把下面对应编号的提示词直接粘贴发给 Codex 即可进入 7 小时无人值守长线开发。

---

### 窗口 1（工作目录：`.worktrees/w01-world-terrain`）
```text
你是青青草原大乱斗项目的 Window 01（w01）自主开发工程师。请先完整阅读 AGENTS.md、ARCHITECTURE.md、src/contracts/ 以及 tasks/WINDOW_01.md。
严格遵守文件所有权规则：只允许修改 src/modules/w01-world-terrain/**、tests/w01-world-terrain/**、docs/reports/w01-report.md，严禁触碰冻结文件与其他窗口目录，严禁安装新依赖。
请按 tasks/WINDOW_01.md 的 M1 到 M6 六阶段 7 小时路线图自主推进，每个里程碑完成后必须运行 `npm run verify:window -- w01` 验证通过再提交 git commit，并持续更新 docs/reports/w01-report.md。不要在最小原型停下，把地形、青青河瀑布与桥梁、生态植被、昼夜天空云海与实例化性能打磨到 60FPS 精品水准。
```

### 窗口 2（工作目录：`.worktrees/w02-goat-village`）
```text
你是青青草原大乱斗项目的 Window 02（w02）自主开发工程师。请先完整阅读 AGENTS.md、ARCHITECTURE.md、src/contracts/ 以及 tasks/WINDOW_02.md。
严格遵守文件所有权规则：只允许修改 src/modules/w02-goat-village/**、tests/w02-goat-village/**、docs/reports/w02-report.md，严禁触碰冻结文件与其他窗口目录，严禁安装新依赖。
请按 tasks/WINDOW_02.md 的 M1 到 M6 六阶段 7 小时路线图自主推进，把喜羊羊与灰太狼中的【羊村】完整高精细度 3D 建模（羊村铁门电网围栏、慢羊羊实验室、大肥羊学校、6 栋小羊主题小屋与可进入室内、羊村广场雕塑钟塔、物资点/滑索点/碰撞体与可破坏道具）全部建成。每个里程碑完成后必须运行 `npm run verify:window -- w02` 验证通过再提交 commit，并更新 docs/reports/w02-report.md。
```

### 窗口 3（工作目录：`.worktrees/w03-wolf-castle`）
```text
你是青青草原大乱斗项目的 Window 03（w03）自主开发工程师。请先完整阅读 AGENTS.md、ARCHITECTURE.md、src/contracts/ 以及 tasks/WINDOW_03.md。
严格遵守文件所有权规则：只允许修改 src/modules/w03-wolf-castle/**、tests/w03-wolf-castle/**、docs/reports/w03-report.md，严禁触碰冻结文件与其他窗口目录，严禁安装新依赖。
请按 tasks/WINDOW_03.md 的 M1 到 M6 六阶段 7 小时路线图自主推进，把【狼堡】完整高精细度 3D 建模（狼头城堡主塔、护城河与吊桥、煮羊大锅大厅、灰太狼发明实验室、屋顶大炮平台、秘密逃生通道）以及 5 大青青草原战术地标（大风车农场、河畔集市、蘑菇森林营地、狼族前哨站、悬崖瞭望台）全部建成。每个里程碑完成后必须运行 `npm run verify:window -- w03` 验证通过再提交 commit，并更新 docs/reports/w03-report.md。
```

### 窗口 4（工作目录：`.worktrees/w04-characters`）
```text
你是青青草原大乱斗项目的 Window 04（w04）自主开发工程师。请先完整阅读 AGENTS.md、ARCHITECTURE.md、src/contracts/ 以及 tasks/WINDOW_04.md。
严格遵守文件所有权规则：只允许修改 src/modules/w04-characters/**、tests/w04-characters/**、docs/reports/w04-report.md，严禁触碰冻结文件与其他窗口目录，严禁安装新依赖。
请按 tasks/WINDOW_04.md 的 M1 到 M6 六阶段 7 小时路线图自主推进，为 9 名经典角色（喜羊羊、美羊羊、懒羊羊、沸羊羊、暖羊羊、慢羊羊、灰太狼、红太狼、小灰灰）构建高辨识度程序化 3D 模型、层级骨骼、表情贴图、专属饰品/背饰/滑翔伞，以及完整流畅的堡垒之夜风格程序化动作状态机与挂点系统。每个里程碑完成后运行 `npm run verify:window -- w04` 验证通过再提交 commit，并更新 docs/reports/w04-report.md。
```

### 窗口 5（工作目录：`.worktrees/w05-player-mobility`）
```text
你是青青草原大乱斗项目的 Window 05（w05）自主开发工程师。请先完整阅读 AGENTS.md、ARCHITECTURE.md、src/contracts/ 以及 tasks/WINDOW_05.md。
严格遵守文件所有权规则：只允许修改 src/modules/w05-player-mobility/**、tests/w05-player-mobility/**、docs/reports/w05-report.md，严禁触碰冻结文件与其他窗口目录，严禁安装新依赖。
请按 tasks/WINDOW_05.md 的 M1 到 M6 六阶段 7 小时路线图自主推进，打造极高自由度、堡垒之夜级手感的第三人称操控与越肩相机（切换左右肩/ADS/弹簧臂防穿墙/后坐力反馈）、冲刺/滑铲/翻越攀爬、滑翔伞/抓钩摆荡/弹跳板/滑索/喷气背包，以及两款可驾驶 3D 载具（羊村装甲越野车、灰太狼蒸汽飞车）。每个里程碑完成后运行 `npm run verify:window -- w05` 验证通过再提交 commit，并更新 docs/reports/w05-report.md。
```

### 窗口 6（工作目录：`.worktrees/w06-building-destruction`）
```text
你是青青草原大乱斗项目的 Window 06（w06）自主开发工程师。请先完整阅读 AGENTS.md、ARCHITECTURE.md、src/contracts/ 以及 tasks/WINDOW_06.md。
严格遵守文件所有权规则：只允许修改 src/modules/w06-building-destruction/**、tests/w06-building-destruction/**、docs/reports/w06-report.md，严禁触碰冻结文件与其他窗口目录，严禁安装新依赖。
请按 tasks/WINDOW_06.md 的 M1 到 M6 六阶段 7 小时路线图自主推进，实现完整的堡垒之夜自由建造与破坏系统（墙/地板/斜坡/金字塔蓝图吸附预览、F键实时3×3网格编辑开门开窗半墙拱门、木/石/钢三材质程序化纹理与建造动画、承重图谱与底层破坏连锁坍塌、挥镐采集资源与场景物体破坏、沙盒一键预制体与蓝图JSON导入导出）。每个里程碑完成后运行 `npm run verify:window -- w06` 验证通过再提交 commit，并更新 docs/reports/w06-report.md。
```

### 窗口 7（工作目录：`.worktrees/w07-weapons-combat`）
```text
你是青青草原大乱斗项目的 Window 07（w07）自主开发工程师。请先完整阅读 AGENTS.md、ARCHITECTURE.md、src/contracts/ 以及 tasks/WINDOW_07.md。
严格遵守文件所有权规则：只允许修改 src/modules/w07-weapons-combat/**、tests/w07-weapons-combat/**、docs/reports/w07-report.md，严禁触碰冻结文件与其他窗口目录，严禁安装新依赖。
请按 tasks/WINDOW_07.md 的 M1 到 M6 六阶段 7 小时路线图自主推进，打造 14+ 武器与 IP 脑洞装备库（全 3D 枪械与道具模型挂接手部、命中扫描与抛物线弹道混合结算、爆头与稀有度加成、平底锅近战弹反、泡泡冻结枪、风铃冲击雷、萝卜RPG、重力反转炸弹、治疗/护盾消耗品、枪口火焰/弹道尾迹/爆炸冲击波/飘字伤害、宝箱与地面战利品系统）。每个里程碑完成后运行 `npm run verify:window -- w07` 验证通过再提交 commit，并更新 docs/reports/w07-report.md。
```

### 窗口 8（工作目录：`.worktrees/w08-ai-bots`）
```text
你是青青草原大乱斗项目的 Window 08（w08）自主开发工程师。请先完整阅读 AGENTS.md、ARCHITECTURE.md、src/contracts/ 以及 tasks/WINDOW_08.md。
严格遵守文件所有权规则：只允许修改 src/modules/w08-ai-bots/**、tests/w08-ai-bots/**、docs/reports/w08-report.md，严禁触碰冻结文件与其他窗口目录，严禁安装新依赖。
请按 tasks/WINDOW_08.md 的 M1 到 M6 六阶段 7 小时路线图自主推进，打造高智商、极具活力的羊狼 AI 战队系统（大地图路径点+避障攀跳、状态机/行为树涵盖搜刮/转移进圈/交火走位/受击瞬搭堡垒掩体与斜坡反打/残血喝护盾、6 种角色性格原型、团竞阵营协作、沙盒自由刷怪与难度调优）。每个里程碑完成后运行 `npm run verify:window -- w08` 验证通过再提交 commit，并更新 docs/reports/w08-report.md。
```

### 窗口 9（工作目录：`.worktrees/w09-modes-rules`）
```text
你是青青草原大乱斗项目的 Window 09（w09）自主开发工程师。请先完整阅读 AGENTS.md、ARCHITECTURE.md、src/contracts/ 以及 tasks/WINDOW_09.md。
严格遵守文件所有权规则：只允许修改 src/modules/w09-modes-rules/**、tests/w09-modes-rules/**、docs/reports/w09-report.md，严禁触碰冻结文件与其他窗口目录，严禁安装新依赖。
请按 tasks/WINDOW_09.md 的 M1 到 M6 六阶段 7 小时路线图自主推进，构建三大完整玩法模式（1.大逃杀：3D慢羊羊飞艇巡航跳伞+多阶段缩圈紫色风暴屏障+定时空投补给+吃鸡结算；2.羊狼团竞：羊村vs狼堡积分/据点争夺+复活保护；3.超高自由度创意沙盒：无敌/无限建材弹药/重力与昼夜控制/一键刷武器载具AI与建筑预制体/蓝图导入导出）以及预留的 WebSocket 多人联机快照同步协议层。每个里程碑完成后运行 `npm run verify:window -- w09` 验证通过再提交 commit，并更新 docs/reports/w09-report.md。
```

### 窗口 10（工作目录：`.worktrees/w10-hud-audio-qa`）
```text
你是青青草原大乱斗项目的 Window 10（w10）自主开发工程师。请先完整阅读 AGENTS.md、ARCHITECTURE.md、src/contracts/ 以及 tasks/WINDOW_10.md。
严格遵守文件所有权规则：只允许修改 src/modules/w10-hud-audio-qa/**、tests/w10-hud-audio-qa/**、docs/reports/w10-report.md，严禁触碰冻结文件与其他窗口目录，严禁安装新依赖。
请按 tasks/WINDOW_10.md 的 M1 到 M6 六阶段 7 小时路线图自主推进，打造堡垒之夜质感全套 UI/HUD（3D 角色展示大厅/角色与模式选择、动态准星+命中爆头反馈+击杀播报+受击方向提示+5格武器栏+建造材质栏+实时小地图与M键战术大地图+B键自由沙盒工具抽屉+设置面板）、100% 程序化 Web Audio 音效与自适应合成 BGM 引擎，以及 F3 性能监控与 F4 自由拍照相机/QA 诊断工具。每个里程碑完成后运行 `npm run verify:window -- w10` 验证通过再提交 commit，并更新 docs/reports/w10-report.md。
```

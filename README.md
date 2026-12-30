# 青青草原大乱斗 · Green Grassland Royale

高自由度 3D 堡垒之夜风格枪战建造游戏（喜羊羊与灰太狼 · 青青草原题材），基于 **Vite + TypeScript + Three.js** 构建，专为 **10 个 Codex 窗口 × 7 小时零冲突并行自主开发** 架构设计。

## 为什么能做到 10 窗口并行 7 小时零冲突？

1. **冻结契约层 (`src/contracts/`) + 冻结核心引擎 (`src/core/`, `src/app/`)**：所有跨模块接口、1000m×1000m 青青草原坐标地图、确定性地形高度函数 `sampleTerrainHeight(x, z)`、事件总线、空间碰撞注册表、模块启动顺序均已提前写定并冻结。
2. **10 个完全互斥的写入目录**：每个窗口 `w01`–`w10` 独占 `src/modules/wXX-<slug>/**`、`tests/wXX-<slug>/**`、`docs/reports/wXX-report.md`，禁止跨目录修改。
3. **10 个独立 Git Worktree + 分支 (`work/w01-...` 到 `work/w10-...`)**：一键生成 10 个独立工作目录，每个 Codex 窗口绑定一个目录，互不锁文件、互不覆盖构建缓存。
4. **自动化越界守卫 (`npm run verify:window -- wXX`)**：每次里程碑提交前自动校验：`git diff` 是否越界修改非授权文件 + `tsc --noEmit` + `vitest` + `vite build`。
5. **一键无冲突合流 (`npm run worktree:merge`)**：7 小时后按序把 10 个分支合入整合分支 `integration/v1`，零文件冲突。

## 朋友端一键开工指南（3 步启动 10 个 Codex 窗口）

```bash
# 1. 克隆仓库并安装依赖（仅需 Node.js >= 20 和 Git）
git clone https://github.com/z0714004-arch/green-grassland-royale.git
cd green-grassland-royale
npm install

# 2. 一键创建 10 个隔离 worktree（自动共享或链接依赖，位于 .worktrees/w01..w10）
npm run worktree:setup

# 3. 打开 10 个 Codex 窗口，分别指向 .worktrees/w01-... 到 .worktrees/w10-...
#    从 tasks/LAUNCH_PROMPTS.md 复制对应窗口的 1~10 号启动指令粘贴即可！
```

## 10 窗口职责分工总览

| 窗口 | 分支 & 目录 | 核心职责 |
| :--- | :--- | :--- |
| **W01** | `work/w01-world-terrain` | 青青草原 1000×1000 地形、青青河与瀑布/木桥、植被岩石花海、昼夜天空盒云海、POI 过渡与实例化优化 |
| **W02** | `work/w02-goat-village` | **羊村完整 3D 建模**：羊村铁门与电网围栏、慢羊羊实验室、大肥羊学校、6 栋小羊主题小屋、广场钟塔与内部家具/可破坏碰撞 |
| **W03** | `work/w03-wolf-castle` | **狼堡完整 3D 建模**（狼头古堡/吊桥护城河/煮羊大锅大厅/发明室/屋顶大炮/密道）+ 5 大草原战术地标 |
| **W04** | `work/w04-characters` | **全员 3D 建模与骨骼动画**：喜羊羊/美羊羊/懒羊羊/沸羊羊/暖羊羊/慢羊羊/灰太狼/红太狼/小灰灰 + 动作状态机/挂点/滑翔伞 |
| **W05** | `work/w05-player-mobility` | 堡垒之夜手感第三人称越肩相机/操控 + 高自由度机动（滑翔/抓钩/弹跳板/滑索/喷气背包/羊村越野车/灰太狼蒸汽飞车） |
| **W06** | `work/w06-building-destruction` | 自由建造系统（墙/地板/斜坡/金字塔）、实时网格编辑（开门/开窗/拱门/半墙）、木/石/钢三材质、结构承重坍塌、镐拆采集 |
| **W07** | `work/w07-weapons-combat` | 14+ 武器与 IP 脑洞道具（突击步枪/霰弹/狙击/RPG/加特林/平底锅弹反/泡泡冻结枪/风铃冲击雷/重力炸弹/补给箱与弹道特效） |
| **W08** | `work/w08-ai-bots` | 高智商羊狼 AI 战队（寻路/掩体/遇袭瞬搭堡垒掩体/6 种性格原型/缩圈转移/搜刮与团竞协作） |
| **W09** | `work/w09-modes-rules` | 三大模式（大逃杀飞艇跳伞+缩圈毒雾+空投 / 羊狼团竞 / 无限自由建造沙盒与蓝图导入导出）+ 联机协议层预留 |
| **W10** | `work/w10-hud-audio-qa` | 风格化主界面/HUD/实时小地图与大地图/沙盒召唤面板 + 100% 程序化 Web Audio 音效与 BGM + 性能与 QA 调试器 |

## 常用命令

```bash
npm run dev                      # 本地启动预览 (http://127.0.0.1:5173)
npm run typecheck                # 全量 TypeScript 严格检查
npm test                         # 运行 Vitest 测试集
npm run build                    # 生产构建校验
npm run verify:window -- w01     # 校验单个窗口的越界守卫 + 类型 + 测试 + 构建
npm run worktree:status          # 查看 10 个窗口分支提交进度
npm run worktree:merge           # 7 小时后一键零冲突合流全部 10 个窗口
```

# 🌙 夜光酒馆 · Antigravity 开箱安装与管理指南 (`AGENT_INSTALL.md`)

> 无论你是人类玩家直接上手，还是把仓库交给 Antigravity / Codex 等 AI Agent 帮你一键部署与管理，按下面步骤即可零依赖开箱即玩。

---

## 一、零依赖一键启动（Windows / macOS / Linux）

### 前置条件
1. **Node.js 18+**（无需 `npm install`，本项目全量使用 Node.js 原生内置模块，无任何第三方 npm 依赖）。
2. **Antigravity CLI (`agy`)**：
   - 未安装或未登录时，在终端运行一次 `agy` 完成 Google 账号登录即可。

### 启动方式
- **Windows**：双击根目录 [`start-mobile.bat`](./start-mobile.bat)（会自动运行体检、启动本地酒馆服务，并弹出独立简洁的桌面应用窗口；同时在控制台与终端打印手机扫码二维码）。
- **macOS / Linux**：终端运行 `./start.sh` 或 `node start-desktop.mjs`。
- **仅启动后台服务（搭配 Antigravity 侧边浏览器使用）**：
  ```bash
  node web/server.mjs
  ```
  然后在 Antigravity 中打开 `http://localhost:3210` 即可边改档案、边在侧边栏实时游玩。

---

## 二、手机局域网免配对码接入

1. 电脑开热点，或让手机与电脑连在同一个 Wi-Fi / 局域网下。
2. 用手机相机或微信扫描电脑桌面窗口**右上角 📋 -> 控制台**（或启动黑窗终端里）的局域网二维码。
3. **无手工配对码**：手机首次打开网页会自动进入柔和等待页；电脑端顶部会立刻弹出实时提醒条（`⭐ 永久授权` / `仅本次允许` / `拒绝`）。
4. 电脑端点击 **`⭐ 永久授权`** 后，授权凭据会按设备维度写入 Cookie，同一台手机的各浏览器即可免重复扫码，支持多台设备同时在线游玩与改名/撤销。

---

## 三、兼容导入 SillyTavern 角色卡 / 世界书 / 预设

支持 **Web 界面一键导入** 与 **Agent 命令行导入** 两种方式：
- **Web 导入**：点开右上角 `📋 人物 -> 导入酒馆角色卡`，或 `📋 预设 -> 导入预设 JSON`。
- **Agent 命令行导入**：
  ```bash
  node scripts/import-card.mjs path/to/character.png
  node scripts/import-card.mjs path/to/preset.json
  ```
- **防删改与备份**：所有原始导入文件都会完整保留在 `imports/` 目录；解析后的 Markdown 角色卡、多开场白 `greetings` 与内嵌世界书会落地到 `characters/npcs/` 与 `world/`，并在发现不支持扩展字段时给出明确提示。

---

## 四、给 Antigravity Agent 的专属接管提示

如果你正在一个专属的 Antigravity 项目会话中管理本酒馆，项目内置了技能 [`tavern-manager`](.agents/skills/tavern-manager/SKILL.md)：
1. 运行 `node web/doctor.mjs --json` 做完整环境体检。
2. 运行 `node web/server.mjs` 启动服务，并通过内置浏览器打开 `http://localhost:3210`。
3. 如需批量新建角色卡、改写世界书、导入 `.png`/`.json` 卡包或切换跑团规则，直接遵循 `tavern-manager` 技能操作即可。

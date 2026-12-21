# GravityTavern · Antigravity 开箱安装与管理指南 (`AGENT_INSTALL.md`)

> 无论你是人类玩家直接上手，还是把仓库交给 Antigravity / Codex 等 AI Agent 帮你一键部署与管理，按下面步骤即可零依赖开箱即玩。

---

## 一、零依赖一键启动（Windows / macOS / Linux）

### 前置条件
1. **Node.js 18+**（无需 `npm install`，本项目全量使用 Node.js 原生内置模块，无任何第三方 npm 依赖）。
2. **只有使用反重力订阅生成时才需要官方 agy。** API 和本地阅读都不需要 CLI。

### Agent 代装流程

1. 在项目根目录运行 `node --input-type=module -e "import {resolveAgyBinary} from './web/agy.mjs'; console.log(Boolean(resolveAgyBinary()))"`。不要只查 PATH。
2. 缺少组件时告诉用户「使用反重力订阅需要安装官方 agy 命令行组件，已有登录通常可以复用。我可以帮你安装，也可以选择配置 API 或先在本地阅读。」让用户选择。已有明确授权时直接执行所选方式。
3. 选代装后，Windows 运行 `node scripts/setup.mjs --install-agy --no-launch`，macOS 和 Linux 按 [Google 官方安装页](https://antigravity.google/docs/getting-started/?tab=cli) 执行 Unix 安装命令，接着运行 `node scripts/setup.mjs --no-launch`。检测已授权就直接启动。若需登录，让用户在本机完成官方授权。安装失败先说明原因，不循环重装。
4. 用户选 API 或本地阅读时，启动桌面版，在缺少 CLI 时弹出的窗口中选择对应入口。API 配置由用户直接在本机填写。不要询问密钥、读取令牌或代为发送测试请求。若 Agent 在非交互终端安装，请给用户打开本机桌面启动入口。
5. Windows 桌面窗口右上角可收至托盘，双击图标恢复。连接手机面板与托盘右键菜单可限时防止空闲休眠。请保留启动终端，退出服务会释放防休眠请求。

### 启动方式
- **Windows**：双击根目录 [`start-mobile.bat`](./start-mobile.bat)（会自动运行体检、启动本地酒馆服务，并弹出独立简洁的桌面应用窗口；同时在控制台与终端打印手机扫码二维码）。
- **macOS / Linux**：终端运行 `./start.sh` 或 `node start-desktop.mjs`。
- **仅启动后台服务（搭配 Antigravity 侧边浏览器使用）**：
  ```bash
  node web/server.mjs
  ```
  然后在 Antigravity 中打开 `http://localhost:3210` 即可边改档案、边在侧边栏实时游玩。

---

## 二、手机局域网扫码接入

1. 电脑开热点，或让手机与电脑连在同一个 Wi-Fi / 局域网下。
2. 用手机相机或微信扫描电脑桌面窗口**右上角 📋 -> 控制台**（或启动黑窗终端里）的局域网二维码。
3. 核对手机和电脑的四位配对码，在电脑页面或终端批准。例如申请 #1 可输入 `y 1` 记住浏览器、`o 1` 仅本次、`n 1` 拒绝。
4. 授权凭据保存在该浏览器的 Cookie 中。更换浏览器、访问地址或清除 Cookie 后可能需要重新批准。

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

[English](./README.md) · [简体中文](./README.zh-CN.md) · [日本語](./README.ja.md)

# 引力酒馆 · GravityTavern

> **电脑放桌上，手机带上床。用已有的 Antigravity 订阅额度，躺着接着玩。**

睡前还想接着跑两回合？手机不用装应用，也不用再配 API 密钥。

1. 启动酒馆。若未检测到官方 agy，选择安装 CLI、配置 API 或本地阅读。订阅通道优先复用已有登录。
2. 手机连到同一局域网或电脑热点，用相机扫码，在浏览器里打开酒馆。
3. 核对配对码，在电脑终端批准。用自己的手机可以选「记住浏览器」，以后用同一浏览器打开同一地址就能接着玩，直到授权失效。

游戏时电脑要保持开机、联网并运行酒馆，屏幕可以关，电脑不能睡眠。宿舍 Wi-Fi 如果禁止设备互访，可以换用电脑热点。可用模型和额度以你的订阅为准。

Windows 桌面版可在「连接手机」面板选择防休眠 1、2 或 4 小时。右上角向下箭头收至托盘，双击图标恢复，右键退出。请保留启动终端。合盖或手动睡眠仍会中断连接。

## 只有 API，也能玩

缺少 CLI 时，直接在启动窗口点击「配置 API」。Windows 上若已安装 CLI 也想改用 API，可先关闭酒馆，双击 `scripts/start-api.cmd`，依次输入完整的 Chat Completions 地址（如 `https://example.com/v1/chat/completions`）、模型 ID 和密钥。脚本隐藏密钥输入，不把它写进存档。其他系统请为当前进程设置 `GT_ENGINE=api`、`GT_API_URL`、`GT_API_MODEL` 和 `GT_API_KEY`，运行 `node start-desktop.mjs`。需要 Node.js 18+，无需安装 agy。仅本机回环地址允许 HTTP 和空密钥。

API 模式使用酒馆文本模式，整段返回，不启用 Agent 工具。发送时，所选服务会接收提示词及相关角色、世界书和剧情上下文，可能另外收费。只连接你信任的服务。不会在订阅用完时自动切换。关闭服务后用平时的快捷方式启动即可切回反重力。

---

## 🤖 给 AI Agent 的一键安装与接管指令（AI Quickstart）

> **如果你是用户用来安装或接管本项目的 AI Agent（Antigravity / Codex / Claude Code / Cursor），请按以下步骤直接执行：**

1. **零 npm 依赖校验**：确认本机已安装 **Node.js 18+**，无需运行 `npm install`，直接执行体检：
   ```bash
   node web/doctor.mjs --json
   ```
2. **一键初始化纯净工作区并生成桌面图标**：
   - **Windows (PowerShell)**:
     ```powershell
     powershell -ExecutionPolicy Bypass -File scripts/install.ps1 -NoLaunch
     ```
     若缺少 agy，请先说明订阅通道需要官方组件，按 [Agent 安装指南](AGENT_INSTALL.md) 提供代装、API 或本地阅读选择。用户同意代装后由 Agent 加上 `-InstallAgy` 执行。
   - **macOS / Linux**:
     ```bash
     chmod +x start.sh scripts/install.sh && ./scripts/install.sh --no-launch
     ```
   - `scripts/setup.mjs` 会自动灌入**纯净无预设剧本/无预设角色数据的空白酒馆壳**（`templates/starter/`）、生成自定义 `.ico`/`.svg` 图标，并在桌面生成启动快捷方式 **`引力酒馆 GravityTavern`**。
3. **启动与接入界面**：
   - 启动独立桌面应用窗与局域网扫码服务：`node start-desktop.mjs`
   - 或后台运行 `node web/server.mjs`，并在 Antigravity 侧边内置浏览器打开 `http://localhost:3210`。
   - 需要代理建卡、导入 SillyTavern `.png`/`.json` 或操作世界书时，请读取 [`.agents/skills/tavern-manager/SKILL.md`](./.agents/skills/tavern-manager/SKILL.md)。

---

## ✨ 核心特色与优势

- **🛡️ 不用反代 · 直连官方 `agy` 订阅（零依赖）**：
  - 直接通过官方本地 `agy CLI` 使用你的 Antigravity 订阅额度畅玩酒馆，**无需第三方反代、无需提取/中转凭证**；
  - 全站仅使用 Node.js 原生内置模块；单次直出仅 1 次 CLI 调用，整合 Gemini 4（Carbon / Neon / Hydrogen / Orchestrator）、Gemini Helium 与 Claude 5.5 全系列共 23 个模型与思考档位，彻底消除参数冲突卡死。
- **📱 电脑开热点 / 手机 & 平板扫码直连（终端或窗口核对配对码）**：
  - 针对手机与平板（含较老款 Android 平板 WebView / 旧版 iPad）做了 ES2018 语法兼容、原生 Gzip 压缩传输与专门的平板双栏/宽屏断点适配；
  - 终端输出高对比度双空格 ANSI 块二维码 + 网卡编号切换（输入 `2` 等即可切换 Wi-Fi 网卡），扫码直达网页；
  - 核对手机和电脑上的四位配对码，在电脑窗口批准或在终端输入申请编号对应的命令。例如申请 #1 可输入 `y 1` 记住浏览器、`o 1` 仅本次、`n 1` 拒绝。更换浏览器或清除 Cookie 后需要重新批准。
- **🛡️ 纯 Markdown 本地创作主权（可与现有酒馆 / Obsidian 共存）**：
  - 所有对话实录、人物卡与世界书全部以人类可读的纯 `.md` 文件保存在本地磁盘，不受第三方云端审核抹杀与平台格式锁死；
  - 默认出厂为**完全干净的空酒馆壳**（已清理所有第三方模组与预置剧本人物，无许可版权隐患），开箱即可导入自己的角色与世界书。
- **🌿 任意轮次平行分叉 + 滑块直达跳轮 + 无损回退/重写**：
  - 长剧情想试不同选择？在任意历史回合点 **`🌿 分叉`** 即可从该轮现场开出一支全新平行存档；
  - 点底部 **`📍 跳轮`**（或顶部轮次徽章），滑块拖动或输入数字即可秒级定位到任意回合（已归档轮次自动联动历史查看器）。
- **🎭 兼容 SillyTavern 角色卡 / 世界书 / 预设 + 三套视觉皮肤 + 多语言 UI**：
  - 原生零依赖解析 PNG（`ccv3`/`chara`）与 JSON 角色卡、多开场白 `< 1/N >` 切换、内嵌 `character_book` 及约束预设，原卡自动保留在 `imports/`；
  - 支持 **📖 书房阅读**（默认衬线长文）、**🎭 轻视觉小说**、**🎲 TRPG 跑团卷宗** 与 **🌐 简中 / English / 日本語** 一键切换。
- **🎲 CoC 7e / D&D 5e 真随机骰盘 + 保留数据一键更新**：
  - 底部紧凑显示 `HP / SAN / MP` 快捷面板、CoC 基础技能默认值自动检索；
  - 日后新版发布时运行 `update.bat` / `node scripts/update.mjs` 或在 `控制台` 点击更新，自动备份配置并 **100% 跳过保留所有个人存档**。

---

## 🚀 人类玩家 30 秒开箱启动

- **Windows 懒人包（推荐）**：在 [GitHub Releases](https://github.com/1200r3/GravityTavern/releases/latest) 下载 **[`GravityTavern-Setup.exe`](https://github.com/1200r3/GravityTavern/releases/latest)** 双击运行，自动检测 Node.js、解压安装并在桌面生成图标 **`引力酒馆 GravityTavern`**，开箱即用。
- **源码启动**：确保已安装 Node.js 18+ ，订阅模式需要官方 agy -> 双击根目录 [`install.bat`](./install.bat)（或 macOS/Linux 运行 `./scripts/install.sh`）。

---

## 📄 开源协议与检索关键词

基于 [MIT License](./LICENSE) 开源；核心引擎与工具均为原创零依赖实现，欢迎 Star 🌟 与 PR！

<sub>检索关键词：反重力酒馆 · 引力酒馆 · GravityTavern · 不用反代酒馆 · agy 订阅直连 · 免反代 AI 酒馆 · 手机连电脑酒馆 · 平板酒馆 · SillyTavern 兼容 · 本地 Markdown 角色扮演 · CoC 7e / D&D 5e 跑团</sub>

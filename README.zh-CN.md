[English](./README.md) · [简体中文](./README.zh-CN.md) · [日本語](./README.ja.md)

# 🌌 引力酒馆 · GravityTavern

> **电脑放桌上，手机/平板带上床。原生接入你的 Antigravity (`agy`) 订阅额度，不用反代，零依赖，躺着自由玩 AI 酒馆与跑团。**

![Version: v4.2.0](https://img.shields.io/badge/Release-v4.2.0-7c5cff.svg) ![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg) ![Node.js >= 18](https://img.shields.io/badge/Node.js-%E2%89%A518-brightgreen.svg) ![Dependencies: Zero](https://img.shields.io/badge/Dependencies-0%20npm%20packages-orange.svg) ![6 种语言](https://img.shields.io/badge/%E7%95%8C%E9%9D%A2%E8%AF%AD%E8%A8%80-6%20%E5%9B%BD%E8%AF%AD%E8%A8%80-informational.svg)

睡前想接着跑两回合，不想折腾反代、不想再额外充 API、也不想在手机上装一堆 App？  
**引力酒馆（GravityTavern）** 直接接入你电脑上原本就登录好的官方 **Antigravity (`agy`) CLI** 订阅额度，打开手机或平板浏览器扫码即连，像翻电子书一样躺在床上自由畅玩角色扮演与 TRPG 跑团。

---

## 🚀 30 秒下载开玩（`v4.2.0`）

下方任选一包均内置全部 **6 种界面语言**（简中 / English / 日本語 / Français / Русский / Deutsch），仅需 **Node.js 18+**，**无需 `npm install`**。

| 默认启动语言 | Windows 一键安装包（推荐） | 跨平台纯净便携包 |
| --- | --- | --- |
| 跟随浏览器 | [GravityTavern-Setup.exe](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-Setup.exe) | [GravityTavern-v4.2.0-zero-dep.zip](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-v4.2.0-zero-dep.zip) |
| English | [GravityTavern-Setup-en.exe](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-Setup-en.exe) | [GravityTavern-v4.2.0-zero-dep-en.zip](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-v4.2.0-zero-dep-en.zip) |
| 日本語 | [GravityTavern-Setup-ja.exe](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-Setup-ja.exe) | [GravityTavern-v4.2.0-zero-dep-ja.zip](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-v4.2.0-zero-dep-ja.zip) |

- 校验文件：[SHA256SUMS.txt](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/SHA256SUMS.txt) · 全部版本：[GitHub Releases](https://github.com/1200r3/GravityTavern/releases/latest)
- **源码启动（Windows / macOS / Linux）**：确保已安装 **Node.js 18+**（订阅通道使用官方 `agy`），Windows 双击 [`install.bat`](./install.bat)，macOS / Linux 运行 `./scripts/install.sh`。

---

## 🛏️ 躺床上玩酒馆，只需 3 步

手机不用装应用，也不用再配 API 密钥：

1. **电脑启动酒馆**：优先直接复用你已有的官方 `agy` 登录。（若电脑暂未装 `agy`，启动窗会提供安装官方 CLI、配置 API 或本地阅读三种选择。）
2. **手机 / 平板扫码直达**：连到同一局域网或电脑热点，用相机扫屏幕/终端二维码，浏览器直接打开酒馆。
3. **核对配对码一键批准**：核对手机和电脑上的 4 位配对码，在电脑弹窗点击批准或在终端输入命令（如申请 `#1`：`y 1` 记住浏览器、`o 1` 仅本次、`n 1` 拒绝）。记住后，授权有效期内同浏览器打开同一地址直接续玩。

> **床头续航小贴士**：
> - 游戏时电脑保持开机、联网并运行酒馆即可，**显示器可以关掉**。
> - **Windows 桌面版**可在「连接手机」面板或托盘右键开启 **1 / 2 / 4 小时防自动休眠**，点窗口右上角向下箭头即可**收纳进系统托盘**（双击恢复，请保留启动终端；手动睡眠、合盖或关机会中断连接）。
> - 宿舍 / 校园 Wi-Fi 若禁止设备互访，打开电脑自带移动热点并在二维码面板切到热点网卡即可。

---

## ✨ 为什么大家会喜欢引力酒馆？

- **🪪 原生直连 Antigravity (`agy`) 订阅，不用反代**：
  - 直接通过本机官方 `agy CLI` 使用你现有的订阅额度畅玩酒馆，**无需搭建反代、不碰灰产抓包中转、无额外 API 转发成本**；
  - 全站仅用 Node.js 原生内置模块，单次直出仅 1 次 CLI 调用，内置 Gemini 4（Carbon / Neon / Hydrogen / Orchestrator）、Gemini Helium 与 Claude 5.5 共 **23 个模型与思考档位**，自动规避参数冲突。
- **🔀 多故事并行生成（v4.2 新特性）**：
  - 故事 A 正在后台写大段剧情时，可以直接切到故事 B 继续发消息！侧栏实时显示每个故事的生成进度、未读新回复与失败状态，重试严格绑定原故事不串档。
- **📖 书籍级阅读排版 + 不抢滚动条 + 断线核对回执**：
  - 流式输出和回复写完时**不再强制跳到底部**，按故事记住当前阅读位置，长文沉浸感拉满；
  - Wi-Fi 短暂抖动时提示重连状态，恢复后自动核对发送回执，减少误重发。
- **📱 手机 & 平板深度适配（旧款设备也能丝滑进）**：
  - 前端全部遵循 ES2018 语法并开启原生 Gzip 压缩、触屏防误放大与手机/平板/桌面专属断点，兼容 iPhone、Android 手机、iPad 及较老款 Android 平板 WebView；
  - 支持终端高对比度二维码与多网卡一键切换。
- **🛡️ 纯本地 Markdown 创作主权 + 纯净空壳**：
  - 所有剧情实录、人物卡、世界书均以人类可读的纯 `.md` 存在自己硬盘（`sessions/`、`characters/`、`world/`），不怕平台删档或格式锁死，可与 SillyTavern / Obsidian 和平共存；
  - 出厂为**100% 纯净空酒馆壳**（零预置版权剧本与角色），零依赖直接导入 SillyTavern V1/V2/V3 PNG（`ccv3`/`chara`）与 JSON 角色卡、多开场白 `< 1/N >`、世界书与预设（原文件留存 `imports/`）。
- **🌿 任意回合分叉 + 跳轮滑块 + 真随机 CoC / D&D 跑团**：
  - 长剧情想试不同分支？任意历史回合点 **`🌿 分叉`** 立刻开出独立平行存档；点 **`📍 跳轮`** 拖动滑块或输入数字秒达任意回合（含归档章节）；
  - 内置 `crypto.randomInt` 真随机骰盘、底部紧凑 `HP / SAN / MP` 快捷栏、CoC 基础技能默认值自动检索。
- **🎨 三套皮肤 + 6 国语言 + 保留存档安全更新**：
  - **📖 书房阅读**（默认衬线长文）、**🎭 轻视觉小说**、**🎲 TRPG 跑团卷宗**随心切换，原生控件自动同步明暗配色；界面支持 **简体中文 / English / 日本語 / Français / Русский / Deutsch**；
  - 运行 `update.bat` / `node scripts/update.mjs` 或控制台更新时自动备份配置，完整保留你的所有角色、世界书、存档与可编辑预设。

---

## 🤖 给 AI Agent 的一键安装与接管指令（AI Quickstart）

> **如果你是用户用来安装或接管本项目的 AI Agent（Antigravity / Codex / Claude Code / Cursor），请按以下步骤执行：**

1. **零 npm 依赖体检**（确认 Node.js 18+）：
   ```bash
   node web/doctor.mjs --json
   ```
2. **一键初始化纯净工作区并生成桌面图标**：
   - **Windows (PowerShell)**：
     ```powershell
     powershell -ExecutionPolicy Bypass -File scripts/install.ps1 -NoLaunch
     ```
     若缺少 `agy`，请先说明订阅通道需要官方组件，按 [Agent 安装指南](./AGENT_INSTALL.md) 提供代装、API 或本地阅读选择；获用户同意后加 `-InstallAgy` 执行。
   - **macOS / Linux**：
     ```bash
     chmod +x start.sh scripts/install.sh && ./scripts/install.sh --no-launch
     ```
3. **启动与接管工作区**：
   - 启动独立桌面应用窗与局域网扫码服务：`node start-desktop.mjs`
   - 或后台运行 `node web/server.mjs`，并在侧边浏览器打开 `http://localhost:3210`。
   - 代理建卡、导入 SillyTavern `.png`/`.json` 或编辑世界书时，请读取 [`.agents/skills/tavern-manager/SKILL.md`](./.agents/skills/tavern-manager/SKILL.md)。

---

## 🔌 备选模式：没有 CLI，用 API 也能玩

如果暂时没装 `agy`，或想临时接其他 Chat Completions 接口：

- 启动未检测到 CLI 时，直接在引导窗口点 **「配置 API」** 即可。
- Windows 若已装 `agy` 想临时切 API：先关闭酒馆，双击 `scripts/start-api.cmd`，按提示填入完整的 Chat Completions 地址（如 `https://example.com/v1/chat/completions`）、模型 ID 与密钥（密钥输入隐藏且不写入存档）。
- 其他系统可为当前进程设置 `GT_ENGINE=api`、`GT_API_URL`、`GT_API_MODEL`、`GT_API_KEY` 后执行 `node start-desktop.mjs`（需 Node.js 18+；仅本机回环地址允许 HTTP 与空密钥）。
- **注意事项**：API 模式使用整段文本返回、不启用 Agent 工具；所选服务会收到提示词及相关角色、世界书与剧情上下文，可能另行收费，请仅连接可信服务。订阅额度用完**不会**自动切到 API；关闭后按正常方式启动即可切回 Antigravity CLI。

---

## 📄 开源协议与检索关键词

基于 [MIT License](./LICENSE) 开源；核心引擎与工具均为原创零依赖实现，欢迎 Star 🌟、提 Issue 与 PR！

<sub>检索关键词：反重力酒馆 · 引力酒馆 · GravityTavern · 原生接入反重力 · agy 订阅畅玩酒馆 · 躺在床上玩酒馆 · 不用反代 AI 酒馆 · 手机连电脑酒馆 · 平板酒馆 · 多故事并行 · SillyTavern 兼容 · 本地 Markdown 角色扮演 · CoC 7e / D&D 5e 跑团</sub>

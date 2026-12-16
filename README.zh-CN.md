[English](./README.md) · [简体中文](./README.zh-CN.md) · [日本語](./README.ja.md)

# 🌌 引力酒馆 · GravityTavern (`AgyTavern`)

> **专为 Google Antigravity (`agy`) 打造的零依赖本地桌面与手机局域网 Markdown 酒馆**  
> **纯净空壳 · 纯本地 Markdown 创作主权（防删档）· 手机扫码命令行/窗口双向授权 · SillyTavern 卡包兼容 · 真随机跑团工作台**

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
     *(若体检提示 `agy.ok === false`，请引导用户运行 `irm https://antigravity.google/cli/install.ps1 | iex; agy` 完成官方 CLI 安装与登录，或在用户确认后加 `-InstallAgy`；严禁绕过鉴权。)*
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

- **🪪 原生直连 Antigravity (`agy`)，极简零依赖**：全站仅使用 Node.js 原生内置模块；单次直出仅 1 次 CLI 调用，整合 Gemini 4（Carbon / Neon / Hydrogen / Orchestrator）与 Claude 5.5 全系列模型与思考档位，彻底消除参数冲突卡死。
- **📱 电脑开热点 / 局域网扫码，命令行 & 窗口双向免配对码授权**：
  - 终端输出高对比度双空格 ANSI 块二维码 + 网卡编号切换（输入 `2` 等即可切换 Wi-Fi 网卡），手机扫码直达网页；
  - 手机首次接入时，**电脑桌面窗口弹窗**与**命令行终端**同时弹出授权提示（终端输入 `y` 永久授权 / `o` 仅本次 / `n` 拒绝，或直接在弹窗一键点击），同设备多浏览器免重扫，支持多台移动设备同时在线与撤销管理。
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
- **源码启动**：确保已安装 Node.js 18+ 与 `agy` CLI 并登录一次 -> 双击根目录 [`install.bat`](./install.bat)（或 macOS/Linux 运行 `./scripts/install.sh`）。

---

## 📄 开源协议

基于 [MIT License](./LICENSE) 开源；核心引擎与工具均为原创零依赖实现，欢迎 Star 🌟 与 PR！

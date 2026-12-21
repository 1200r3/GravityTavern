[English](./README.md) · [简体中文](./README.zh-CN.md) · [日本語](./README.ja.md)

# 🌌 GravityTavern (`引力酒馆`)

> **Leave your PC on the desk, take your phone or tablet to bed.**  
> **A native Antigravity (`agy`) subscription Markdown AI Tavern & TRPG workbench — no reverse proxy, no extra API bills, zero npm dependencies.**

![Version: v4.2.0](https://img.shields.io/badge/Release-v4.2.0-7c5cff.svg) ![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg) ![Node.js >= 18](https://img.shields.io/badge/Node.js-%E2%89%A518-brightgreen.svg) ![Dependencies: Zero](https://img.shields.io/badge/Dependencies-0%20npm%20packages-orange.svg) ![Languages: 6](https://img.shields.io/badge/UI%20Languages-6-informational.svg)

Want to play a few more turns before sleep without installing a phone app, setting up reverse proxies, or paying for separate API keys?  
**GravityTavern** connects straight to your existing official **Antigravity (`agy`) CLI** subscription on your desktop and streams a clean, book-like reading & roleplay UI to your phone or tablet over LAN or hotspot.

---

## 🚀 30-Second Install (`v4.2.0`)

Every package below includes all **6 UI languages** (`简体中文 / English / 日本語 / Français / Русский / Deutsch`) and requires **Node.js 18+** (zero `npm install`).

| Default Startup Language | Windows One-Click Installer | Cross-Platform Portable ZIP |
| --- | --- | --- |
| Auto (Follow Browser) | [GravityTavern-Setup.exe](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-Setup.exe) | [GravityTavern-v4.2.0-zero-dep.zip](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-v4.2.0-zero-dep.zip) |
| English | [GravityTavern-Setup-en.exe](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-Setup-en.exe) | [GravityTavern-v4.2.0-zero-dep-en.zip](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-v4.2.0-zero-dep-en.zip) |
| 日本語 | [GravityTavern-Setup-ja.exe](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-Setup-ja.exe) | [GravityTavern-v4.2.0-zero-dep-ja.zip](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-v4.2.0-zero-dep-ja.zip) |

- Checksums: [SHA256SUMS.txt](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/SHA256SUMS.txt) · All versions: [GitHub Releases](https://github.com/1200r3/GravityTavern/releases/latest)
- **From source (macOS / Linux / Windows)**: Ensure **Node.js 18+** is installed (subscription mode uses official `agy`), then run `./scripts/install.sh` (macOS/Linux) or double-click `install.bat` (Windows).

---

## 🛏️ Play from Bed in 3 Steps

No phone app, no cloud sync account, no API key setup needed:

1. **Start GravityTavern on your PC**: It automatically reuses your valid official `agy` login. (If `agy` isn't installed yet, the startup screen lets you install the official CLI, configure a Chat Completions API, or browse locally.)
2. **Scan from your phone or tablet**: Connect to the same Wi-Fi or your PC's mobile hotspot, scan the QR code, and open the page in any browser.
3. **Verify & approve**: Match the 4-digit pairing code shown on both devices, then approve in the desktop window or terminal (for request `#1`: `y 1` remembers this browser, `o 1` allows this session only, `n 1` denies).

> **Bedside tips**:
> - Keep the computer powered on, online, and running GravityTavern — **you can turn off the monitor**.
> - On **Windows**, open the **Connect Phone** panel (or right-click the tray icon) to **prevent idle sleep for 1, 2, or 4 hours**, and click the top-right down arrow to **minimize to the system tray** (double-click tray icon to restore; leave the launch terminal open; closing the lid or manual sleep will still pause connections).
> - If dorm/campus Wi-Fi isolates devices, switch to your PC's built-in hotspot and switch network QR codes inside the panel.

---

## ✨ Core Highlights

- **🪪 Native Official `agy` Subscription · No Reverse Proxy**: Connects directly to your authenticated local `agy CLI` — no grey reverse-proxy gateways, no token extraction, and no extra relay fees. One-call Tavern mode keeps quota usage lean, covering all **23 model + tier options** (`Gemini 4 Carbon / Neon / Hydrogen`, `Gemini Helium`, `Orchestrator`, and `Claude Opus / Sonnet 5.5`) with zero conflicting `--effort` crashes.
- **🔀 Multi-Story Parallel Generation**: While Story A is generating a long chapter in the background, switch straight to Story B and keep playing. The sidebar tracks each story's live progress, unread replies, and independent retry state.
- **📖 Book Typography, No Forced Scroll-Jump & Reconnect Receipts**: Streaming text and completed replies never hijack your scroll position — each story remembers where you were reading. If Wi-Fi blips, the UI shows reconnect status and verifies send receipts to reduce accidental duplicate sends.
- **📱 Phone & Tablet Ready (Even Older WebViews)**: Built with ES2018-safe vanilla frontend JS, native HTTP Gzip compression, touch zoom guards, and dedicated phone / tablet / desktop responsive layouts — smooth on iPhones, Android phones, iPads, and older Android tablets.
- **🛡️ Local-First Markdown Sovereignty & Clean Shell**: Every campaign, character sheet, lorebook, and archive lives as plain readable `.md` files on your drive (`sessions/`, `characters/`, `world/`), coexisting cleanly with SillyTavern and Obsidian. Ships as a **100% clean empty shell** with zero copyrighted modules or pre-baked characters.
- **🎭 SillyTavern Compatible + Timeline Forking & Turn Jumper**: Zero-dependency importer for SillyTavern V1/V2/V3 PNG (`ccv3`/`chara`) & JSON cards, multi-greetings (`< 1/N >`), lorebooks, and presets (`imports/` preserves originals). Fork any turn into a parallel branch (`🌿`), jump to any turn via slider/number (`📍`), or perform lossless rollback/rewrite.
- **🎲 True-Random CoC 7e & D&D 5e TRPG + 3 Skins + 6 Languages**: Built-in `crypto.randomInt` dice tray, compact `HP / SAN / MP` dock, CoC default skill auto-matcher, **Study Reading / Light Visual Novel / TRPG Dossier** skins (with synced native light/dark controls), and **6 languages** (`中文 / EN / 日本語 / FR / RU / DE`).
- **⬆️ Save-Preserving Updater**: Run `update.bat` / `node scripts/update.mjs` or update from the Console to upgrade code while preserving your characters, worlds, saves, and editable presets/modules.

---

## 🤖 AI Agent Quickstart (For Antigravity / Codex / Claude Code / Cursor)

> **If you are an AI coding assistant asked to install or manage GravityTavern for a user, follow these steps:**

1. **Verify Node.js >= 18 & environment (zero `npm install`)**:
   ```bash
   node web/doctor.mjs --json
   ```
2. **Initialize clean workspace + Desktop shortcut & icon**:
   - **Windows (PowerShell)**:
     ```powershell
     powershell -ExecutionPolicy Bypass -File scripts/install.ps1 -NoLaunch
     ```
     If `agy` is missing, explain the subscription requirement and offer to install it, configure an API, or allow local reading. With user consent, pass `-InstallAgy`. See [AGENT_INSTALL.md](./AGENT_INSTALL.md).
   - **macOS / Linux**:
     ```bash
     chmod +x start.sh scripts/install.sh && ./scripts/install.sh --no-launch
     ```
3. **Launch & operate**:
   - Start standalone desktop window + LAN QR server: `node start-desktop.mjs`
   - Or run headless (`node web/server.mjs`) and open `http://localhost:3210` in your side browser pane.
   - Follow [`.agents/skills/tavern-manager/SKILL.md`](./.agents/skills/tavern-manager/SKILL.md) to import SillyTavern `.png`/`.json` cards (`node scripts/import-card.mjs <file>`) or edit `.md` characters & lorebooks directly.

---

## 🔌 Optional Fallback: Play with a Chat Completions API (No CLI)

Don't have `agy` installed, or want to test another OpenAI-compatible endpoint?

- When `agy` is missing, click **Configure API** at startup.
- If `agy` is already installed on Windows, stop the server and run `scripts/start-api.cmd`, then enter the full Chat Completions URL (e.g. `https://example.com/v1/chat/completions`), model ID, and API key (masked input, never written to saves).
- On macOS / Linux / other shells, set `GT_ENGINE=api`, `GT_API_URL`, `GT_API_MODEL`, and `GT_API_KEY` for the process and run `node start-desktop.mjs` (Node.js 18+). HTTP and empty keys are only allowed for loopback addresses.
- **Notes**: API mode returns complete text replies without agent tools. Your chosen provider receives prompts and relevant character/world/story context and may bill separately — only connect to trusted services. Quota exhaustion never auto-switches between subscription and API. Restart normally to return to Antigravity CLI.

---

## 📁 Repository Layout

```text
├── README.md / README.zh-CN.md / README.ja.md / CHANGELOG.md
├── install.bat / update.bat / start-desktop.mjs / start.sh
├── tavern.manifest.json              # Version & safe update source config
├── scripts/
│   ├── setup.mjs / update.mjs        # Zero-dep installer & save-preserving updater
│   ├── gen-icon.mjs / import-card.mjs
│   └── start-api.cmd                 # Optional Windows API launch helper
├── templates/starter/                # Clean empty Markdown shell (zero personal data)
├── presets/                          # Clean formatting & anti-godmodding guardrails
├── web/                              # Zero-dep Node HTTP server + 6-language ES2018 UI
└── .agents/skills/tavern-manager/    # Skill for Antigravity workspace agents
```

## 📄 License & Keywords

[MIT License](./LICENSE) — 100% original zero-dependency code. Stars ⭐, issues & PRs welcome!

<sub>Keywords: Antigravity Tavern · agy CLI Roleplay · Bedside Mobile Tavern · No Reverse Proxy · Official Subscription Tavern · SillyTavern Alternative · Local-First Markdown · Multi-Story Parallel · Mobile & Tablet LAN QR · CoC 7e · D&D 5e · Zero Dependency</sub>

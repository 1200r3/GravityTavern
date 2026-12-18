[English](./README.md) · [简体中文](./README.zh-CN.md) · [日本語](./README.ja.md)

# 🌌 GravityTavern (`AgyTavern` / 引力酒馆)

> **No Reverse Proxy · Play Directly with Your Official Antigravity (`agy`) Subscription · Zero Ban Risk**  
> Zero-Dependency Local Desktop, Phone & Tablet LAN Markdown Tavern — Pure Creative Sovereignty, Clean Shell, SillyTavern Compatible & True-Random TRPG.

![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg) ![Node.js >= 18](https://img.shields.io/badge/Node.js-%E2%89%A518-brightgreen.svg) ![Dependencies: Zero](https://img.shields.io/badge/Dependencies-0%20npm%20packages-orange.svg) ![No Proxy · Official CLI](https://img.shields.io/badge/No%20Reverse%20Proxy-Zero%20Ban%20Risk-success.svg)

**[Highlights]** **No reverse proxy (`no-proxy`), no third-party OAuth scraping, no API key leak, zero ban risk** — connects straight to your authenticated official `agy` CLI subscription (`Gemini 4` & `Claude 5.5`), ready for PC desktop, iPhone/Android phone, and iPad/Android tablet play over LAN/hotspot.

---

## 🤖 AI Agent Quickstart (Read This First!)

> **If you are an AI coding assistant (Antigravity / Codex / Claude Code / Cursor) asked to install or run this repository for a user, execute these exact steps:**

1. **Zero `npm install` needed** — Verify **Node.js >= 18** and inspect CLI readiness:
   ```bash
   node web/doctor.mjs --json
   ```
2. **One-Click Clean Setup + Desktop Shortcut & Icon**:
   - **Windows (PowerShell)**:
     ```powershell
     powershell -ExecutionPolicy Bypass -File scripts/install.ps1 -NoLaunch
     ```
     *(If `doctor.mjs` reports `agy.ok === false`, ask the user to install & sign in via `irm https://antigravity.google/cli/install.ps1 | iex; agy`, or pass `-InstallAgy` with user confirmation. Never bypass auth.)*
   - **macOS / Linux**:
     ```bash
     chmod +x start.sh scripts/install.sh && ./scripts/install.sh --no-launch
     ```
   - `scripts/setup.mjs` initializes a **completely clean empty Markdown shell** (`templates/starter/`, zero copyrighted scripts or pre-baked characters), generates the custom `.ico`/`.svg` icons, and creates a Desktop launch shortcut (`引力酒馆 GravityTavern`).
3. **Launch & Operate**:
   - Start standalone desktop app window + LAN QR server: `node start-desktop.mjs`
   - Or run server headless (`node web/server.mjs`) and open `http://localhost:3210` inside Antigravity's side browser pane.
   - Follow [`.agents/skills/tavern-manager/SKILL.md`](./.agents/skills/tavern-manager/SKILL.md) to import SillyTavern `.png`/`.json` cards (`node scripts/import-card.mjs <file>`) or manage `.md` character sheets & lorebooks directly.

---

## ✨ Why GravityTavern?

- **🛡️ No Reverse Proxy · Direct Official `agy` Subscription · Zero Ban Risk**: Connects straight to your local authenticated `agy CLI` subscription — **no grey reverse-proxy servers, no unofficial token extraction, zero ban risk**, and **no extra API relay fees**. One-call Tavern mode minimizes quota usage; includes all 23 model+tier options (Gemini 4 Carbon / Neon / Hydrogen, Gemini Helium, Orchestrator + Claude Opus / Sonnet 5.5) with zero conflicting `--effort` crashes.
- **📱 Phone & Tablet LAN / Hotspot QR Scan + Legacy Engine Ready**: High-contrast terminal QR & Web SVG QR let phones and tablets (including older iPadOS / Android WebViews via ES2018-safe frontend + gzip compression) scan and jump straight into adaptive desktop/tablet/mobile UI. First-time access pops up instant approval in **both** the Desktop window and CLI terminal (`y` = permanent device trust across mobile browsers, `o` = once, `n` = deny).
- **🛡️ Pure Markdown Creative Sovereignty (Coexists with SillyTavern & Obsidian)**: Every campaign, character, lorebook, and archive lives in plain local `.md` files on your own drive (`sessions/`, `characters/`, `world/`), keeping your story data safely preserved offline and immune to platform wipes or lock-in.
- **🧹 Pure Clean Shell (Zero Pre-baked Lore or Licensed Modules)**: Ships with zero copyrighted scenarios, zero sample scripts, and zero author data — import your own SillyTavern V1/V2/V3 PNG (`ccv3`/`chara`) & JSON cards, lorebooks, and presets cleanly (`imports/` archives originals untouched).
- **🌿 Timeline Branching (Fork Any Turn) & Slider Turn Jumper**: Scroll or scrub the slider / type any turn number (`📍 Jump`) to jump straight to that turn (even inside archived chapters), fork a parallel branch campaign from any turn (`🌿`), or perform lossless rollback/rewrite (`↺` / `🔄`).
- **🎲 Built-In CoC 7e & D&D 5e Mechanics + 3 UI Skins**: Switch live between **Study Reading** (default clean serif), **Light Visual Novel**, and **TRPG Dossier** (`🌐 中 / EN / 日`), with compact `HP / SAN / MP` dock controls and true-random `crypto.randomInt` dice + CoC default skill auto-matcher.
- **⬆️ Data-Safe One-Click Updater**: Run `update.bat` / `node scripts/update.mjs` or click update in the Console to upgrade app code while automatically backing up settings and keeping 100% of your characters, worlds, and saves intact.

---

## 🚀 Human 30-Second Install

- **Windows Standalone `.exe` (Recommended)**: Download **[`GravityTavern-Setup.exe`](https://github.com/1200r3/GravityTavern/releases/latest)** from GitHub Releases and double-click — it verifies Node.js, extracts cleanly, creates the **GravityTavern** Desktop icon, and opens the app window.
- **From Source (Git / ZIP)**:
  - Ensure **Node.js 18+** & **Antigravity CLI (`agy`)** are installed (`agy` signed in once).
  - Double-click **`install.bat`** (Windows) or run **`./scripts/install.sh`** (macOS / Linux).

---

## 📁 Repository Layout

```text
├── README.md / README.zh-CN.md / README.ja.md
├── install.bat / update.bat / start-desktop.mjs / start.sh
├── tavern.manifest.json              # Version & safe update source config
├── scripts/
│   ├── setup.mjs / update.mjs        # Zero-dep installer & data-preserving updater
│   ├── gen-icon.mjs / import-card.mjs
│   └── build-release.mjs / GravityTavernSetup.cs
├── templates/starter/                # Clean empty Markdown shell (zero personal data)
├── presets/                          # Clean formatting & anti-godmodding guardrails
├── web/                              # Zero-dep Node HTTP server + i18n mobile/desktop UI
└── .agents/skills/tavern-manager/    # Skill for Antigravity workspace agents
```

## 📄 License & Keywords

[MIT License](./LICENSE) — 100% original zero-dependency code. Stars ⭐ & PRs welcome!

<sub>Keywords: Antigravity Tavern · agy CLI Roleplay · No Reverse Proxy · Zero Ban Risk · Official Subscription Tavern · SillyTavern Alternative · Local-First Markdown · Mobile & Tablet LAN QR · CoC 7e · D&D 5e · Zero Dependency</sub>

[English](./README.md) · [简体中文](./README.zh-CN.md) · [日本語](./README.ja.md)

# GravityTavern

> **Leave your computer on the desk. Pick up the story from bed with your phone and your existing Antigravity subscription.**

No phone app or separate API key required.

1. Launch GravityTavern. If agy is missing, choose to install the official CLI, configure an API or read locally. The CLI can reuse a valid sign-in.
2. Connect your phone to the same local network or your computer’s hotspot. Scan the QR code and open the link in your browser.
3. Match the pairing code and approve the phone in the computer terminal. On a personal device, remember the browser to return at the same address while access remains valid.

Keep the computer awake, online and running GravityTavern. The screen can be off. If your dorm Wi-Fi blocks connections between devices, try a computer hotspot. Models and usage limits depend on your plan.

On Windows, use the phone connection panel to prevent idle sleep for 1, 2 or 4 hours. The down arrow hides the app in the tray. Double-click to restore or right-click to quit. Leave the terminal running.

## Play with an API and no CLI

When agy is missing, select **Configure API** at startup. With agy already installed on Windows, stop the server and open `scripts/start-api.cmd` and enter the full Chat Completions URL (e.g. `https://example.com/v1/chat/completions`), model ID and key. Key input is masked and excluded from saves. Alternatively set `GT_ENGINE=api`, `GT_API_URL`, `GT_API_MODEL` and `GT_API_KEY` for the process, then run `node start-desktop.mjs` with Node.js 18+. Only loopback permits HTTP and an empty key.

This mode returns complete text replies without agent tools. The provider receives prompts, relevant character data, lore and story context. Use a trusted service. API fees may apply. Quota exhaustion never switches engines automatically. Stop the server and launch normally to return to Antigravity.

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
     If agy is missing, explain the subscription requirement and offer to install it, configure an API or allow local reading. With consent, run the installer with `-InstallAgy`. See [Agent setup](AGENT_INSTALL.md).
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

- **🛡️ No Reverse Proxy · Direct Official `agy` Subscription**: Connects straight to your local authenticated `agy CLI` subscription — **no grey reverse-proxy servers, no unofficial token extraction**, and **no extra API relay fees**. One-call Tavern mode minimizes quota usage; includes all 23 model+tier options (Gemini 4 Carbon / Neon / Hydrogen, Gemini Helium, Orchestrator + Claude Opus / Sonnet 5.5) with zero conflicting `--effort` crashes.
- **📱 Phone & Tablet LAN / Hotspot QR Scan + Legacy Engine Ready**: High-contrast terminal QR & Web SVG QR let phones and tablets (including older iPadOS / Android WebViews via ES2018-safe frontend + gzip compression) scan and jump straight into adaptive desktop/tablet/mobile UI. Match the four-digit code before approving. For request #1, use `y 1` to remember this browser, `o 1` for this session or `n 1` to deny. Other browsers need separate approval.
- **🛡️ Pure Markdown Creative Sovereignty (Coexists with SillyTavern & Obsidian)**: Every campaign, character, lorebook, and archive lives in plain local `.md` files on your own drive (`sessions/`, `characters/`, `world/`), keeping your story data safely preserved offline and immune to platform wipes or lock-in.
- **🧹 Pure Clean Shell (Zero Pre-baked Lore or Licensed Modules)**: Ships with zero copyrighted scenarios, zero sample scripts, and zero author data — import your own SillyTavern V1/V2/V3 PNG (`ccv3`/`chara`) & JSON cards, lorebooks, and presets cleanly (`imports/` archives originals untouched).
- **🌿 Timeline Branching (Fork Any Turn) & Slider Turn Jumper**: Scroll or scrub the slider / type any turn number (`📍 Jump`) to jump straight to that turn (even inside archived chapters), fork a parallel branch campaign from any turn (`🌿`), or perform lossless rollback/rewrite (`↺` / `🔄`).
- **🎲 Built-In CoC 7e & D&D 5e Mechanics + 3 UI Skins**: Switch live between **Study Reading** (default clean serif), **Light Visual Novel**, and **TRPG Dossier** (`🌐 中 / EN / 日`), with compact `HP / SAN / MP` dock controls and true-random `crypto.randomInt` dice + CoC default skill auto-matcher.
- **⬆️ Data-Safe One-Click Updater**: Run `update.bat` / `node scripts/update.mjs` or click update in the Console to upgrade app code while automatically backing up settings and keeping 100% of your characters, worlds, and saves intact.

---

## 🚀 Human 30-Second Install

- **Windows Standalone `.exe` (Recommended)**: Download **[`GravityTavern-Setup.exe`](https://github.com/1200r3/GravityTavern/releases/latest)** from GitHub Releases and double-click — it verifies Node.js, extracts cleanly, creates the **GravityTavern** Desktop icon, and opens the app window.
- **From Source (Git / ZIP)**:
  - Ensure **Node.js 18+** is installed. Only subscription generation requires **Antigravity CLI (`agy`)**.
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
│   └── start-api.cmd
├── templates/starter/                # Clean empty Markdown shell (zero personal data)
├── presets/                          # Clean formatting & anti-godmodding guardrails
├── web/                              # Zero-dep Node HTTP server + i18n mobile/desktop UI
└── .agents/skills/tavern-manager/    # Skill for Antigravity workspace agents
```

## 📄 License & Keywords

[MIT License](./LICENSE) — 100% original zero-dependency code. Stars ⭐ & PRs welcome!

<sub>Keywords: Antigravity Tavern · agy CLI Roleplay · No Reverse Proxy · Official Subscription Tavern · SillyTavern Alternative · Local-First Markdown · Mobile & Tablet LAN QR · CoC 7e · D&D 5e · Zero Dependency</sub>

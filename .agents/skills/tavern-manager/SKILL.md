---
name: tavern-manager
description: Manage Nightlight Tavern (夜光酒馆 / Local-RP) directly from an Antigravity workspace session: diagnose CLI auth, start the web server, preview in Antigravity browser or local Chrome/Edge app window, import SillyTavern PNG/JSON cards/worldbooks/presets, and edit characters/worldbooks cleanly.
---

# Nightlight Tavern Manager (`tavern-manager`)

Use this skill when the user wants an Antigravity Agent inside the `local-rp` folder to set up, diagnose, operate, or manage their local & mobile tavern workspace.

## 1. Quick Health & CLI Diagnostics

Run before launching or troubleshooting:

```bash
node web/doctor.mjs --json
```

Check:
- `node.ok`: Node.js >= 18
- `agy.ok`: Antigravity CLI installed in `PATH` or default install location
- `auth.ok`: User signed into `agy` (if `false`, instruct the user to run `agy` in a terminal once — do not bypass auth)
- `port.free`: Whether port `3210` is already bound or free

## 2. Launching the Server & Browser UI

- Start server + borderless desktop app window:
  - Windows: double-click `start-mobile.bat` or run `node start-desktop.mjs`
  - macOS/Linux: `./start.sh` or `node start-desktop.mjs`
- Start server without opening an external browser window (recommended when opening in Antigravity's built-in side browser pane):
  - `node web/server.mjs` (or `node start-desktop.mjs --no-browser`)
- Open `http://localhost:3210` in the Antigravity side browser pane (via the `browser` subagent or `/browser`), keeping the server alive so both Antigravity's side browser and LAN phones share the exact same live state.

## 3. Importing SillyTavern Cards / Worldbooks / Presets

Import local files into `characters/npcs/`, `world/`, `presets/`, and preserve unmodified originals in `imports/`:

```bash
node scripts/import-card.mjs "<path-to-card-or-preset.png|json>"
```

Supported formats:
- Character Card PNG (`tEXt` / `iTXt` / `zTXt` `ccv3` or `chara`) & JSON (V1/V2/V3 + `alternate_greetings` + embedded `character_book`)
- WorldInfo / Lorebook JSON
- Chat Completion Prompt / Constraint Presets JSON

## 4. Direct Workspace File Conventions

All story data is plain Markdown/JSON owned locally by the user:
- Active save files (synced automatically per campaign snapshot):
  - `characters/pcs/*.md` — Player Characters (`---` YAML frontmatter + narrative bio)
  - `characters/npcs/*.md` — NPCs (optional `greetings:` array & `avatar:` path)
  - `world/*.md` — Worldbook / Lorebook entries
  - `presets/*.json` — Prompt / Anti-Godmodding / Keeper constraint presets (`enabled: true|false`)
  - `state/current_state.md` — Scene, time, active PC key, and quest flags
  - `sessions/active_session.md` & `sessions/logs/` — Live play transcript & archived logs
  - `campaigns/` — Isolated campaign snapshots (`campaigns/<slug>/characters/...`)

> **Important Rule**: When a campaign is active, edit live files OR write via the Web API (`/api/characters/save`, `/api/world/save`, `/api/import`, `/api/presets/toggle`) so the active campaign snapshot stays synchronized without overwriting another campaign.

#!/usr/bin/env node
/**
 * CLI wrapper for Antigravity Agents to import SillyTavern PNG/JSON cards, worldbooks, and presets.
 * Usage: node scripts/import-card.mjs <path-to-png-or-json> [--kind auto|character|worldbook|preset]
 */

import fsp from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { importSillyTavernBuffer } from "../web/imports.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

const args = process.argv.slice(2);
const target = args.find((a) => !a.startsWith("--"));
const kindIdx = args.indexOf("--kind");
const kindHint = kindIdx >= 0 && args[kindIdx + 1] ? args[kindIdx + 1] : "auto";

if (!target) {
  console.error("用法: node scripts/import-card.mjs <角色卡.png|世界书.json|预设.json> [--kind auto|character|worldbook|preset]");
  process.exit(1);
}

const absPath = path.resolve(target);
const buffer = await fsp.readFile(absPath);
const report = await importSillyTavernBuffer(ROOT_DIR, {
  buffer,
  filename: path.basename(absPath),
  kindHint,
});
console.log(JSON.stringify(report, null, 2));

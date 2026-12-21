#!/usr/bin/env node
/**
 * Builds a clean, privacy-scrubbed open-source release folder & zip in dist/
 * Strictly excludes ALL personal saves, .web_*.json state, imported cards/avatars,
 * chat history, and bookmarks so strangers install from clean starter templates.
 */

import { stageEdition } from "./edition.mjs";
import fs from "node:fs";
import { createHash } from "node:crypto";
import fsp from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { generateAppIcons } from "./gen-icon.mjs";
import { createRequire } from "node:module";
import { createDeviceManager } from "../web/devices.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

const ALLOW_DIRS = [
  ".agents",
  "modules",
  "presets",
  "rules",
  "scripts",
  "templates",
  "web",
];

const ALLOW_FILES = [
  "AGENTS.md",
  "AGENT_INSTALL.md",
  "LICENSE",
  "README.md",
  "README.zh-CN.md",
  "README.ja.md",
  "allow-firewall.bat",
  "install.bat",
  "update.bat",
  "tavern.manifest.json",
  "start-desktop.mjs",
  "start-mobile.bat",
  "start.sh",
  ".gitignore",
];

// SHA-256 of reviewed release presets with LF endings. Update alongside intentional default edits.
// A local toggle or same-name import must not silently become a release default.
const RELEASE_PRESETS = new Map([
  ["presets/default-anti-godmod.json", "091d7f2e3cf8279aec409277cdd20287dc89ca3b2e396c1c0334ae403ba1d57f"],
  ["presets/coc-immersive-keeper.json", "6f15e6f4b6ceaa633de0e7e42177065bdd07d124c767f14c9a67e642ad188aab"],
]);

const FORBIDDEN_BASENAMES = new Set([
  ".web_session.json",
  ".web_campaigns.json",
  ".web_chats.json",
  ".web_bookmarks.json",
  ".web_devices.json",
  "bookmarks.json",
]);

const FORBIDDEN_SUBDIRS = [
  "sessions",
  "characters",
  "world",
  "state",
  "turns",
  "imports",
  "assets/avatars",
  "dist",
  ".backup-pre-update",
];

// Build inputs stay in the source checkout, never needed by setup or update.
const BUILD_ONLY = new Set([
  "scripts/build-exe.mjs", "scripts/build-release.mjs",
  "scripts/edition.mjs", "scripts/GravityTavernSetup.cs",
]);

async function copyFilteredDir(srcDir, dstDir, relBase = "") {
  await fsp.mkdir(dstDir, { recursive: true });
  const entries = await fsp.readdir(srcDir, { withFileTypes: true });
  for (const ent of entries) {
    if (FORBIDDEN_BASENAMES.has(ent.name)) continue;
    if (ent.name.startsWith(".web_")) continue;
    if (ent.name.endsWith(".tmp") || ent.name.endsWith(".log")) continue;
    const rel = relBase ? `${relBase}/${ent.name}` : ent.name;
    if (rel.startsWith("modules/") && rel !== "modules/.gitkeep") continue;
    if (rel.startsWith("presets/") && !RELEASE_PRESETS.has(rel)) continue;
    if (ent.name === "node_modules" || ent.name.startsWith(".env") || ent.name.endsWith(".test.mjs")) continue;
    if (BUILD_ONLY.has(rel) || rel === "web/public/preview.html") continue;

    const src = path.join(srcDir, ent.name);
    const dst = path.join(dstDir, ent.name);
    if (ent.isDirectory()) {
      await copyFilteredDir(src, dst, rel);
    } else if (ent.isFile()) {
      await fsp.copyFile(src, dst);
    }
  }
}

// Acorn is a build-only tool. Install outside the release tree with npm install --no-save acorn@8.
export function verifyBrowserSyntax(source, name, sourceType = "module") {
  const require = createRequire(import.meta.url);
  if (/\?\.|\?\?|\bcatch\s*\{/.test(source)) throw new Error(name + ": ES2018 compatibility violation");
  try {
    require("acorn").parse(source, { ecmaVersion: 2018, sourceType });
  } catch (error) {
    throw new Error(name + ": ES2018 check failed. Install build-only acorn@8. " + error.message);
  }
}

function checkInline(html, name) {
  for (const [, source] of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    if (source.trim()) verifyBrowserSyntax(source, name, "script");
  }
}

export async function verifyCleanReleaseTree(releaseDir) {
  const leaks = [];
  const waiting = createDeviceManager("").renderWaitingHtml({ name: "demo", ip: "demo", id: "demo", secret: "demo", number: 1, pairCode: "1234" });
  checkInline(waiting, "device waiting page");
  for (const sub of FORBIDDEN_SUBDIRS) {
    const checkPath = path.join(releaseDir, ...sub.split("/"));
    if (fs.existsSync(checkPath)) {
      leaks.push(`Forbidden runtime directory leaked: ${sub}`);
    }
  }

  const walk = async (dir, relBase = "") => {
    const entries = await fsp.readdir(dir, { withFileTypes: true });
    for (const ent of entries) {
      const rel = relBase ? `${relBase}/${ent.name}` : ent.name;
      const full = path.join(dir, ent.name);
      if (ent.isSymbolicLink() || /^\.env(?:\.|$)/i.test(ent.name) ||
          /^(?:node_modules|\.git|\.backup-pre-update)$/i.test(ent.name) ||
          (rel.startsWith("modules/") && rel !== "modules/.gitkeep")) leaks.push("Unexpected release entry: " + rel);
      if (rel.startsWith("presets/")) {
        const hash = ent.isFile() && createHash("sha256")
          .update((await fsp.readFile(full, "utf8")).replace(/\r\n/g, "\n")).digest("hex");
        if (!hash || hash !== RELEASE_PRESETS.get(rel)) {
          leaks.push("Unreviewed or edited preset: " + rel + ". Build from a clean checkout.");
        }
      }
      if (rel === "modules/.gitkeep" && (!ent.isFile() || (await fsp.readFile(full, "utf8")).trim())) {
        leaks.push("Unexpected module placeholder content");
      }
      if (BUILD_ONLY.has(rel) || FORBIDDEN_BASENAMES.has(ent.name) || ent.name.startsWith(".web_")) {
        leaks.push(`Forbidden state file leaked: ${rel}`);
      }
      if (ent.isDirectory()) {
        await walk(full, rel);
      } else if (ent.isFile() && /\.(md|json|mjs|js|html|css|ps1|sh|bat|cmd)$/i.test(ent.name)) {
        const txt = await fsp.readFile(full, "utf8");
        if (rel.startsWith("web/public/") && rel.endsWith(".js")) verifyBrowserSyntax(txt, rel);
        if (rel.startsWith("web/public/") && rel.endsWith(".html")) checkInline(txt, rel);
        if (/\b(?:sk-[a-zA-Z0-9_-]{32,}|gh[pousr]_[a-zA-Z0-9]{30,})\b|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|\/(?:Users|home)\/[^/\s]+\//.test(txt)) {
          leaks.push("Possible credential or personal path: " + rel);
        }
        if (/[A-Z]:\\Users\\[^\\/:*?"<>|\r\n]+/i.test(txt)) {
          leaks.push(`Local user OS path found in ${rel}`);
        }
      }
    }
  };
  await walk(releaseDir);

  if (leaks.length > 0) {
    throw new Error(`Release privacy check FAILED:\n- ${leaks.join("\n- ")}`);
  }
}

export async function buildCleanRelease(outBaseDir = path.join(ROOT_DIR, "dist")) {
  const releaseDir = path.join(outBaseDir, "GravityTavern");
  const { version } = JSON.parse(await fsp.readFile(path.join(ROOT_DIR, "tavern.manifest.json"), "utf8"));
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error("Invalid manifest version");
  const zipPath = path.join(outBaseDir, "GravityTavern-v" + version + "-zero-dep.zip");
  await fsp.rm(releaseDir, { recursive: true, force: true });
  await fsp.rm(zipPath, { force: true });
  await fsp.mkdir(releaseDir, { recursive: true });

  for (const dir of ALLOW_DIRS) {
    const src = path.join(ROOT_DIR, dir);
    if (fs.existsSync(src)) {
      await copyFilteredDir(src, path.join(releaseDir, dir), dir);
    }
  }

  // Setup regenerates the Windows icon. Only the installer needs it at build time.
  const icons = await generateAppIcons(releaseDir);
  await fsp.unlink(icons.ico);

  for (const file of ALLOW_FILES) {
    const src = path.join(ROOT_DIR, file);
    if (fs.existsSync(src)) {
      await fsp.copyFile(src, path.join(releaseDir, file));
    }
  }

  await stageEdition(releaseDir, process.env.GT_EDITION);
  await verifyCleanReleaseTree(releaseDir);

  let createdZip = null;
  if (process.platform === "win32") {
    const res = spawnSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-Command",
        // Windows PowerShell 5 may emit backslashes from CreateFromDirectory.
        // Explicit entry names also work with macOS and Linux archive readers.
        `$ErrorActionPreference = 'Stop'
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        $root = [IO.Path]::GetFullPath($env:GT_STAGE)
        $archive = [IO.Compression.ZipFile]::Open($env:GT_ZIP, 'Create')
        try {
          foreach ($file in [IO.Directory]::EnumerateFiles($root, '*', 'AllDirectories')) {
            $name = $file.Substring($root.Length + 1).Replace([char]92, [char]47)
            [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $file, $name)
          }
        } finally { $archive.Dispose() }`,
      ],
      { encoding: "utf8", windowsHide: true, env: { ...process.env, GT_STAGE: releaseDir, GT_ZIP: zipPath } }
    );
    if (res.status === 0 && fs.existsSync(zipPath)) {
      createdZip = zipPath;
    } else {
      throw new Error(res.error?.message || res.stderr || "ZIP creation failed");
    }
  }

  return { releaseDir, zipPath: createdZip };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  buildCleanRelease()
    .then((res) => {
      console.log("Clean release package verified & created:");
      console.log(`  Folder: ${res.releaseDir}`);
      if (res.zipPath) console.log(`  Zip   : ${res.zipPath}`);
    })
    .catch((err) => {
      console.error(err.message || err);
      process.exitCode = 1;
    });
}

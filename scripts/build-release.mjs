#!/usr/bin/env node
/**
 * Builds a clean, privacy-scrubbed open-source release folder & zip in dist/
 * Strictly excludes ALL personal saves, .web_*.json state, imported cards/avatars,
 * chat history, and bookmarks so strangers install from clean starter templates.
 */

import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { generateAppIcons } from "./gen-icon.mjs";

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

async function copyFilteredDir(srcDir, dstDir, relBase = "") {
  await fsp.mkdir(dstDir, { recursive: true });
  const entries = await fsp.readdir(srcDir, { withFileTypes: true });
  for (const ent of entries) {
    if (FORBIDDEN_BASENAMES.has(ent.name)) continue;
    if (ent.name.startsWith(".web_")) continue;
    if (ent.name.endsWith(".tmp") || ent.name.endsWith(".log")) continue;
    const rel = relBase ? `${relBase}/${ent.name}` : ent.name;
    if (rel === "web/public/preview.html") continue;

    const src = path.join(srcDir, ent.name);
    const dst = path.join(dstDir, ent.name);
    if (ent.isDirectory()) {
      await copyFilteredDir(src, dst, rel);
    } else if (ent.isFile()) {
      await fsp.copyFile(src, dst);
    }
  }
}

async function verifyCleanReleaseTree(releaseDir) {
  const leaks = [];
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
      if (FORBIDDEN_BASENAMES.has(ent.name) || ent.name.startsWith(".web_")) {
        leaks.push(`Forbidden state file leaked: ${rel}`);
      }
      if (ent.isDirectory()) {
        await walk(full, rel);
      } else if (ent.isFile() && /\.(md|json|mjs|js|html|css|ps1|sh|bat)$/i.test(ent.name)) {
        const txt = await fsp.readFile(full, "utf8");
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
  await generateAppIcons(ROOT_DIR);

  const releaseDir = path.join(outBaseDir, "GravityTavern");
  const zipPath = path.join(outBaseDir, "GravityTavern-v4.0-zero-dep.zip");
  await fsp.rm(releaseDir, { recursive: true, force: true });
  await fsp.rm(zipPath, { force: true });
  await fsp.mkdir(releaseDir, { recursive: true });

  for (const dir of ALLOW_DIRS) {
    const src = path.join(ROOT_DIR, dir);
    if (fs.existsSync(src)) {
      await copyFilteredDir(src, path.join(releaseDir, dir), dir);
    }
  }

  // Only include clean app-icon.ico from assets/ (explicitly exclude assets/avatars/)
  const icoSrc = path.join(ROOT_DIR, "assets", "app-icon.ico");
  if (fs.existsSync(icoSrc)) {
    await fsp.mkdir(path.join(releaseDir, "assets"), { recursive: true });
    await fsp.copyFile(icoSrc, path.join(releaseDir, "assets", "app-icon.ico"));
  }

  for (const file of ALLOW_FILES) {
    const src = path.join(ROOT_DIR, file);
    if (fs.existsSync(src)) {
      await fsp.copyFile(src, path.join(releaseDir, file));
    }
  }

  await verifyCleanReleaseTree(releaseDir);

  let createdZip = null;
  if (process.platform === "win32") {
    const res = spawnSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-Command",
        `Compress-Archive -Path '${releaseDir.replace(/'/g, "''")}\\*' -DestinationPath '${zipPath.replace(/'/g, "''")}' -Force`,
      ],
      { encoding: "utf8", windowsHide: true }
    );
    if (res.status === 0 && fs.existsSync(zipPath)) {
      createdZip = zipPath;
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

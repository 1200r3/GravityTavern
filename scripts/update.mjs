#!/usr/bin/env node
/**
 * Safe zero-dependency updater for GravityTavern (引力酒馆).
 * Guarantees 100% preservation of all user personal data:
 *   - characters/, world/, state/, turns/, sessions/, imports/, assets/avatars/, web/.web_*.json
 * Supports upgrading from:
 *   1. Local release folder or .zip archive (--from <path>)
 *   2. GitHub Repository latest release / branch archive (--repo <owner/name>)
 * Automatically creates a pre-update backup and refreshes Desktop shortcut & custom icons.
 */

import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { generateAppIcons } from "./gen-icon.mjs";
import { createDesktopShortcut } from "./setup.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

const APP_UPDATE_DIRS = [
  ".agents",
  "presets",
  "modules",
  "rules",
  "scripts",
  "templates",
  "web",
];

const APP_UPDATE_FILES = [
  "AGENTS.md",
  "AGENT_INSTALL.md",
  "LICENSE",
  "README.md",
  "README.zh-CN.md",
  "README.ja.md",
  "allow-firewall.bat",
  "install.bat",
  "update.bat",
  "start-desktop.mjs",
  "start-mobile.bat",
  "start.sh",
  ".gitignore",
  "tavern.manifest.json",
];

const PROTECTED_ROOT_DIRS = new Set([
  "characters",
  "world",
  "state",
  "turns",
  "sessions",
  "imports",
  "dist",
  ".backup-pre-update",
]);

function isProtectedRelPath(rel) {
  const norm = rel.replace(/\\/g, "/");
  const top = norm.split("/")[0];
  if (PROTECTED_ROOT_DIRS.has(top)) return true;
  if (norm === "assets/avatars" || norm.startsWith("assets/avatars/")) return true;
  const base = path.posix.basename(norm);
  if (norm.startsWith("web/") && base.startsWith(".web_")) return true;
  return false;
}

export async function readLocalManifest(rootDir = ROOT_DIR) {
  const p = path.join(rootDir, "tavern.manifest.json");
  try {
    const raw = JSON.parse(await fsp.readFile(p, "utf8"));
    return {
      defaultLanguage: raw.defaultLanguage || "",
      name: raw.name || "GravityTavern",
      displayName: raw.displayName || "引力酒馆 · GravityTavern",
      version: raw.version || "4.0.0",
      githubRepo: String(raw.githubRepo || "").trim(),
      branch: String(raw.branch || "main").trim() || "main",
    };
  } catch {
    return {
      name: "GravityTavern",
      displayName: "引力酒馆 · GravityTavern",
      version: "4.0.0",
      githubRepo: "",
      branch: "main",
    };
  }
}

export function compareSemver(a = "0.0.0", b = "0.0.0") {
  const clean = (v) => String(v || "").replace(/^v/i, "").split("-")[0].split(".").map((n) => Number.parseInt(n, 10) || 0);
  const pa = clean(a);
  const pb = clean(b);
  for (let i = 0; i < 3; i += 1) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da !== db) return da > db ? 1 : -1;
  }
  return 0;
}

export async function checkRemoteUpdate({ rootDir = ROOT_DIR, repo = "", branch = "main" } = {}) {
  const local = await readLocalManifest(rootDir);
  const targetRepo = String(repo || local.githubRepo || "").trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/i, "").replace(/\/+$/, "");
  if (!targetRepo || !/^[^/\s]+\/[^/\s]+$/.test(targetRepo)) {
    return {
      configured: false,
      localVersion: local.version,
      githubRepo: "",
      branch: branch || local.branch,
      message: "尚未配置 GitHub 仓库地址（owner/repo），可填写后检查或使用离线 ZIP/文件夹更新。",
    };
  }

  // Try GitHub latest release API first, then fallback to branch manifest
  const apiUrl = `https://api.github.com/repos/${targetRepo}/releases/latest`;
  try {
    const res = await fetch(apiUrl, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "GravityTavern-Updater" },
    });
    if (res.ok) {
      const rel = await res.json();
      const latestVersion = String(rel.tag_name || "").replace(/^v/i, "").trim();
      const zips = (rel.assets || []).filter(a => a.name.endsWith(".zip"));
      const zipAsset = (local.defaultLanguage && zips.find(a => a.name.endsWith("-" + local.defaultLanguage + ".zip"))) || zips.find(a => a.name.endsWith("-zero-dep.zip")) || zips[0];
      return {
        configured: true,
        githubRepo: targetRepo,
        branch: branch || local.branch,
        localVersion: local.version,
        remoteVersion: latestVersion || local.version,
        hasUpdate: latestVersion ? compareSemver(latestVersion, local.version) > 0 : false,
        downloadUrl: zipAsset?.browser_download_url || rel.zipball_url || `https://codeload.github.com/${targetRepo}/zip/refs/heads/${branch || local.branch}`,
        releaseNotes: String(rel.body || "").slice(0, 600),
        htmlUrl: rel.html_url || `https://github.com/${targetRepo}/releases`,
      };
    }
  } catch {
    // Fallback to raw manifest below
  }

  const rawManifestUrl = `https://raw.githubusercontent.com/${targetRepo}/${branch || local.branch}/tavern.manifest.json`;
  const mRes = await fetch(rawManifestUrl, { headers: { "User-Agent": "GravityTavern-Updater" } });
  if (!mRes.ok) {
    throw new Error(`无法访问 GitHub 仓库 ${targetRepo} (HTTP ${mRes.status})`);
  }
  const remoteManifest = await mRes.json();
  const remoteVersion = String(remoteManifest.version || "").trim() || local.version;
  return {
    configured: true,
    githubRepo: targetRepo,
    branch: branch || local.branch,
    localVersion: local.version,
    remoteVersion,
    hasUpdate: compareSemver(remoteVersion, local.version) > 0,
    downloadUrl: `https://codeload.github.com/${targetRepo}/zip/refs/heads/${branch || local.branch}`,
    releaseNotes: "",
    htmlUrl: `https://github.com/${targetRepo}`,
  };
}

async function extractZipToDir(zipPath, destDir) {
  await fsp.mkdir(destDir, { recursive: true });
  if (process.platform === "win32") {
    const res = spawnSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-Command",
        "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory($env:GT_ZIP, $env:GT_DEST)",
      ],
      { encoding: "utf8", windowsHide: true, env: { ...process.env, GT_ZIP: zipPath, GT_DEST: destDir } }
    );
    if (res.status !== 0) {
      throw new Error(`解压更新包失败: ${res.error?.message || res.stderr || res.stdout}`);
    }
    return;
  }
  const unzip = spawnSync("unzip", ["-oq", zipPath, "-d", destDir], { encoding: "utf8" });
  if (unzip.status !== 0) {
    const tar = spawnSync("tar", ["-xf", zipPath, "-C", destDir], { encoding: "utf8" });
    if (tar.status !== 0) {
      throw new Error("解压更新包失败（请确认系统已安装 unzip 或 tar）");
    }
  }
}

async function resolvePackageRoot(extractedDir) {
  if (fs.existsSync(path.join(extractedDir, "web", "server.mjs"))) {
    return extractedDir;
  }
  const entries = await fsp.readdir(extractedDir, { withFileTypes: true });
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const sub = path.join(extractedDir, e.name);
    if (fs.existsSync(path.join(sub, "web", "server.mjs"))) {
      return sub;
    }
  }
  throw new Error("更新包中未找到有效的 web/server.mjs，已中止更新以保护现有文件。");
}

async function backupSmallConfigsBeforeUpdate(rootDir) {
  const backupBase = path.join(rootDir, ".backup-pre-update");
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  await fsp.mkdir(backupBase, { recursive: true });
  const backupDir = await fsp.mkdtemp(path.join(backupBase, stamp + "-"));
  const manifest = path.join(rootDir, "tavern.manifest.json");
  if (fs.existsSync(manifest)) await fsp.copyFile(manifest, path.join(backupDir, "tavern.manifest.json"));

  // Copy .web_*.json files + tavern.manifest.json + presets/ + modules/
  const webDir = path.join(rootDir, "web");
  if (fs.existsSync(webDir)) {
    const dstWeb = path.join(backupDir, "web");
    await fsp.mkdir(dstWeb, { recursive: true });
    for (const ent of await fsp.readdir(webDir, { withFileTypes: true })) {
      if (ent.isFile() && ent.name.startsWith(".web_")) {
        await fsp.copyFile(path.join(webDir, ent.name), path.join(dstWeb, ent.name));
      }
    }
  }
  async function copyUserFiles(src, dst) {
    if (!fs.existsSync(src) || !(await fsp.lstat(src)).isDirectory()) return;
    await fsp.mkdir(dst, { recursive: true });
    for (const ent of await fsp.readdir(src, { withFileTypes: true })) {
      const from = path.join(src, ent.name);
      const to = path.join(dst, ent.name);
      if (ent.isDirectory()) await copyUserFiles(from, to);
      else if (ent.isFile()) await fsp.copyFile(from, to);
    }
  }
  for (const sub of ["presets", "modules"]) {
    await copyUserFiles(path.join(rootDir, sub), path.join(backupDir, sub));
  }

  // Prune backups older than latest 5
  try {
    const all = (await fsp.readdir(backupBase, { withFileTypes: true }))
      .filter(d => d.isDirectory() && /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}(?:-\d{3}Z-[A-Za-z0-9]{6})?$/.test(d.name))
      .map(d => d.name)
      .filter(name => name !== path.basename(backupDir))
      .sort();
    if (all.length > 4) {
      for (const old of all.slice(0, all.length - 4)) {
        await fsp.rm(path.join(backupBase, old), { recursive: true, force: true });
      }
    }
  } catch {
    // ignore prune error
  }
  return backupDir;
}

export async function applySafeUpdate({
  rootDir = ROOT_DIR,
  fromPath = "",
  repo = "",
  branch = "main",
  noShortcut = false,
  shortcutDir = null,
} = {}) {
  const beforeManifest = await readLocalManifest(rootDir);
  const tmpWork = await fsp.mkdtemp(path.join(os.tmpdir(), "gt-update-"));

  try {
    let sourceRoot = null;
    if (fromPath) {
      const resolvedFrom = path.resolve(fromPath);
      if (!fs.existsSync(resolvedFrom)) {
        throw new Error(`未找到指定的更新源路径: ${resolvedFrom}`);
      }
      const stat = await fsp.stat(resolvedFrom);
      if (stat.isDirectory()) {
        sourceRoot = await resolvePackageRoot(resolvedFrom);
      } else {
        const extDir = path.join(tmpWork, "extracted");
        await extractZipToDir(resolvedFrom, extDir);
        sourceRoot = await resolvePackageRoot(extDir);
      }
    } else {
      const info = await checkRemoteUpdate({ rootDir, repo, branch });
      if (!info.configured || !info.downloadUrl) {
        throw new Error("未指定更新源：请传入 --from <压缩包或目录>，或在界面填写 GitHub 仓库（owner/repo）。");
      }
      const res = await fetch(info.downloadUrl, { headers: { "User-Agent": "GravityTavern-Updater" } });
      if (!res.ok) {
        throw new Error(`下载更新包失败 (HTTP ${res.status})`);
      }
      const buf = Buffer.from(await res.arrayBuffer());
      const zipFile = path.join(tmpWork, "release.zip");
      await fsp.writeFile(zipFile, buf);
      const extDir = path.join(tmpWork, "extracted");
      await extractZipToDir(zipFile, extDir);
      sourceRoot = await resolvePackageRoot(extDir);
    }

    const backupDir = await backupSmallConfigsBeforeUpdate(rootDir);
    let updatedFilesCount = 0;

    const copyAppTree = async (srcDir, dstDir, relPrefix) => {
      if (!fs.existsSync(srcDir)) return;
      await fsp.mkdir(dstDir, { recursive: true });
      for (const ent of await fsp.readdir(srcDir, { withFileTypes: true })) {
        const rel = `${relPrefix}/${ent.name}`;
        if (isProtectedRelPath(rel)) continue;
        const s = path.join(srcDir, ent.name);
        const d = path.join(dstDir, ent.name);
        if (ent.isDirectory()) {
          await copyAppTree(s, d, rel);
        } else if (ent.isFile()) {
          // Both directories are editable in place. Add new items without replacing local content.
          const editable = rel.startsWith("presets/") || rel.startsWith("modules/");
          try {
            await fsp.copyFile(s, d, editable ? fs.constants.COPYFILE_EXCL : 0);
          } catch (error) {
            if (editable && error.code === "EEXIST") continue;
            throw error;
          }
          updatedFilesCount += 1;
        }
      }
    };

    for (const dir of APP_UPDATE_DIRS) {
      await copyAppTree(path.join(sourceRoot, dir), path.join(rootDir, dir), dir);
    }

    for (const file of APP_UPDATE_FILES) {
      if (isProtectedRelPath(file)) continue;
      const srcFile = path.join(sourceRoot, file);
      if (fs.existsSync(srcFile)) {
        await fsp.copyFile(srcFile, path.join(rootDir, file));
        updatedFilesCount += 1;
      }
    }

    // Also preserve configured githubRepo if target manifest didn't have one
    const afterManifest = await readLocalManifest(rootDir);
    if (!afterManifest.githubRepo && (repo || beforeManifest.githubRepo)) {
      afterManifest.githubRepo = repo || beforeManifest.githubRepo;
      await fsp.writeFile(path.join(rootDir, "tavern.manifest.json"), JSON.stringify(afterManifest, null, 2) + "\n", "utf8");
    }

    const icons = await generateAppIcons(rootDir);
    let shortcutPath = null;
    if (!noShortcut) {
      try {
        shortcutPath = await createDesktopShortcut(rootDir, {
          icoPath: icons.ico,
          svgPath: icons.svg,
          customDir: shortcutDir,
        });
      } catch {
        // non-fatal
      }
    }

    return {
      ok: true,
      fromVersion: beforeManifest.version,
      toVersion: afterManifest.version,
      updatedFilesCount,
      backupDir,
      shortcutPath,
    };
  } finally {
    await fsp.rm(tmpWork, { recursive: true, force: true }).catch(() => {});
  }
}

function parseCliArgs(argv) {
  const out = { checkOnly: argv.includes("--check"), noShortcut: argv.includes("--no-shortcut"), from: "", repo: "", branch: "main", shortcutDir: null };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--from" && argv[i + 1]) out.from = argv[++i];
    else if (argv[i] === "--repo" && argv[i + 1]) out.repo = argv[++i];
    else if (argv[i] === "--branch" && argv[i + 1]) out.branch = argv[++i];
    else if (argv[i] === "--shortcut-dir" && argv[i + 1]) out.shortcutDir = path.resolve(argv[++i]);
  }
  return out;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = parseCliArgs(process.argv.slice(2));
  if (args.checkOnly) {
    checkRemoteUpdate({ rootDir: ROOT_DIR, repo: args.repo, branch: args.branch })
      .then((res) => console.log(JSON.stringify(res, null, 2)))
      .catch((err) => { console.error(err.message); process.exitCode = 1; });
  } else {
    const target = process.argv.includes("--installed") ? process.cwd() : ROOT_DIR;
    if (!fs.existsSync(path.join(target, "web", "server.mjs"))) throw new Error("Missing GravityTavern installation");
    applySafeUpdate({
      rootDir: target,
      fromPath: args.from,
      repo: args.repo,
      branch: args.branch,
      noShortcut: args.noShortcut,
      shortcutDir: args.shortcutDir,
    })
      .then((res) => {
        console.log(`✅ 更新完成: v${res.fromVersion} -> v${res.toVersion}（更新程序文件 ${res.updatedFilesCount} 个，个人存档 100% 保留）`);
        console.log(`   配置备份目录: ${res.backupDir}`);
        if (res.shortcutPath) console.log(`   桌面快捷方式: ${res.shortcutPath}`);
      })
      .catch((err) => {
        console.error("❌ 更新失败:", err.message || err);
        process.exitCode = 1;
      });
  }
}

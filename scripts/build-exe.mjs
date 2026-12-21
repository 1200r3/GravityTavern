#!/usr/bin/env node
import { generateAppIcons } from "./gen-icon.mjs";
/**
 * Builds dist/GravityTavern-Setup.exe (native Windows single-file installer with embedded custom .ico & clean release zip).
 * Uses built-in .NET Framework 4 csc.exe after the Acorn release check.
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { buildCleanRelease } from "./build-release.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

function findCscExe() {
  const candidates = [
    "C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe",
    "C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe",
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

async function main() {
  const { releaseDir, zipPath } = await buildCleanRelease(path.join(ROOT_DIR, "dist"));
  if (!zipPath || !fs.existsSync(zipPath)) {
    throw new Error("Clean release zip was not generated; cannot compile Windows .exe installer.");
  }

  const csc = findCscExe();
  if (!csc) {
    throw new Error("Windows .NET csc.exe not found; skipping .exe compilation.");
  }

  const csSource = path.join(ROOT_DIR, "scripts", "GravityTavernSetup.cs");
  const { ico: icoPath } = await generateAppIcons(releaseDir);
  const exeOut = path.join(ROOT_DIR, "dist", "GravityTavern-Setup.exe");

  const args = [
    "/nologo",
    "/optimize+",
    "/target:winexe",
    `/out:${exeOut}`,
    `/win32icon:${icoPath}`,
    "/reference:System.Windows.Forms.dll",
    "/reference:System.IO.Compression.dll",
    "/reference:System.IO.Compression.FileSystem.dll",
    `/resource:${zipPath},GravityTavern.zip`,
    csSource,
  ];

  const res = spawnSync(csc, args, { cwd: ROOT_DIR, encoding: "utf8", windowsHide: true });
  if (res.status !== 0) {
    throw new Error(`csc.exe compilation failed:\n${res.stdout}\n${res.stderr}`);
  }

  const stat = fs.statSync(exeOut);
  console.log(`✅ Windows one-click .exe installer built: ${exeOut} (${Math.round(stat.size / 1024)} KB)`);
  console.log(`   Clean source folder: ${releaseDir}`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exitCode = 1;
});

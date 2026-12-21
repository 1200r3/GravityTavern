#!/usr/bin/env node
/**
 * One-click zero-dependency setup for GravityTavern (引力酒馆 / AgyTavern).
 * Works in a clean GitHub clone or extracted zip on Windows, macOS, and Linux:
 * 1. Verifies Node.js >= 18 and generates custom app icons (.ico / .png / .svg)
 * 2. Seeds clean starter templates (without overwriting any existing saves)
 * 3. Runs doctor checks for Antigravity CLI (agy) & Google login state
 * 4. Creates a Desktop application launch icon/shortcut
 * 5. Launches the standalone Desktop App Window (unless --no-launch)
 */

import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import readline from "node:readline/promises";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { generateAppIcons } from "./gen-icon.mjs";
import { resolveAgyBinary } from "../web/agy.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

function parseArgs(argv) {
  const out = {
    noLaunch: argv.includes("--no-launch"),
    noShortcut: argv.includes("--no-shortcut"),
    installAgy: argv.includes("--install-agy"),
    shortcutDir: null,
  };
  const idx = argv.indexOf("--shortcut-dir");
  if (idx >= 0 && argv[idx + 1]) {
    out.shortcutDir = path.resolve(argv[idx + 1]);
  }
  return out;
}

async function seedCleanStarterIfNeeded(rootDir) {
  const requiredDirs = [
    "characters/pcs",
    "characters/npcs",
    "world",
    "state",
    "turns",
    "sessions/logs",
    "sessions/campaigns",
    "presets",
    "modules",
    "assets",
  ];
  for (const rel of requiredDirs) {
    await fsp.mkdir(path.join(rootDir, rel), { recursive: true });
  }

  const starterDir = path.join(rootDir, "templates", "starter");
  const statePath = path.join(rootDir, "state", "current_state.md");
  const pcsDir = path.join(rootDir, "characters", "pcs");
  const hasState = fs.existsSync(statePath);
  const hasPc = fs.existsSync(pcsDir) && fs.readdirSync(pcsDir).some((f) => f.endsWith(".md"));

  if (!hasState && !hasPc && fs.existsSync(starterDir)) {
    const copyMissing = async (src, dst) => {
      const entries = await fsp.readdir(src, { withFileTypes: true });
      for (const ent of entries) {
        const s = path.join(src, ent.name);
        const d = path.join(dst, ent.name);
        if (ent.isDirectory()) {
          await fsp.mkdir(d, { recursive: true });
          await copyMissing(s, d);
        } else if (ent.isFile() && !fs.existsSync(d)) {
          await fsp.mkdir(path.dirname(d), { recursive: true });
          await fsp.copyFile(s, d);
        }
      }
    };
    await copyMissing(starterDir, rootDir);
    return true;
  }
  return false;
}

async function createDesktopShortcut(rootDir, { icoPath, svgPath, customDir = null }) {
  const appDisplayName = "GravityTavern";

  if (process.platform === "win32") {
    const targetBat = path.join(rootDir, "start-mobile.bat");
    const tmpPs1 = path.join(os.tmpdir(), `gt-shortcut-${process.pid}-${Date.now()}.ps1`);
    const shortcutName = "引力酒馆 GravityTavern.lnk";
    const destExpr = customDir
      ? `'${customDir.replace(/'/g, "''")}'`
      : "[Environment]::GetFolderPath('Desktop')";

    const psScript = [
      "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8",
      `$destDir = ${destExpr}`,
      "if (-not (Test-Path $destDir)) { New-Item -ItemType Directory -Force -Path $destDir | Out-Null }",
      "$legacyLnk = Join-Path $destDir '夜光酒馆（手机端）.lnk'",
      "if (Test-Path $legacyLnk) { Remove-Item -Path $legacyLnk -Force -ErrorAction SilentlyContinue }",
      `$lnkPath = Join-Path $destDir '${shortcutName}'`,
      "$ws = New-Object -ComObject WScript.Shell",
      "$sc = $ws.CreateShortcut($lnkPath)",
      `$sc.TargetPath = '${targetBat.replace(/'/g, "''")}'`,
      `$sc.WorkingDirectory = '${rootDir.replace(/'/g, "''")}'`,
      `$sc.IconLocation = '${icoPath.replace(/'/g, "''")}, 0'`,
      "$sc.WindowStyle = 7",
      "$sc.Description = 'GravityTavern - Antigravity Local & Mobile Tavern'",
      "$sc.Save()",
      "Write-Output $lnkPath",
    ].join("\r\n");

    // Write UTF-8 with BOM so Windows PowerShell 5.1 preserves Chinese filename cleanly
    await fsp.writeFile(tmpPs1, "\uFEFF" + psScript, "utf8");
    try {
      const res = spawnSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", tmpPs1], {
        encoding: "utf8",
        windowsHide: true,
      });
      if (res.status !== 0) {
        throw new Error(res.stderr || res.stdout || "PowerShell shortcut creation failed");
      }
      return res.stdout.trim();
    } finally {
      await fsp.rm(tmpPs1, { force: true }).catch(() => {});
    }
  }

  const desktopDir = customDir || path.join(os.homedir(), "Desktop");
  await fsp.mkdir(desktopDir, { recursive: true });

  if (process.platform === "darwin") {
    const cmdPath = path.join(desktopDir, `${appDisplayName}.command`);
    await fsp.writeFile(cmdPath, `#!/usr/bin/env bash\ncd "${rootDir}"\nexec "${rootDir}/start.sh"\n`, { mode: 0o755 });
    return cmdPath;
  }

  const desktopEntryPath = path.join(desktopDir, "gravity-tavern.desktop");
  const entryContent = [
    "[Desktop Entry]",
    "Type=Application",
    "Name=GravityTavern (引力酒馆)",
    "Comment=Zero-dependency Antigravity Local & Mobile RP Tavern",
    `Path=${rootDir}`,
    `Exec=${rootDir}/start.sh`,
    `Icon=${svgPath}`,
    "Terminal=true",
    "Categories=Game;RolePlaying;",
    "",
  ].join("\n");
  await fsp.writeFile(desktopEntryPath, entryContent, { mode: 0o755 });
  return desktopEntryPath;
}

function checkLogin() {
  const bin = resolveAgyBinary();
  // Do not read account details, enumerate models or wait for quota during setup.
  const result = bin && spawnSync(bin, ["login", "--status"], {
    stdio: "ignore", timeout: 8000, windowsHide: true
  });
  const status = result?.status;
  return { agy: { bin, ok: !!bin && !result.error }, authStatus:
    status === 0 ? "verified" : status === 1 ? "required" : "unknown" };
}

async function confirmAction(question) {
  if (process.platform === "win32") {
    const dialog = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
      "Add-Type -AssemblyName System.Windows.Forms; if ([Windows.Forms.MessageBox]::Show($env:GT_DIALOG,'GravityTavern','YesNo','Question') -eq 'Yes') { exit 0 }; exit 1"],
      { env: { ...process.env, GT_DIALOG: question }, windowsHide: true });
    if (!dialog.error) return dialog.status === 0;
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) return false;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try { return /^y(es)?$/i.test((await rl.question(question + " (y/N) ")).trim()); }
  finally { rl.close(); }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const nodeMajor = Number.parseInt(process.versions.node.split(".")[0], 10);
  if (nodeMajor < 18) {
    throw new Error(`需要 Node.js 18+，当前版本为 ${process.version}`);
  }

  console.log("======================================================");
  console.log("  🌌 引力酒馆 · GravityTavern 一键安装与初始化");
  console.log("======================================================");

  const icons = await generateAppIcons(ROOT_DIR);
  console.log(`[1/4] 已生成应用图标: ${path.relative(ROOT_DIR, icons.ico)}`);

  const seeded = await seedCleanStarterIfNeeded(ROOT_DIR);
  console.log(seeded ? "[2/4] 已初始化干净的默认开局模板 (templates/starter -> live)" : "[2/4] 检测到已有酒馆存档，保留现有创作数据");

  let shortcutResult = "(已跳过)";
  if (!args.noShortcut) {
    try {
      shortcutResult = await createDesktopShortcut(ROOT_DIR, {
        icoPath: icons.ico,
        svgPath: icons.svg,
        customDir: args.shortcutDir,
      });
      console.log(`[3/4] 已生成桌面启动图标: ${shortcutResult}`);
    } catch (err) {
      console.warn(`[3/4] 桌面快捷方式创建提示（可忽略，直接运行 start-mobile.bat 即可）: ${err.message}`);
    }
  } else {
    console.log("[3/4] 已跳过桌面快捷方式创建 (--no-shortcut)");
  }

  if (process.env.GT_ENGINE === "api") {
    const { apiConfig } = await import("../web/api-engine.mjs");
    apiConfig();
    console.log("[4/4] API · configuration only, credentials unverified");
  } else {
    let doc = checkLogin();
    const interactive = !args.noLaunch && !args.noShortcut;
    if (!doc.agy.bin && !process.env.AGY_BIN && process.platform === "win32") {
      if (args.installAgy) {
        spawnSync(
          "powershell.exe",
          ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", "irm https://antigravity.google/cli/install.ps1 | iex"],
          { stdio: "inherit" }
        );
        doc = checkLogin();
      }
    }
    if (!doc.agy?.ok && (args.noLaunch || doc.agy.bin)) {
      console.warn(doc.agy?.bin
        ? "CLI 启动失败，请检查 agy --version、执行权限和安全软件，再重新检测。"
        : "未找到 CLI。已安装请检查 PATH 或 AGY_BIN 并重启。未安装请访问 https://antigravity.google/docs/getting-started/?tab=cli");
    } else if (interactive && doc.authStatus === "required" && await confirmAction("未检测到有效登录，是否打开反重力官方登录？")) {
      spawnSync(doc.agy.bin, ["login"], { stdio: "inherit" });
      doc = checkLogin();
    }

    const login = doc.authStatus === "verified" ? "已授权" : doc.authStatus === "required" ? "待登录" : "暂未确认，可先打开本机酒馆";
    console.log(`[4/4] 环境体检完成: Node ${process.version} | agy=${doc.agy.ok ? "已安装" : "未就绪"} | 登录=${login}`);
  }
  console.log("======================================================");

  if (!args.noLaunch) {
    console.log("正在启动 GravityTavern 独立桌面应用窗口…\n");
    const child = spawn(process.execPath, [path.join(ROOT_DIR, "start-desktop.mjs")], {
      cwd: ROOT_DIR,
      stdio: "inherit",
    });
    child.on("exit", (code) => {
      process.exitCode = code ?? 0;
    });
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error("安装初始化失败:", err.message || err);
    process.exitCode = 1;
  });
}

export { seedCleanStarterIfNeeded, createDesktopShortcut };

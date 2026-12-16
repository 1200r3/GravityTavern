import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runDoctorChecks } from "./web/doctor.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3210);
const LOCAL_URL = `http://127.0.0.1:${PORT}`;
const NO_BROWSER = process.argv.includes("--no-browser");

function pingLocalServer(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/api/qr`, { timeout: 1200 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on("error", () => resolve(false));
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer(port, timeoutMs = 12000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await pingLocalServer(port)) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

function findDesktopAppBrowser() {
  if (process.platform === "win32") {
    const candidates = [
      path.join(process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)", "Microsoft\\Edge\\Application\\msedge.exe"),
      path.join(process.env.PROGRAMFILES || "C:\\Program Files", "Microsoft\\Edge\\Application\\msedge.exe"),
      path.join(process.env.PROGRAMFILES || "C:\\Program Files", "Google\\Chrome\\Application\\chrome.exe"),
      path.join(process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)", "Google\\Chrome\\Application\\chrome.exe"),
      path.join(process.env.LOCALAPPDATA || "", "Google\\Chrome\\Application\\chrome.exe"),
    ].filter(Boolean);
    return candidates.find((p) => fs.existsSync(p)) || null;
  }
  if (process.platform === "darwin") {
    const candidates = [
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ];
    return candidates.find((p) => fs.existsSync(p)) || null;
  }
  const candidates = ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/microsoft-edge"];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function openTavernWindow(url) {
  if (NO_BROWSER) return;
  const appBrowser = findDesktopAppBrowser();
  if (appBrowser) {
    const child = spawn(appBrowser, [`--app=${url}`, "--window-size=1120,820"], {
      detached: true,
      stdio: "ignore",
      windowsHide: false,
    });
    child.unref();
    return;
  }
  if (process.platform === "win32") {
    const child = spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore", windowsHide: true });
    child.unref();
  } else if (process.platform === "darwin") {
    const child = spawn("open", [url], { detached: true, stdio: "ignore" });
    child.unref();
  } else {
    const child = spawn("xdg-open", [url], { detached: true, stdio: "ignore" });
    child.unref();
  }
}

async function main() {
  const doc = await runDoctorChecks({ port: PORT, skipPortCheck: true });
  if (!doc.agy?.ok) {
    console.log("\n[提示] 暂未在 PATH 中找到 agy CLI，稍后可在网页右上角[控制台]查看安装指引。");
  } else if (!doc.auth?.ok) {
    console.log("\n[提示] 检测到 agy CLI 尚未登录，请先在新终端运行 `agy` 完成一次登录。");
  }

  const alreadyUp = await pingLocalServer(PORT);
  if (alreadyUp) {
    console.log(`Local-RP 已在运行: ${LOCAL_URL}，正在为你打开独立窗口…`);
    openTavernWindow(LOCAL_URL);
    return;
  }

  const serverEntry = path.join(__dirname, "web", "server.mjs");
  const child = spawn(process.execPath, [serverEntry], {
    cwd: __dirname,
    stdio: "inherit",
    windowsHide: false,
    env: { ...process.env, PORT: String(PORT) },
  });

  const forwardSignal = (sig) => {
    if (!child.killed) child.kill(sig);
  };
  process.on("SIGINT", () => forwardSignal("SIGINT"));
  process.on("SIGTERM", () => forwardSignal("SIGTERM"));

  const ready = await waitForServer(PORT, 12000);
  if (ready) {
    openTavernWindow(LOCAL_URL);
  }

  child.on("exit", (code) => {
    process.exitCode = code ?? 0;
  });
}

main().catch((err) => {
  console.error("启动桌面窗口失败:", err);
  process.exitCode = 1;
});

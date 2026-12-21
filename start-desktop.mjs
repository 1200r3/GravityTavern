import { openTavernWindow } from "./scripts/browser.mjs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3210);
const LOCAL_URL = `http://127.0.0.1:${PORT}`;
const NO_BROWSER = process.argv.includes("--no-browser");

function pingLocalServer(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/api/ready`, { timeout: 1200 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200 && res.headers["x-gravity-tavern"] === "ready"
        ? res.headers["x-gravity-tavern-engine"] || "legacy" : false);
    });
    req.on("error", () => resolve(false));
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer(port, child, timeoutMs = 12000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode) return false;
    const engine = await pingLocalServer(port);
    if (engine) return engine === (process.env.GT_ENGINE || "antigravity");
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

async function main() {
  // Local reading and setup must work without a LAN adapter or a responsive CLI.
  const alreadyUp = await pingLocalServer(PORT);
  if (alreadyUp) {
    if (alreadyUp !== (process.env.GT_ENGINE || "antigravity") || alreadyUp === "api") {
      throw Error("已有酒馆服务正在运行 (" + alreadyUp + ")。请先在原终端按 Ctrl+C 停止服务，再切换或重新配置引擎。");
    }
    console.log(`Local-RP 已在运行: ${LOCAL_URL}，正在为你打开独立窗口…`);
    if (!NO_BROWSER) openTavernWindow(LOCAL_URL);
    return;
  }

  if (!NO_BROWSER && (!process.env.GT_ENGINE || process.env.GT_ENGINE === "antigravity")) {
    const { chooseEngine } = await import("./scripts/first-run.mjs");
    await chooseEngine(__dirname);
  }
  const serverEntry = path.join(__dirname, "web", "server.mjs");
  const child = spawn(process.execPath, [serverEntry, ...(NO_BROWSER ? [] : ["--desktop"])], {
    cwd: __dirname,
    stdio: "inherit",
    windowsHide: false,
    env: { ...process.env, PORT: String(PORT) },
  });

  delete process.env.GT_API_KEY;
  const forwardSignal = (sig) => {
    if (!child.killed) child.kill(sig);
  };
  process.on("SIGINT", () => forwardSignal("SIGINT"));
  process.on("SIGTERM", () => forwardSignal("SIGTERM"));

  child.once("exit", code => { process.exitCode = code ?? 1; });
  const ready = await waitForServer(PORT, child, 12000);
  if (ready) {
    if (!NO_BROWSER) openTavernWindow(LOCAL_URL);
  } else {
    process.exitCode = 1;
    console.log("本机服务尚未就绪，请检查端口或稍后打开 " + LOCAL_URL);
  }

}

main().catch((err) => {
  console.error("启动桌面窗口失败:", err);
  process.exitCode = 1;
});

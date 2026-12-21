import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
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

export function openTavernWindow(url) {
  const env = { ...process.env };
  delete env.GT_API_KEY;
  const appBrowser = findDesktopAppBrowser();
  if (appBrowser) {
    const child = spawn(appBrowser, [`--app=${url}/#gt-app`, "--window-size=1120,820"], {
      env, detached: true,
      stdio: "ignore",
      windowsHide: false,
    });
    child.unref();
    return;
  }
  if (process.platform === "win32") {
    const child = spawn("cmd", ["/c", "start", "", url], { env, detached: true, stdio: "ignore", windowsHide: true });
    child.unref();
  } else if (process.platform === "darwin") {
    const child = spawn("open", [url], { env, detached: true, stdio: "ignore" });
    child.unref();
  } else {
    const child = spawn("xdg-open", [url], { env, detached: true, stdio: "ignore" });
    child.unref();
  }
}

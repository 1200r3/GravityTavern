import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import { join } from "node:path";

const labels = {
  zh: "打开酒馆|防休眠|允许自动休眠|退出酒馆|有新设备申请，请打开酒馆核对配对码|仍在生成，请完成后再退出|显示终端|操作失败|退出后手机将断开连接，确定退出？",
  en: "Open GravityTavern|Keep awake|Allow sleep|Quit GravityTavern|Open to verify a new pairing request|Generation in progress. Wait before quitting.|Show terminal|Action failed|Quit and disconnect mobile devices?",
  ja: "GravityTavern を開く|スリープ防止|スリープを許可|終了|接続申請を確認してください|生成完了後に終了してください|端末を表示|操作に失敗しました|終了するとスマホの接続が切れます。終了しますか？"
};

export function startDesktop({ root, language, open, quit, busy, ownConsole }) {
  const marker = "GT-" + randomUUID();
  const title = ownConsole && process.stdin.isTTY ? "GravityTavern [" + process.pid + "]" : "";
  if (title) process.title = title;
  const env = { ...process.env, GT_CONSOLE: title, GT_MARKER: marker,
    GT_WORDS: labels[language] || labels[Intl.DateTimeFormat().resolvedOptions().locale.split("-")[0]] || labels.en };
  delete env.GT_API_KEY;
  const ps = join(process.env.SystemRoot || "C:\\Windows", "System32/WindowsPowerShell/v1.0/powershell.exe");
  const script = "$ErrorActionPreference='Stop'; Add-Type -Path './scripts/WindowsTray.cs' -ReferencedAssemblies System.Windows.Forms,System.Drawing,System,System.Core; [WindowsTray]::Run(" + process.pid + ")";
  const child = spawn(ps, ["-NoProfile","-NonInteractive","-STA","-Command",script], {
    cwd: root, env, windowsHide: true, stdio: ["pipe","pipe","inherit"]
  });
  let ready = false, until = 0, pending = null;
  const send = line => {
    if (ready && child.stdin.writable) child.stdin.write(line + "\n");
  };
  function finish(ok) {
    if (!pending) return;
    clearTimeout(pending.timeout);
    pending.resolve(ok);
    pending = null;
  }
  function closed() {
    ready = false;
    until = 0;
    finish(false);
  }
  child.once("error", closed);
  child.stdin.on("error", closed);
  child.once("close", closed);
  createInterface({ input: child.stdout }).on("line", line => {
    if (line === "ready") ready = true;
    if (line === "open") open();
    if (line === "exit") { if (busy()) send("busy"); else quit(); }
    if (line === "error") finish(false);
    if (line === "hidden" && pending?.cmd === "hide") finish(true);
    if (/^wake \d+$/.test(line)) {
      until = Number(line.slice(5));
      if (pending?.cmd.startsWith("wake ")) finish(true);
    }
  });
  return {
    state: () => ready ? { until, marker } : null,
    send,
    request(cmd) {
      if (!ready || pending || !/^(hide|wake [0124])$/.test(cmd)) return Promise.resolve(false);
      return new Promise(resolve => {
        pending = { resolve, cmd, timeout: setTimeout(() => finish(false), 3500) };
        send(cmd);
      });
    },
    stop() { send("quit"); child.stdin.end(); closed(); }
  };
}

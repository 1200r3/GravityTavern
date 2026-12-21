import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { resolveAgyBinary } from "../web/agy.mjs";
import { apiConfig } from "../web/api-engine.mjs";

const copy = {
  zh: ["未找到反重力 CLI", "使用反重力订阅需要安装官方 agy 组件。已有有效登录时可自动复用。", "安装反重力 CLI", "配置 API", "先本地阅读", "剧情上下文将发送给此服务商，可能单独计费。密钥仅本次运行有效。", "完整接口地址", "模型 ID", "API 密钥", "连接并启动", "返回", "配置无效。请检查 HTTPS 地址、模型和密钥。", "安装未完成，可以重试或选择其他方式。", "打开官方登录？"],
  en: ["Antigravity CLI not found", "Subscription access requires the official agy CLI. A valid local sign-in can be reused.", "Install CLI", "Configure API", "Read locally", "Your provider receives story context and may charge separately. The key lasts for this run.", "Full endpoint URL", "Model ID", "API key", "Start with API", "Back", "Check the HTTPS address, model and key.", "Install failed. Retry or choose another option.", "Open official sign-in?"],
  ja: ["Antigravity CLI が見つかりません", "サブスクリプションには公式 agy が必要です。有効なログイン情報を利用できます。", "CLI をインストール", "API を設定", "ローカルで読む", "物語の内容が送信され、別途料金がかかる場合があります。キーは今回のみ有効です。", "接続先の完全な URL", "モデル ID", "API キー", "API で起動", "戻る", "HTTPS アドレス、モデルとキーを確認してください。", "インストールできませんでした。もう一度お試しください。", "公式ログインを開きますか？"]
};

async function promptTerminal(t, error, login) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) return { action: "read" };
  let hide = false;
  const output = new Writable({ write(chunk, enc, cb) { if (!hide) process.stdout.write(chunk); cb(); } });
  const rl = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
  try {
    if (login) return { action: /^y(es)?$/i.test(await rl.question(t[13] + " (y/N) ")) ? "login" : "read" };
    console.log(t[0], t[1], error);
    const choice = await rl.question("1 " + t[2] + "   2 " + t[3] + "   3 " + t[4] + " > ");
    if (choice !== "2") return { action: choice === "1" ? "install" : "read" };
    console.log(t[5]);
    const url = await rl.question(t[6] + " (…/v1/chat/completions) > ");
    const model = await rl.question(t[7] + " > ");
    process.stdout.write(t[8] + " > ");
    hide = true;
    const key = await rl.question("");
    return { action: "api", url, model, key };
  } finally { if (hide) process.stdout.write("\n"); rl.close(); }
}

async function ask(root, t, error, login = false) {
  if (process.platform === "win32") {
    const env = { ...process.env, GT_CHOICE: JSON.stringify(t), GT_FAILURE: error, GT_LOGIN: login ? "1" : "0" };
    delete env.GT_API_KEY;
    const r = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-STA", "-Command", readFileSync(join(root, "scripts/FirstRun.ps1"), "utf8")],
      { encoding: "utf8", windowsHide: true, env });
    if (r.status === 0) {
      try { return JSON.parse(r.stdout); } catch { return { action: "read" }; }
    }
  }
  return promptTerminal(t, error, login);
}

export function applyApiChoice(choice, env) {
  const config = { GT_API_URL: choice.url.trim(), GT_API_MODEL: choice.model.trim(), GT_API_KEY: choice.key.trim() };
  apiConfig(config);
  Object.assign(env, config, { GT_ENGINE: "api" });
}

export async function chooseEngine(root) {
  if (resolveAgyBinary()) return;
  const lang = JSON.parse(readFileSync(join(root,"tavern.manifest.json"),"utf8")).defaultLanguage ||
    Intl.DateTimeFormat().resolvedOptions().locale.split("-")[0];
  const t = copy[lang] || copy.en;
  let error = "";
  for (;;) {
    const choice = await ask(root,t,error);
    if (choice.action === "api") {
      try { applyApiChoice(choice, process.env); return; }
      catch { error = t[11]; continue; }
    }
    if (choice.action !== "install") return;
    const install = process.platform === "win32"
      ? spawnSync("powershell.exe", ["-NoProfile", "-Command", "irm https://antigravity.google/cli/install.ps1 | iex"], { stdio: "inherit" })
      : spawnSync("bash", ["-o", "pipefail", "-c", "curl -fsSL https://antigravity.google/cli/install.sh | bash"], { stdio: "inherit" });
    const bin = resolveAgyBinary();
    if (!bin || install.status !== 0) { error = t[12]; continue; }
    const auth = spawnSync(bin, ["login","--status"], { stdio: "ignore", timeout: 8000, windowsHide: true });
    if (auth.status === 1 && (await ask(root,t,"",true)).action === "login") spawnSync(bin, ["login"], { stdio: "inherit" });
    return;
  }
}

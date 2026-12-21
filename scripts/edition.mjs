import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

// Only operate on the staged clean release, never the live workspace.
export async function stageEdition(dir, lang) {
  if (!lang) return;
  if (!["en", "ja"].includes(lang)) throw new Error("Expected en or ja");
  const ja = lang === "ja";
  const replace = async (name, pairs) => {
    const file = path.join(dir, name);
    let text = await readFile(file, "utf8");
    for (const [before, after] of pairs) {
      if (name === "web/server.mjs" && ["仅本次", "记住浏览器", "拒绝", "退出", "未就绪"].includes(before)) {
        text = text.split("\n").map(line => line.includes("console.log") ? line.replaceAll(before, after) : line).join("\n");
      } else text = text.replaceAll(before, after);
    }
    await writeFile(file, text);
  };
  const meta = path.join(dir, "tavern.manifest.json");
  const manifest = JSON.parse(await readFile(meta, "utf8"));
  manifest.displayName = "GravityTavern";
  manifest.defaultLanguage = lang;
  await writeFile(meta, JSON.stringify(manifest, null, 2) + "\n");
  const pref = ["\"rp_lang\"", "\"rp_lang_" + lang + "\""];
  const brand = [["引力酒馆 · GravityTavern", "GravityTavern"], ["引力酒馆 GravityTavern", "GravityTavern"], ["GravityTavern (引力酒馆)", "GravityTavern"], ["引力酒馆", "GravityTavern"]];
  await replace("web/public/index.html", [...brand, pref, ['<html lang="zh-CN"', '<html lang="' + lang + '" data-default-lang="' + lang + '"']]);
  await replace("web/public/i18n.js", [pref]);
  await replace("web/pairing.mjs", [pref, ["preference || navigator.language", 'preference || "' + lang + '" || navigator.language']]);
  await replace("web/server.mjs", [...brand,
    ["默认故事线 · Default", ja ? "最初の物語" : "First story"],
    ["AI 设定助手 · Assistant", ja ? "設定アシスタント" : "Story assistant"],
    ["服务已启动", ja ? "起動しました" : "Ready"],
    ["本机桌面", ja ? "このパソコン" : "Local"],
    ["手机访问 (连上电脑热点或同一 Wi-Fi 后扫码/打开)", ja ? "スマホを同じネットワークに接続してスキャン" : "Scan from a phone on the same network"],
    ["推荐：Windows 热点 IP", "Windows hotspot"], ["当前二维码地址", "QR"],
    ["若未开热点改用 Wi-Fi，可输入编号", ja ? "番号を入力" : "Choose network"],
    ["回车切换二维码", ja ? "Enter で切り替え" : "then press Enter"],
    ["本机可直接使用。手机接入可连接同一局域网或电脑热点，输入 qr 回车刷新。", ja ? "ローカルで利用できます。接続後に qr で更新。" : "Local access ready. Type qr after connecting to a network."],
    ["已检测到 · 模型来源", ja ? "検出済み · モデル" : "Detected · Model source"],
    ["未就绪", ja ? "未接続" : "Not ready"], ["申请 #", ja ? "申請 #" : "Request #"],
    ["配对码", ja ? "ペアリングコード" : "pairing code"],
    ["核对手机" + (ja ? "ペアリングコード" : "pairing code") + "后按回车确认：", ja ? "コードを確認して Enter：" : "Verify the code, then press Enter: "],
    ["数字切换地址 | qr 刷新", ja ? "番号で選択 | qr 更新" : "Number to select | qr refresh"],
    ["仅本次", ja ? "今回のみ" : "Allow once"], ["记住浏览器", ja ? "ブラウザを記憶" : "Remember browser"],
    ["拒绝", ja ? "拒否" : "Deny"], ["退出", ja ? "終了" : "Quit"]
  ]);
  await replace("scripts/setup.mjs", [...brand,
    ["需要反重力命令行组件，是否从 antigravity.google 安装？", ja ? "antigravity.google から CLI をインストールしますか？" : "Install the Antigravity CLI from antigravity.google?"],
    ["未检测到有效登录，是否打开反重力官方登录？", ja ? "Antigravity にログインしますか？" : "Sign in to Antigravity now?"],
    ["一键安装与初始化", ja ? "セットアップ" : "Setup"],
    ["已生成应用图标", ja ? "アイコン作成済み" : "Icons ready"],
    ["已初始化干净的默认开局模板", ja ? "初期化しました" : "Starter workspace created"],
    ["检测到已有酒馆存档，保留现有创作数据", ja ? "既存データを保持します" : "Existing saves preserved"],
    ["已生成桌面启动图标", ja ? "ショートカット作成済み" : "Shortcut created"],
    ["正在启动 GravityTavern 独立桌面应用窗口…", ja ? "GravityTavern を起動中…" : "Opening GravityTavern…"],
    ["检测到 agy CLI 尚未登录 Google 账号，是否现在在当前窗口运行", ja ? "ログインしますか？" : "Sign in now with"],
    ["完成授权登录？", "?"], ["环境体检完成", ja ? "環境チェック" : "System check"],
    ["已授权", ja ? "認証済み" : "Verified"], ["待登录", ja ? "要ログイン" : "Required"],
    ["暂未确认，可先打开本机酒馆", ja ? "未確認" : "Unknown"], ["已安装", ja ? "インストール済み" : "Installed"],
    ["未就绪", ja ? "未接続" : "Not ready"], ["登录=", ja ? "ログイン=" : "Login="]
  ]);
  if (ja) await replace("templates/starter/sessions/logs/active_session.md", [
    ["Active Session Log", "セッション記録"],
    ["Workspace shell initialized (Turn 0). Import your character cards or start a new session to begin writing.", "準備ができました。キャラクターカードを読み込むか、新しいセッションを始めましょう。"]
  ]);
}

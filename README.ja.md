[English](./README.md) · [简体中文](./README.zh-CN.md) · [日本語](./README.ja.md)

# 🌌 GravityTavern（引力酒場）

> **パソコンは机の上に。ベッドでスマホやタブレットを開いて、契約済みの Antigravity (`agy`) 枠のまま自由に物語の続きを。**  
> **リバースプロキシ不要・追加 API キー不要・ゼロ依存のローカル Markdown AI 酒場＆TRPGワークベンチ。**

![Version: v4.2.0](https://img.shields.io/badge/Release-v4.2.0-7c5cff.svg) ![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg) ![Node.js >= 18](https://img.shields.io/badge/Node.js-%E2%89%A518-brightgreen.svg) ![Dependencies: Zero](https://img.shields.io/badge/Dependencies-0%20npm%20packages-orange.svg) ![6 Languages](https://img.shields.io/badge/UI%20Languages-6-informational.svg)

寝る前にもう少しだけ続きを遊びたいけれど、スマホに専用アプリを入れたり、プロキシや別 API を用意したくない方に。  
**GravityTavern** はパソコン上の公式 **Antigravity (`agy`) CLI** サブスクリプションにそのまま直結し、スマホ・タブレットのブラウザへ本のような快適な読書＆ロールプレイ画面を届けます。

---

## 🚀 30 秒インストール（`v4.2.0`）

どのパッケージにも全 **6 言語**（日本語 / English / 簡体中文 / Français / Русский / Deutsch）を同梱しています。**Node.js 18 以上**のみで動作し、`npm install` は不要です。

| 初期表示言語 | Windows ワンクリック導入 | クロスプラットフォーム ZIP |
| --- | --- | --- |
| 日本語 | [GravityTavern-Setup-ja.exe](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-Setup-ja.exe) | [GravityTavern-v4.2.0-zero-dep-ja.zip](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-v4.2.0-zero-dep-ja.zip) |
| ブラウザ言語に合わせる | [GravityTavern-Setup.exe](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-Setup.exe) | [GravityTavern-v4.2.0-zero-dep.zip](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-v4.2.0-zero-dep.zip) |
| English | [GravityTavern-Setup-en.exe](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-Setup-en.exe) | [GravityTavern-v4.2.0-zero-dep-en.zip](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-v4.2.0-zero-dep-en.zip) |

- チェックサム：[SHA256SUMS.txt](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/SHA256SUMS.txt) ・ すべてのリリース：[GitHub Releases](https://github.com/1200r3/GravityTavern/releases/latest)
- **ソースから起動**：Node.js 18+ を用意し、Windows は [`install.bat`](./install.bat)、macOS / Linux は `./scripts/install.sh` を実行してください。

---

## 🛏️ ベッドで遊ぶ 3 ステップ

スマホにアプリを入れたり、別途 API キーを設定する必要はありません：

1. **パソコンで GravityTavern を起動**：公式 `agy` の有効なログインを自動で再利用します（見つからない場合は公式 CLI のインストール、API 設定、ローカル閲覧から選べます）。
2. **スマホ / タブレットで QR を読み取る**：同じ Wi-Fi またはパソコンのホットスポットに接続し、ブラウザで開きます。
3. **4 桁のペアリングコードを照合して許可**：パソコンの画面または端末で許可します（申請 `#1` の場合：`y 1` でブラウザを記憶、`o 1` で今回のみ、`n 1` で拒否）。

> **ベッドサイド活用のヒント**：
> - **画面は消しても大丈夫**ですが、パソコンの電源・ネットワーク接続・酒場の起動は維持してください。
> - **Windows** では「スマホ接続」パネルまたはトレイメニューから **1・2・4 時間の自動スリープ防止**を設定でき、右上の下矢印で**システムトレイに格納**できます（ダブルクリックで復帰、起動端末は閉じないでください。蓋を閉じる・手動スリープで接続は中断されます）。
> - 寮や学校の Wi-Fi で端末間通信が遮断される場合は、パソコンのホットスポットをご利用ください。

---

## ✨ 主な特徴

- **🪪 リバースプロキシ不要・公式 `agy` サブスク直結**：非公式プロキシやトークン抽出を一切使わず公式ローカル CLI に直接接続。Gemini 4 (Carbon / Neon / Hydrogen / Orchestrator)、Gemini Helium、Claude 5.5 の全 **23 選択肢**をワンクリック切替。
- **🔀 複数ストーリー並行生成（v4.2）**：物語 A の長文生成をバックグラウンドで進めながら、物語 B に切り替えて送信可能。サイドバーで各物語の進行・新着・再試行を独立管理。
- **📖 読書位置キープ＆切断リカバリ**：ストリーミング出力中や完了時に勝手に最下部へジャンプせず、物語ごとに読書位置を記憶。通信断からの復帰時は送信レシートを照合して二重送信を抑止。
- **📱 スマホ＆旧型タブレット対応**：ES2018 準拠 JS・ネイティブ Gzip 圧縮・端末別レイアウトにより、iPhone / Android / iPad / 旧型 Android タブレットの WebView でも軽快に動作。
- **🧹 クリーンシェル＆SillyTavern 互換**：著作権リスクのある同梱シナリオ・事前キャラは一切含まず、PNG（`ccv3`/`chara`）・JSON キャラカード、複数挨拶 `< 1/N >`、ワールド設定、プリセットをゼロ依存でインポート。すべてローカルの純粋な `.md` ファイルとして保存。
- **🌿 ターン分岐・スライダー移動・CoC 7版 / D&D 5版 ダイス**：任意ターンからの並列分岐（`🌿`）、スライダー移動（`📍`）、`crypto.randomInt` 真乱数ダイス＆HP/SAN/MP クイックバーを搭載。
- **🎨 3 種のスキン・6 言語 UI・セーブ保護アップデート**：書斎読書 / ライトノベル / TRPG 調書の 3 スキンと 6 言語（日本語 / English / 簡体中文 / Français / Русский / Deutsch）に対応。`update.bat` / `scripts/update.mjs` でセーブデータや編集済みプリセットを保持したまま安全に更新できます。

---

## 🤖 AI エージェント向けクイック導入（AI Quickstart）

1. **Node.js 18+ 確認 & 環境診断（`npm install` 不要）**:
   ```bash
   node web/doctor.mjs --json
   ```
2. **ワンクリック初期セットアップ & デスクトップアイコン生成**:
   - **Windows**: `powershell -ExecutionPolicy Bypass -File scripts/install.ps1 -NoLaunch`（`agy` 未導入時の案内は [AGENT_INSTALL.md](./AGENT_INSTALL.md) 参照）
   - **macOS / Linux**: `chmod +x start.sh scripts/install.sh && ./scripts/install.sh --no-launch`
3. **起動**: `node start-desktop.mjs`（または `node web/server.mjs` を起動して `http://localhost:3210` を開く）

---

## 🔌 オプション：CLI を使わず API で遊ぶ

`agy` がない場合は起動時の **「API を設定」** を選択します。既に `agy` がある Windows 環境で切り替えたい場合は酒場を終了して `scripts/start-api.cmd` を開き、Chat Completions の完全な URL（例 `https://example.com/v1/chat/completions`）、モデル ID、API キーを入力します（キーは非表示でセーブデータに残りません）。他環境では `GT_ENGINE=api`、`GT_API_URL`、`GT_API_MODEL`、`GT_API_KEY` を設定して `node start-desktop.mjs` を実行してください（HTTP と空キーはループバック接続のみ許可）。

API モードではエージェントツールを使わず返信をまとめて表示します。プロンプトやキャラ・世界設定・文脈がサービス側へ送信され別料金が発生する場合があるため、信頼できるサービスのみ接続してください。契約枠の枯渇で自動切替は行われません。通常通り再起動すると Antigravity CLI に戻ります。

---

## 📄 ライセンス

[MIT License](./LICENSE) — ゼロ依存・オリジナル実装。Star 🌟 や Issue / PR を歓迎します！

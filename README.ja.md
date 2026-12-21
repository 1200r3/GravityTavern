[English](./README.md) · [简体中文](./README.zh-CN.md) · [日本語](./README.ja.md)

# GravityTavern

> **パソコンは机の上に。ベッドでスマホを開いて、物語の続きを。**

お使いの Antigravity の契約枠で遊べます。スマホにアプリを入れたり、別途 API キーを設定したりする必要はありません。

1. GravityTavern を起動します。agy が見つからない場合は公式 CLI のインストール、API の設定、ローカル閲覧から選べます。既存のログイン情報を利用できます。
2. スマホを同じネットワークかパソコンのホットスポットに接続し、QR コードを読み取ってブラウザで開きます。
3. ペアリングコードを照合し、パソコンの端末で接続を許可します。自分のスマホならブラウザを記憶させておくと、認証が有効な間は同じブラウザとアドレスから再開できます。

画面は消しても構いません。パソコンはスリープさせず、ネット接続と酒場の起動状態を保ってください。寮の Wi-Fi で端末同士が通信できない場合は、パソコンのホットスポットをお試しください。利用できるモデルと上限は契約によって異なります。

## CLI を使わず API で遊ぶ

Windows では接続パネルから 1・2・4 時間のスリープ防止を設定できます。右上の矢印でトレイに格納し、ダブルクリックで復帰します。端末は閉じないでください。

agy がない場合は起動時の「API を設定」を選択します。既に agy がある場合は酒場を終了してから、Windows で `scripts/start-api.cmd` を開き、Chat Completions の完全な URL（例 `https://example.com/v1/chat/completions`）、モデル ID、キーを入力します。キーは画面に表示されず、セーブデータにも残りません。ほかの環境ではプロセスに `GT_ENGINE=api`、`GT_API_URL`、`GT_API_MODEL`、`GT_API_KEY` を設定し、Node.js 18 以上で `node start-desktop.mjs` を実行します。HTTP とキーの省略はループバック接続に限ります。

API モードでは返信をまとめて表示します。エージェントのツールは使いません。プロンプトやキャラクター情報、世界設定、物語の文脈が送信されるため、信頼できるサービスを選んでください。別途料金が発生する場合があります。契約枠を使い切っても自動では切り替わりません。終了後、通常の方法で起動すると Antigravity に戻ります。

---

- **Windows ワンクリック導入（推奨）**: [GitHub Releases](https://github.com/1200r3/GravityTavern/releases/latest) から **`GravityTavern-Setup.exe`** をダウンロードして実行するだけで、デスクトップアイコン生成から起動まで完了します。

## 🤖 AI エージェント向けクイック導入（AI Quickstart）

1. **Node.js 18+ 確認 & 環境診断（`npm install` 不要）**:
   ```bash
   node web/doctor.mjs --json
   ```
2. **ワンクリック初期セットアップ & デスクトップアイコン生成**:
   - **Windows**: `powershell -ExecutionPolicy Bypass -File scripts/install.ps1 -NoLaunch`
   - **macOS / Linux**: `chmod +x start.sh scripts/install.sh && ./scripts/install.sh --no-launch`
3. **起動**: `node start-desktop.mjs`（または `node web/server.mjs` をバックグラウンド起動し `http://localhost:3210` をブラウザで開く）

---

## ✨ 主な特徴

- **🛡️ リバースプロキシ不要・公式 `agy` サブスク直結**: 非公式プロキシやトークン抽出を一切使わず公式ローカル CLI に直接接続します。Gemini 4 (Carbon/Neon/Hydrogen/Orchestrator)、Gemini Helium と Claude 5.5 の全 23 選択肢をワンクリック切替。
- **📱 スマホ＆タブレット LAN/テザリング QR 接続**: 旧型タブレット WebView 互換（ES2018 準拠＆Gzip圧縮）とタブレット専用レイアウトに対応。4 桁のコードを照合し、パソコンでブラウザごとに許可します。申請 #1 の場合は `y 1` で記憶、`o 1` で今回のみ許可、`n 1` で拒否できます。
- **🧹 クリーンシェル設計 & SillyTavern 互換**: 著作権リスクのある同梱シナリオ・事前キャラは一切含まず、PNG/JSON キャラカード・ワールド設定・プリセットをそのままインポート可能。
- **🌿 ターン分岐（フォーク）& スライダー移動**: 任意のターンから分岐セーブを作成したり、スライダー・数値指定で過去ターンへ即ジャンプ可能。
- **🎲 CoC 7版 / D&D 5版 ダイス & 多言語UI**: 日本語 / English / 簡体中文を画面上部から即切替、`crypto.randomInt` による真乱数判定と HP/SAN/MP クイックバーを搭載。
- **⬆️ セーブデータ保護アップデート**: `update.bat` / `scripts/update.mjs` でキャラクター・ワールド・履歴を 100% 保持したまま安全に最新版へ更新できます。

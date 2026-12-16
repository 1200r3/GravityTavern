[English](./README.md) · [简体中文](./README.zh-CN.md) · [日本語](./README.ja.md)

# 🌌 GravityTavern (`AgyTavern` / 引力酒場)

> **Google Antigravity (`agy`) 専用・ゼロ依存ローカルデスクトップ＆スマホLAN Markdownロールプレイ / TRPG 酒場**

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

- **🪪 Antigravity CLI 直結・ゼロ依存**: 外部パッケージ不要。Gemini 4 (Carbon/Neon/Hydrogen) と Claude 5.5 をワンクリック切替。
- **📱 スマホLAN/テザリング QR 接続**: ターミナル＆画面ポップアップの両方でデバイス単位のワンクリック承認（永続許可 / 1回のみ / 拒否）に対応。
- **🧹 クリーンシェル設計 & SillyTavern 互換**: 著作権リスクのある同梱シナリオ・事前キャラは一切含まず、PNG/JSON キャラカード・ワールド設定・プリセットをそのままインポート可能。
- **🌿 ターン分岐（フォーク）& スライダー移動**: 任意のターンから分岐セーブを作成したり、スライダー・数値指定で過去ターンへ即ジャンプ可能。
- **🎲 CoC 7版 / D&D 5版 ダイス & 多言語UI**: 日本語 / English / 簡体中文を画面上部から即切替、`crypto.randomInt` による真乱数判定と HP/SAN/MP クイックバーを搭載。
- **⬆️ セーブデータ保護アップデート**: `update.bat` / `scripts/update.mjs` でキャラクター・ワールド・履歴を 100% 保持したまま安全に最新版へ更新できます。

# GravityTavern v4.2.0 · 手机续玩与多故事并行

电脑开着，屏幕可以关。连上手机后，可以让一个故事在后台生成，切到另一个故事继续玩。

## 下载安装

| 默认语言 | Windows 安装包 | 便携包 |
| --- | --- | --- |
| 跟随浏览器 | [安装 EXE](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-Setup.exe) | [下载 ZIP](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-v4.2.0-zero-dep.zip) |
| English | [Windows](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-Setup-en.exe) | [ZIP](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-v4.2.0-zero-dep-en.zip) |
| 日本語 | [Windows](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-Setup-ja.exe) | [ZIP](https://github.com/1200r3/GravityTavern/releases/download/v4.2.0/GravityTavern-v4.2.0-zero-dep-ja.zip) |

任选一个版本，内含六种界面语言。升级前请备份工作区，等待生成完成后退出旧服务。升级后刷新手机页面。需要 Node.js 18 或以上版本，无需安装运行时 npm 依赖。请从上表选择纯净包，校验值见附件 SHA256SUMS.txt。

## 相比 v4.1.0 的更新

- **扫码接入提醒**。电脑酒馆、二维码面板、窗口标题和终端会提示新申请，还可开启桌面通知。核对手机配对码后，点按钮或在终端输入 `o 1` 仅本次、`y 1` 记住、`n 1` 拒绝。数字换成实际申请号。多个网络地址可切换二维码，电脑单独使用无需开热点。
- **多故事并行**。A 正在生成时可以切到 B 发送。侧栏显示各故事的进度、新内容与失败状态。每个故事分别保存正文和回合快照，失败重试绑定原故事。同一故事仍一次生成一轮。多设备仍同步当前故事，并发请求受服务商额度和限流约束。
- **阅读与断线恢复**。流式输出和回复完成时不再自动跳到底部。保留手动跳转，按故事记住同一标签页的阅读位置。连接中断时显示重连状态，恢复后核对发送回执，减少误重发。服务重启后无法核对之前的内存回执。
- **首次启动与 API**。默认使用官方 Antigravity CLI，优先复用有效登录。找不到 agy 时可安装官方组件、直接填写 Chat Completions 接口或进入本地阅读。安装指南加入 Agent 代装流程。已有 CLI 的 Windows 用户仍可通过 `scripts/start-api.cmd` 选择 API。
- **Windows 托盘与防休眠**。在“连接手机”面板或托盘右键菜单选择 1、2、4 小时，默认关闭。点击独立窗口右上角的收纳按钮，双击托盘图标恢复。保留启动终端。到期或退出服务后恢复自动休眠。合盖、手动睡眠和关机会中断连接。
- **开局与存档**。改进角色卡导入、单角色开场白和引擎未就绪提示。修复过期页面提交到错误故事、额度错误触发多余重试，以及 Windows 文件短暂占用导致的部分写入失败。

## 使用前请留意

手机需要与电脑网络互通，请仅在可信网络配对。API 模式支持文本生成，服务商会收到相关剧情上下文，可能另行收费。密钥仅供本次进程使用。订阅额度用完不会自动切换到 API。当前版本未接入 DeepSeek Harness 订阅。

验证覆盖 Node.js 18.20.8 与 24.19.0 各 28 项测试、ES2018 前端解析、Windows 托盘恢复、模拟手机扫码及并行生成。未覆盖所有 iOS 和 Android 真机，也未验证真实订阅并发上限。

## English

Approve new phone requests from the desktop or terminal, run different stories in parallel and keep your reading position as replies arrive. On Windows, minimize to the tray and prevent idle sleep for 1, 2 or 4 hours. If agy is missing, install it, configure a Chat Completions API or read locally. API providers receive story context and may charge separately. Back up your workspace and stop the server before upgrading. Requires Node.js 18+.

## 日本語

スマホの接続申請をパソコンで確認し、複数の物語を並行して進められます。返信が届いても読んでいる位置を維持します。Windows ではトレイへの格納と 1・2・4 時間のスリープ防止に対応しました。agy がない場合は公式 CLI のインストール、API 設定、ローカル閲覧を選べます。API 利用時は物語の内容が送信され、別料金が発生する場合があります。更新前にバックアップを取り、サーバーを終了してください。Node.js 18 以上が必要です。

/** Self-contained because unpaired browsers cannot load the application modules. */
export function renderWaitingHtml(pending) {
  const esc = value => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const number = esc(pending.number);
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="referrer" content="no-referrer">
  <title>GravityTavern</title>
  <style>
    * { box-sizing: border-box; }
    body { margin:0; min-height:100vh; min-height:100dvh; display:flex; flex-direction:column;
      background:#141318; color:#f4efe7; font:15px/1.55 system-ui,sans-serif; padding:16px;
      padding-top:max(16px,env(safe-area-inset-top)); padding-bottom:max(16px,env(safe-area-inset-bottom)); }
    main { width:100%; max-width:410px; margin:auto; padding:24px 20px; text-align:center; overflow-wrap:anywhere;
      background:#201f26; border:1px solid #39363d; border-radius:20px; box-shadow:0 16px 44px #0004; }
    header { color:#edba7d; font-weight:650; letter-spacing:.06em; }
    h1 { font-size:21px; margin:13px 0 5px; line-height:1.35; }
    p { margin:8px 0; color:#d1cad0; }
    small { display:block; color:#bdb5be; font-size:13px; }
    #pair { padding:14px 0; border-radius:14px; background:#17161b; margin:18px 0 14px; }
    strong { display:block; font:600 42px/1.25 ui-monospace,monospace; letter-spacing:.15em;
      padding-left:.15em; color:#f6c58c; }
    details { text-align:left; margin:14px 0; border-top:1px solid #3d3940; padding:12px 0 0; }
    summary { cursor:pointer; color:#ecc18e; }
    .choice { display:flex; gap:10px; align-items:center; margin-top:10px; }
    code { flex:none; padding:3px 9px; border-radius:6px; background:#343039; white-space:nowrap; }
    button { margin-top:14px; width:100%; min-height:44px; padding:10px; border:none; border-radius:10px;
      background:#efbc7d; color:#241910; font:inherit; font-weight:650; cursor:pointer; }
    button:disabled { opacity:.7; }
    :focus-visible { outline:3px solid #fff; outline-offset:4px; }
    [hidden] { display:none; }
  </style>
</head>
<body>
  <main>
    <header>GravityTavern</header>
    <h1 id="heading">等待电脑批准</h1>
    <small>${esc(pending.name)} · ${esc(pending.ip)}</small>
    <div id="pair">
      <small><span id="request">申请</span> #${number} · <span id="label">配对码</span></small>
      <strong>${esc(pending.pairCode)}</strong>
    </div>
    <p id="statusMsg" role="status">请核对电脑弹窗中的配对码。确认一致后，在电脑上选择允许方式。</p>
    <details id="terminal">
      <summary id="instructions">也可在电脑终端输入命令，按回车确认</summary>
      <div class="choice"><code>o ${number}</code><span id="once">仅本次允许</span></div>
      <div class="choice"><code>y ${number}</code><span id="remember">记住此浏览器</span></div>
    </details>
    <small id="pollCounter">正在自动检查授权状态…</small>
    <button id="action" type="button">立即检查</button>
    <noscript>请启用 JavaScript 后刷新页面。Enable JavaScript and reload.</noscript>
  </main>
  <script>
    const pid = ${JSON.stringify(pending.id)};
    const sec = ${JSON.stringify(pending.secret)};
    const el = id => document.getElementById(id);
    let preference = "";
    try { preference = localStorage.getItem("rp_lang"); } catch (_err) { /* storage disabled */ }
    const locale = String(preference || navigator.language || "").toLowerCase();
    const lang = locale.indexOf("ja") === 0 ? "ja" : locale.indexOf("en") === 0 ? "en" : "zh-CN";
    document.documentElement.lang = lang;
    const words = {
      "zh-CN": {
        denied: "电脑已拒绝连接", unknown: "配对申请已过期", again: "重新申请",
        retry: "请确认电脑端已准备好，再重新申请并核对新的配对码。",
        offline: "连接中断，正在重试。请检查电脑端酒馆是否运行，并确认两台设备仍在同一网络。"
      },
      en: {
        heading: "Waiting for approval", request: "Request", label: "Pairing code",
        statusMsg: "Check the code on the computer. If it matches, approve this browser there.",
        instructions: "Or enter a command on the computer and press Enter",
        once: "Allow once", remember: "Remember this browser", pollCounter: "Checking automatically…",
        action: "Check now", denied: "Connection declined", unknown: "Request expired", again: "Request again",
        retry: "When the computer is ready, request access again and compare the new code.",
        offline: "Reconnecting. Check that the tavern is running and both devices are on the same network."
      },
      ja: {
        heading: "PC の承認を待っています", request: "申請", label: "ペアリングコード",
        statusMsg: "PC に表示されたコードと一致することを確認し、PC 側で承認してください。",
        instructions: "PC の端末でコマンドを入力して Enter キーを押す方法もあります",
        once: "今回のみ許可", remember: "このブラウザを記憶", pollCounter: "自動確認中…",
        action: "今すぐ確認", denied: "接続が拒否されました", unknown: "申請の期限が切れました", again: "再申請",
        retry: "PC の準備ができたら再申請し、新しいコードを確認してください。",
        offline: "再接続中です。PC で酒館が起動し、両端末が同じネットワークに接続していることを確認してください。"
      }
    }[lang];
    Object.keys(words).forEach(id => { if (el(id)) el(id).textContent = words[id]; });
    const hint = el("statusMsg").textContent;
    const action = el("action");
    let timer, finished = false, busy = false;
    async function poll() {
      if (busy || finished) return;
      clearTimeout(timer);
      busy = action.disabled = true;
      const ctrl = typeof AbortController === "function" ? new AbortController() : null;
      const timeout = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
      try {
        const res = await fetch("/api/devices/poll?id=" + encodeURIComponent(pid) + "&s=" + encodeURIComponent(sec),
          { cache: "no-store", signal: ctrl ? ctrl.signal : undefined });
        if (!res.ok) throw new Error("poll");
        const result = await res.json();
        if (result.status === "approved") {
          finished = true;
          location.replace("/");
          return;
        }
        if (result.status === "denied" || result.status === "unknown") {
          finished = true;
          el("heading").textContent = words[result.status];
          el("statusMsg").textContent = words.retry;
          el("pair").hidden = el("terminal").hidden = el("pollCounter").hidden = true;
          action.textContent = words.again;
          return;
        }
        if (result.status !== "pending") throw new Error("poll");
        if (el("statusMsg").textContent !== hint) el("statusMsg").textContent = hint;
      } catch (_err) {
        if (el("statusMsg").textContent !== words.offline) el("statusMsg").textContent = words.offline;
      } finally {
        clearTimeout(timeout);
        busy = action.disabled = false;
        if (!finished) timer = setTimeout(poll, 1200);
      }
    }
    action.addEventListener("click", () => { if (finished) location.replace("/"); else poll(); });
    timer = setTimeout(poll, 700);
  </script>
</body>
</html>`;
}

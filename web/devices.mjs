/**
 * LAN Device Authorization & Multi-Device Session Manager.
 * - Loopback (127.0.0.1 / ::1) is automatically trusted as PC Admin Console.
 * - First LAN/mobile visit registers a pending approval request and renders a clean waiting screen.
 * - Admin clicks "Allow Once" or "Permanent Allow" (persisted via hashed token in .web_devices.json).
 */

import fs from "node:fs";
import fsp from "node:fs/promises";
import crypto from "node:crypto";
import path from "node:path";

export function isLoopbackAddress(remoteAddress = "") {
  const ip = String(remoteAddress || "").trim();
  return ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
}

export function isLoopbackRequest(req) {
  return isLoopbackAddress(req?.socket?.remoteAddress || "");
}

export function getClientIp(req) {
  const raw = String(req?.socket?.remoteAddress || "");
  return raw.startsWith("::ffff:") ? raw.slice(7) : raw || "unknown";
}

export function parseUserAgentLabel(ua = "") {
  const s = String(ua || "");
  let os = "未知设备";
  if (/iPad/i.test(s)) os = "iPad 平板";
  else if (/iPhone/i.test(s)) os = "iPhone";
  else if (/Android/i.test(s) && !/Mobile/i.test(s)) os = "Android 平板";
  else if (/Tablet|PlayBook|Silk|HarmonyOS.*Pad|MatePad|MiPad/i.test(s)) os = "平板电脑";
  else if (/Android/i.test(s)) os = "Android 手机";
  else if (/Windows/i.test(s)) os = "Windows";
  else if (/Macintosh|Mac OS/i.test(s)) os = "Mac";

  let browser = "浏览器";
  if (/MicroMessenger/i.test(s)) browser = "微信";
  else if (/Edg/i.test(s)) browser = "Edge";
  else if (/Chrome/i.test(s) && !/Edg/i.test(s)) browser = "Chrome";
  else if (/Safari/i.test(s) && !/Chrome/i.test(s)) browser = "Safari";
  else if (/Firefox/i.test(s)) browser = "Firefox";
  return `${os} · ${browser}`;
}

export function parseCookies(cookieHeader = "") {
  const out = {};
  for (const part of String(cookieHeader || "").split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try { if (k) out[k] = decodeURIComponent(v); } catch (_err) { /* Ignore malformed cookies. */ }
  }
  return out;
}

function sha256(str) {
  return crypto.createHash("sha256").update(str).digest("hex");
}

async function writeAtomicJson(filePath, data) {
  await fsp.mkdir(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
  await fsp.rename(tmp, filePath);
}

export function createDeviceManager(devicesFilePath) {
  let permanentDevices = []; // { id, name, ip, ua, tokenHash, permanent: true, createdAt, lastSeenAt }
  const sessionDevices = new Map(); // tokenHash -> { id, name, ip, ua, tokenHash, permanent: false, createdAt, lastSeenAt }
  const pendingRequests = new Map(); // pendingId -> { id, name, ip, ua, secret, status: "pending"|"approved"|"denied", issuedRawToken?, permanent?, createdAt, updatedAt }

  try {
    if (devicesFilePath && fs.existsSync(devicesFilePath)) {
      const parsed = JSON.parse(fs.readFileSync(devicesFilePath, "utf8"));
      if (Array.isArray(parsed)) permanentDevices = parsed;
    }
  } catch {
    permanentDevices = [];
  }

  let nextNumber = 0;
  let writes = Promise.resolve();
  function savePermanent() {
    const snapshot = permanentDevices.map(device => ({ ...device }));
    writes = writes.catch(() => {}).then(() => writeAtomicJson(devicesFilePath, snapshot));
    return writes;
  }

  function lookup(id) {
    const entry = pendingRequests.get(id);
    if (!entry) return null;
    const ttl = entry.status === "pending" ? 600000 : 30000;
    if (Date.now() - entry.updatedAt < ttl) return entry;
    pendingRequests.delete(id);
    return null;
  }

  function findAuthorizedDevice(req) {
    const cookies = parseCookies(req.headers.cookie || "");
    const rawToken = cookies.lrp_dev;
    const clientIp = getClientIp(req);
    const now = Date.now();
    if (rawToken) {
      const hash = sha256(rawToken);
      const perm = permanentDevices.find((d) => d.tokenHash === hash && now - d.createdAt < 31536000000);
      if (perm) {
        if (now - (perm.lastSeenAt || 0) > 60000) perm.lastSeenAt = now;
        perm.ip = clientIp;
        return perm;
      }
      const sess = sessionDevices.get(hash);
      if (sess) {
        if (now - (sess.lastSeenAt || 0) > 60000) sess.lastSeenAt = now;
        sess.ip = clientIp;
        return sess;
      }
    }
    return null;
  }

  function getOrCreatePendingForRequest(req) {
    const cookies = parseCookies(req.headers.cookie || "");
    const clientIp = getClientIp(req);
    const ua = String(req.headers["user-agent"] || "").slice(0, 180);
    const [pid, proof] = (cookies.lrp_pending || "").split(".");
    const previous = lookup(pid);
    if (previous && previous.secret === proof && previous.status !== "denied") return previous;

    const id = `req_${crypto.randomBytes(6).toString("hex")}`;
    const secret = crypto.randomBytes(12).toString("hex");
    const usedCodes = new Set([...pendingRequests.values()].map(p => p.pairCode));
    let pairCode;
    do { pairCode = String(crypto.randomInt(1000, 10000)); } while (usedCodes.has(pairCode));
    const entry = {
      id,
      secret,
      number: ++nextNumber,
      pairCode,
      name: parseUserAgentLabel(req.headers["user-agent"]),
      ip: clientIp,
      ua,
      status: "pending",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    pendingRequests.set(id, entry);
    if (pendingRequests.size > 40) {
      const oldest = pendingRequests.keys().next().value;
      pendingRequests.delete(oldest);
    }
    return entry;
  }

  async function approvePending(requestId, { permanent = true, customName = "" } = {}) {
    const pending = lookup(requestId);
    if (!pending || pending.status !== "pending") return null;
    pending.status = "saving";

    const rawToken = crypto.randomBytes(24).toString("hex");
    const tokenHash = sha256(rawToken);
    const device = {
      id: `dev_${crypto.randomBytes(5).toString("hex")}`,
      name: String(customName || "").trim() || pending.name,
      ip: pending.ip,
      ua: pending.ua,
      tokenHash,
      permanent: Boolean(permanent),
      createdAt: Date.now(),
      lastSeenAt: Date.now(),
    };

    if (permanent) {
      permanentDevices.unshift(device);
      try {
        await savePermanent();
      } catch (err) {
        permanentDevices = permanentDevices.filter(d => d.id !== device.id);
        pending.status = "pending";
        throw err;
      }
    } else {
      sessionDevices.set(tokenHash, device);
    }

    pending.status = "approved";
    pending.deviceId = device.id;
    pending.issuedRawToken = rawToken;
    pending.permanent = Boolean(permanent);
    pending.updatedAt = Date.now();
    const { id, name, ip, createdAt, lastSeenAt } = device;
    return { id, name, ip, permanent: device.permanent, createdAt, lastSeenAt };
  }

  function denyPending(requestId) {
    const pending = lookup(requestId);
    if (!pending || pending.status !== "pending") return false;
    pending.status = "denied";
    pending.updatedAt = Date.now();
    return true;
  }

  async function renameDevice(deviceId, newName) {
    const clean = String(newName || "").trim().slice(0, 40);
    if (!clean) return false;
    const perm = permanentDevices.find((d) => d.id === deviceId);
    if (perm) {
      perm.name = clean;
      await savePermanent();
      return true;
    }
    for (const sess of sessionDevices.values()) {
      if (sess.id === deviceId) {
        sess.name = clean;
        return true;
      }
    }
    return false;
  }

  async function revokeDevice(deviceId) {
    for (const [id, pending] of pendingRequests) {
      if (pending.deviceId === deviceId) pendingRequests.delete(id);
    }
    const before = permanentDevices.length;
    permanentDevices = permanentDevices.filter((d) => d.id !== deviceId);
    if (permanentDevices.length !== before) {
      await savePermanent();
      return true;
    }
    for (const [hash, sess] of sessionDevices.entries()) {
      if (sess.id === deviceId) {
        sessionDevices.delete(hash);
        return true;
      }
    }
    return false;
  }

  function pollPendingStatus(requestId, secret) {
    const pending = lookup(requestId);
    if (!pending || pending.secret !== secret) {
      return { status: "unknown" };
    }
    return {
      status: pending.status === "saving" ? "pending" : pending.status,
      issuedRawToken: pending.status === "approved" ? pending.issuedRawToken : null,
      permanent: Boolean(pending.permanent),
    };
  }

  function getSnapshot() {
    const pending = [...pendingRequests.values()]
      .filter((p) => p.status === "pending" && Date.now() - p.updatedAt < 10 * 60 * 1000)
      .map(({ id, name, ip, createdAt, number, pairCode }) => ({ id, name, ip, createdAt, number, pairCode }));
    const authorized = [
      ...permanentDevices.map(({ id, name, ip, permanent, createdAt, lastSeenAt }) => ({
        id,
        name,
        ip,
        permanent,
        createdAt,
        lastSeenAt,
      })),
      ...[...sessionDevices.values()].map(({ id, name, ip, permanent, createdAt, lastSeenAt }) => ({
        id,
        name,
        ip,
        permanent,
        createdAt,
        lastSeenAt,
      })),
    ];
    return { pending, authorized };
  }

  function renderWaitingHtml(pending) {
    const esc = (v) => String(v || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>请求接入 · 引力酒馆 GravityTavern</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; background: #141318; color: #ece8df; display: flex; align-items: center; justify-content: center; min-height: 100vh; min-height: 100dvh; padding: 20px; }
    .card { width: 100%; max-width: 440px; background: #1e1d24; border: 1px solid rgba(255,255,255,0.1); border-radius: 18px; padding: 24px 20px; text-align: center; box-shadow: 0 18px 40px rgba(0,0,0,0.45); }
    h2 { margin: 0 0 8px; color: #d8ad74; font-size: 19px; }
    p { margin: 8px 0; font-size: 14px; color: #a7a095; line-height: 1.65; }
    .pill { display: inline-block; margin: 10px 0; padding: 5px 12px; border-radius: 999px; background: rgba(216,173,116,0.15); color: #d8ad74; font-size: 13px; }
    .dot { display: inline-block; width: 8px; height: 8px; border-radius: 999px; background: #d8ad74; animation: p 1.2s infinite; margin-right: 6px; }
    @keyframes p { 0%,100% { opacity: 1; } 50% { opacity: 0.3; } }
    button { margin-top: 12px; background: #d8ad74; color: #191510; border: none; border-radius: 10px; padding: 10px 20px; font-weight: 700; cursor: pointer; font-size: 14px; }
  </style>
</head>
<body>
  <div class="card">
    <h2>🔐 等待电脑端授权接入</h2>
    <div class="pill">${esc(pending.name)} · ${esc(pending.ip)}</div>
    <h2>申请 #${pending.number} · 配对码 ${pending.pairCode}</h2>
    <p id="statusMsg" role="status">请核对电脑上的配对码。在电脑终端输入 <strong>o ${pending.number}</strong> 允许本次，或 <strong>y ${pending.number}</strong> 记住此浏览器，按回车确认。也可使用电脑弹窗。</p>
    <p id="pollCounter" style="font-size:12px;opacity:0.7;">自动检测授权状态中…</p>
    <button type="button" onclick="location.replace('/')">立即检查 / 刷新</button>
  </div>
  <script>
    const pid = ${JSON.stringify(pending.id)};
    const sec = ${JSON.stringify(pending.secret)};
    let ticks = 0;
    async function poll() {
      ticks += 1;
      const counterEl = document.getElementById('pollCounter');
      if (counterEl) counterEl.textContent = '自动检测授权状态中（第 ' + ticks + ' 次）…';
      try {
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const t = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
        const res = await fetch('/api/devices/poll?id=' + encodeURIComponent(pid) + '&s=' + encodeURIComponent(sec), { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
        if (t) clearTimeout(t);
        const j = await res.json();
        if (j.status === 'approved') {
          location.replace('/');
          return;
        }
        if (j.status === 'denied') {
          document.getElementById('statusMsg').textContent = '✕ 电脑端已拒绝本次连接请求。';
          return;
        }
        if (j.status === 'unknown') {
          document.getElementById('statusMsg').textContent = '申请已失效，请刷新重新配对。';
          return;
        }
      } catch (_err) { counterEl.textContent = '连接中断，正在重试。请确认仍连接电脑热点。'; }
      setTimeout(poll, 1200);
    }
    setTimeout(poll, 700);
  </script>
</body>
</html>`;
  }

  return {
    findAuthorizedDevice,
    getOrCreatePendingForRequest,
    approvePending,
    denyPending,
    renameDevice,
    revokeDevice,
    pollPendingStatus,
    getSnapshot,
    renderWaitingHtml,
  };
}

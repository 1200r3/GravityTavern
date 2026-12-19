import os from "node:os";

export function networkUrls(port, host, nets) {
  if (!nets) {
    try { nets = os.networkInterfaces(); }
    catch (_err) { return []; }
  }
  const urls = [];
  for (const [iface, addresses] of Object.entries(nets)) {
    for (const { family, internal, address: ip } of addresses || []) {
      if (internal || (family !== "IPv4" && family !== 4) || ip.startsWith("169.254.")) continue;
      if (!["::", "0.0.0.0", ip].includes(host)) continue;
      urls.push({ iface, ip, url: "http://" + ip + ":" + port, isHotspot: ip.startsWith("192.168.137.") });
    }
  }
  const rank = u => u.isHotspot ? 0 : /virtual|vpn|docker|vmware|wsl|tunnel|vEthernet/i.test(u.iface) ? 3 :
    /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u.ip) ? 1 : 2;
  return urls.sort((a,b) => rank(a) - rank(b));
}

export function createAddressPicker() {
  let selected;
  return (urls, number = 0) => {
    const preferred = urls[number - 1] || urls.find(u => u.url === selected) || urls[0];
    selected = preferred?.url;
    return preferred;
  };
}

// Serve only the actual destination address or the loopback alias, never arbitrary DNS names.
export function trustedRequest(req) {
  const { host, origin } = req.headers;
  if (!host || /[\\/\s@?#]/.test(host)) return false;
  const ip = req.socket.localAddress.replace(/^::ffff:/, "");
  const local = ip === "127.0.0.1" || ip === "::1";
  const address = ip.includes(":") ? "[" + ip + "]" : ip;
  const port = req.socket.localPort;
  const suffix = port === 80 ? "" : ":" + port;
  if (host !== address + suffix && !(local && host === "localhost" + suffix)) return false;
  if (origin && origin !== "http://" + host) return false;
  if (req.method === "GET" || req.method === "HEAD") return true;
  return req.headers["sec-fetch-site"] !== "cross-site" &&
    (Boolean(origin) || /^application\/json(?:;|$)/i.test(req.headers["content-type"] || ""));
}

export async function decideRequest(manager, cmd) {
  const match = /^(y|yes|o|once|n|no)(?:\s+(\d+))?$/.exec(cmd);
  if (!match) return "输入 qr 刷新二维码，或输入 y / o / n 和申请编号。";
  const { pending } = manager.getSnapshot();
  if (!pending.length) return "暂无待授权申请。";
  const target = match[2] ? pending.find(item => String(item.number) === match[2])
    : pending.length === 1 ? pending[0] : null;
  if (!target) return "请指定有效申请编号，如 o " + pending[0].number + "。待处理：" +
    pending.map(p => "#" + p.number + " " + p.name + " " + p.pairCode).join("，");
  if (match[1][0] === "n") return manager.denyPending(target.id) ? "已拒绝 #" + target.number : "申请已失效";
  const permanent = match[1][0] === "y";
  const dev = await manager.approvePending(target.id, { permanent });
  return dev ? (permanent ? "已记住浏览器" : "已允许本次连接") + " #" + target.number + "，手机将自动进入酒馆。" : "申请已失效";
}

import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { applySafeUpdate } from "./update.mjs";
import { createHash } from "node:crypto";
import { createDeviceManager } from "../web/devices.mjs";
import { renderQrSvg } from "../web/qr.mjs";
import { networkUrls, createAddressPicker, decideRequest, trustedRequest } from "../web/lan.mjs";
import { createProbes } from "../web/probes.mjs";
import { parseAndApplyRpOutput, parseMarkdownWithFrontmatter } from "../web/workspace.mjs";
import { detectJsonKind } from "../web/imports.mjs";
import { rollNdX } from "../web/trpg.mjs";
import { verifyBrowserSyntax, verifyCleanReleaseTree } from "./build-release.mjs";

async function scratch(t) {
  const dir = await mkdtemp(join(tmpdir(), "gravity-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

const phone = (cookie = "") => ({
  socket: { remoteAddress: "192.0.2.2" }, headers: { cookie, "user-agent": "iPhone Safari" }
});

test("same address and browser label never confer trust, revoke invalidates approval", async t => {
  const file = join(await scratch(t), "devices.json");
  const m = createDeviceManager(file);
  const a = m.getOrCreatePendingForRequest(phone());
  const b = m.getOrCreatePendingForRequest(phone());
  assert.notEqual(a.id, b.id);
  assert.equal(m.getOrCreatePendingForRequest(phone("lrp_pending=" + a.id + "." + a.secret)).id, a.id);
  await decideRequest(m, "y");
  assert.equal(m.getSnapshot().pending.length, 2);
  await decideRequest(m, "y " + b.number);
  assert.equal(m.pollPendingStatus(a.id, a.secret).status, "pending");
  assert.equal(m.pollPendingStatus(b.id, "wrong").status, "unknown");
  const tok = m.pollPendingStatus(b.id, b.secret).issuedRawToken;
  assert.ok(tok);
  assert.equal(m.findAuthorizedDevice(phone()), null);
  const approved = phone("lrp_dev=" + tok);
  const id = createDeviceManager(file).findAuthorizedDevice(approved).id;
  assert(!(await readFile(file, "utf8")).includes(tok));
  assert.equal(await m.approvePending(b.id), null);
  await m.revokeDevice(id);
  assert.equal(m.findAuthorizedDevice(approved), null);
  assert.equal(m.pollPendingStatus(b.id, b.secret).status, "unknown");
  assert.equal(createDeviceManager(file).findAuthorizedDevice(approved), null);
  await decideRequest(m, "o");
  assert.equal(m.pollPendingStatus(a.id, a.secret).permanent, false);
  assert.equal(createDeviceManager(file).getSnapshot().authorized.length, 0);
});

test("denied and expired requests cannot be approved", async t => {
  const m = createDeviceManager(join(await scratch(t), "devices.json"));
  const a = m.getOrCreatePendingForRequest(phone());
  await decideRequest(m, "n");
  assert.equal(await m.approvePending(a.id), null);
  const b = m.getOrCreatePendingForRequest(phone());
  b.updatedAt -= 601000;
  assert.equal(await m.approvePending(b.id), null);
  assert.equal(m.pollPendingStatus(b.id, b.secret).status, "unknown");
});

test("address selection survives refresh and falls back after unplugging", () => {
  const addr = address => [{ family: "IPv4", address }];
  const urls = networkUrls(3210, "0.0.0.0", {
    VPN: addr("10.0.0.1"), wifi: addr("192.168.1.1"), hotspot: addr("192.168.137.1")
  });
  assert.deepEqual(urls.map(u => u.iface), ["hotspot", "wifi", "VPN"]);
  const pick = createAddressPicker();
  assert.equal(pick(urls, 2), urls[1]);
  assert.equal(pick(urls), urls[1]);
  assert.equal(pick([urls[0]]), urls[0]);
  assert.equal(pick([]), undefined);
  assert.deepEqual(networkUrls(3210, "0.0.0.0", {}), []);
  assert.equal(networkUrls(3210, "0.0.0.0", { ethernet: addr("192.168.1.42") })[0].url, "http://192.168.1.42:3210");
  // This exact symbol was decoded independently with jsQR.
  assert.equal(createHash("sha256").update(renderQrSvg(urls[0].url)).digest("hex"),
    "e3fde4cc3c9dd3f832530ad9da40d5f2d2718976d42b26266c23280d4f738e0f");
});

test("host and write origin must agree", () => {
  const req = { method: "POST", socket: { localAddress: "127.0.0.1", localPort: 3210 },
    headers: { host: "localhost:3210", origin: "http://localhost:3210" } };
  assert(trustedRequest(req));
  req.headers.origin = "null";
  assert(!trustedRequest(req));
  delete req.headers.origin;
  assert(!trustedRequest(req));
  req.headers["content-type"] = "application/json";
  assert(trustedRequest(req));
  req.headers.host = "other.invalid:3210";
  assert(!trustedRequest(req));
});

test("coalesced probes, stale quota and unavailable models", async () => {
  let calls = 0, clock = 1;
  const probes = createProbes({ now: () => clock, models: async () => [], usage: async () => {
    if (++calls > 1) throw new Error("ETIMEDOUT");
    return [{ remaining: "75%" }];
  } });
  const [a,b] = await Promise.all([probes.usage("demo"), probes.usage("demo")]);
  assert.deepEqual(a,b);
  assert.equal(calls, 1);
  clock += 61000;
  const stale = await probes.usage("demo");
  assert.equal(stale.checkedAt, 1);
  assert.equal(stale.source, "cache");
  assert.equal(stale.authStatus, "unknown");
  assert.equal(stale.usageStatus, "timeout");
  assert.equal((await probes.models("demo")).source, "fallback");
  assert.equal((await probes.usage("other")).source, "fallback");
});

test("workspace, card import, dice and translations", async () => {
  assert.equal(parseMarkdownWithFrontmatter("---\nturn: 7\n---\nhello").frontmatter.turn, 7);
  assert.equal(detectJsonKind({ data: { name: "Demo" } }), "character");
  assert.equal(detectJsonKind({ entries: {} }), "worldbook");
  assert.deepEqual(rollNdX(1, 1), [1]);
  const source = await readFile(new URL("../web/public/i18n.js", import.meta.url), "base64");
  const { t } = await import("data:text/javascript;base64," + source);
  assert.equal(new Set(["en", "ja", "zh-CN"].map(lang => t("loading", lang))).size, 3);
});

test("release rejects incompatible syntax and private files", async t => {
  for (const source of ["x?.a", "x ?? y", "try {} catch {}", "const n = 1_000"]) {
    assert.throws(() => verifyBrowserSyntax(source, "fixture"), /ES2018/);
  }
  verifyBrowserSyntax("const a = async () => 42", "fixture");
  const dir = await scratch(t);
  await writeFile(join(dir, ".web_private.json"), "{}");
  await assert.rejects(verifyCleanReleaseTree(dir), /privacy check FAILED/);
});

test("updating application files keeps saves, imported assets and local metadata", async t => {
  const dir = await scratch(t);
  const rootDir = join(dir, "本地 副本");
  const fromPath = join(dir, "更新来源");
  const protectedFiles = [
    "characters/pcs/demo.md", "world/story.md", "state/current_state.md", "turns/player_input.md",
    "sessions/logs/active_session.md", "sessions/campaigns/demo/checkpoint.md", "imports/card.json",
    "assets/avatars/demo.png", "web/.web_devices.json", "web/.web_chats.json", "web/.web_session.json",
    "web/.web_campaigns.json", "web/.web_bookmarks.json"
  ];
  for (const file of protectedFiles) {
    for (const folder of [rootDir, fromPath]) {
      const dest = join(folder, file);
      await mkdir(dirname(dest), { recursive: true });
      await writeFile(dest, folder === rootDir ? "keep:" + file : "incoming");
    }
  }
  await writeFile(join(fromPath, "web/server.mjs"), "// updated");
  const info = await applySafeUpdate({ rootDir, fromPath, noShortcut: true });
  assert.equal(await readFile(join(rootDir, "web/server.mjs"), "utf8"), "// updated");
  for (const file of protectedFiles) {
    assert.equal(await readFile(join(rootDir, file), "utf8"), "keep:" + file);
  }
  assert.equal(await readFile(join(info.backupDir, "web/.web_devices.json"), "utf8"), "keep:web/.web_devices.json");
});

// Run the actual inline ES2018 client without a browser, external network or device.
test("pairing page stops on denial or expiry and supports explicit retry", async () => {
  const { runInNewContext } = await import("node:vm");
  const manager = createDeviceManager("");
  const entry = manager.getOrCreatePendingForRequest(phone());
  const html = manager.renderWaitingHtml(entry);
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  for (const [language, status, expected] of [
    ["en-US", "denied", "Connection declined"],
    ["ja-JP", "unknown", "申請の期限が切れました"],
    ["zh-CN", "denied", "电脑已拒绝连接"],
  ]) {
    const elements = new Map([...html.matchAll(/id="([^"]+)"/g)].map(([, id]) => [id, {
      textContent: "", hidden: false, addEventListener(event, fn) { this[event] = fn; },
    }]));
    const timers = new Set();
    const redirects = [];
    let response = "offline";
    runInNewContext(script, {
      document: { documentElement: {}, getElementById: id => elements.get(id) },
      navigator: { language },
      setTimeout(fn) { timers.add(fn); return fn; },
      clearTimeout(fn) { timers.delete(fn); },
      location: { replace: url => redirects.push(url) },
      fetch: async () => {
        if (response === "offline") throw Error("offline");
        return { ok: true, json: async () => ({status: response}) };
      },
    });
    const poll = () => [...timers][0]();
    const message = elements.get("statusMsg");
    const hint = message.textContent;
    await poll();
    assert.notEqual(message.textContent, hint);
    assert.equal(timers.size, 1);
    response = "pending";
    await poll();
    assert.equal(message.textContent, hint);
    response = status;
    await poll();
    assert.equal(elements.get("heading").textContent, expected);
    for (const key of ["pair", "terminal", "pollCounter"]) assert(elements.get(key).hidden);
    assert.equal(timers.size, 0);
    assert.equal(redirects.length, 0);
    elements.get("action").click();
    assert.deepEqual(redirects, ["/"]);
  }
});

test("updates preserve edited presets, nested modules, and independent backups", async t => {
  const dir = await scratch(t);
  const rootDir = join(dir, "installed");
  const fromPath = join(dir, "incoming");
  const names = ["presets/default-anti-godmod.json", "modules/campaign/episode.md"];
  for (const base of [rootDir, fromPath]) {
    for (const name of [...names, "web/server.mjs", "tavern.manifest.json"]) {
      const file = join(base, name);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, JSON.stringify({ version: base === rootDir ? "local" : "new" }));
    }
  }
  await writeFile(join(fromPath, "presets/new.json"), "{}");
  const update = () => applySafeUpdate({ rootDir, fromPath, noShortcut: true });
  const first = await update();
  for (const name of names) {
    const local = JSON.stringify({version:"local"});
    assert.equal(await readFile(join(rootDir, name), "utf8"), local);
    assert.equal(await readFile(join(first.backupDir, name), "utf8"), local);
  }
  assert.equal(await readFile(join(rootDir, "presets/new.json"), "utf8"), "{}");
  assert.equal(JSON.parse(await readFile(join(first.backupDir, "tavern.manifest.json"), "utf8")).version, "local");
  const second = await update();
  assert.notEqual(first.backupDir, second.backupDir);
  assert.equal(JSON.parse(await readFile(join(first.backupDir, "tavern.manifest.json"), "utf8")).version, "local");
});

test("release verification rejects custom files even under bundled preset names", async t => {
  for (const name of ["presets/personal.json", "presets/default-anti-godmod.json", "modules/.gitkeep"]) {
    const dir = await scratch(t);
    await mkdir(dirname(join(dir, name)), { recursive: true });
    await writeFile(join(dir, name), JSON.stringify({ systemPrompt: "synthetic private text" }));
    await assert.rejects(verifyCleanReleaseTree(dir), /privacy check FAILED/);
  }
});

test("a sleeping phone can collect approval once awake, without extending the retry window", async t => {
  const m = createDeviceManager(join(await scratch(t), "devices.json"));
  const p = m.getOrCreatePendingForRequest(phone());
  await m.approvePending(p.id, { permanent: false });
  p.updatedAt -= 90000;
  assert.equal(m.pollPendingStatus(p.id, "wrong").status, "unknown");
  assert.equal(m.pollPendingStatus(p.id, p.secret).status, "approved");
  p.claimedAt -= 31000;
  assert.equal(m.pollPendingStatus(p.id, p.secret).status, "unknown");
});

test("a locked log retries file replacement, and persistent failure restores the prior reply", async t => {
  const root = await scratch(t);
  const io = (await import("node:fs/promises")).default;
  const rename = io.rename;
  const log = join(root, "sessions/logs/active_session.md");
  const reply = join(root, "turns/dm_output.md");
  let locks = 2;
  io.rename = async (src, dst) => {
    if (dst === log && locks-- > 0) throw Object.assign(Error("busy"), { code: "EPERM" });
    return rename(src, dst);
  };
  try {
    await parseAndApplyRpOutput(root, { nextTurn: 1, playerSummary: "one", rawReply: "first" });
    const saved = await readFile(reply, "utf8");
    assert.match(saved, /first/);
    const history = await readFile(log, "utf8");
    assert.equal(history.split("first").length, 2);
    locks = 20;
    await assert.rejects(parseAndApplyRpOutput(root, { nextTurn: 2, playerSummary: "two", rawReply: "second" }), /未能保存/);
    assert.equal(await readFile(reply, "utf8"), saved);
    assert.equal(await readFile(log, "utf8"), history);
  } finally { io.rename = rename; }
});

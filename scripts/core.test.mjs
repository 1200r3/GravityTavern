import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { createDeviceManager } from "../web/devices.mjs";
import { renderQrSvg } from "../web/qr.mjs";
import { networkUrls, createAddressPicker, decideRequest, trustedRequest } from "../web/lan.mjs";
import { createProbes } from "../web/probes.mjs";
import { parseMarkdownWithFrontmatter } from "../web/workspace.mjs";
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

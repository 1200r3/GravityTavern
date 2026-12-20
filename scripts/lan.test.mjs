import test from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import { once } from "node:events";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { cp, mkdir, mkdtemp, rm, readdir, writeFile, readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

async function scratch(t) {
  // Server bootstrap writes to the workspace. Only ever import a clean throwaway copy.
  const dir = await mkdtemp(join(tmpdir(), "gt-http-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const root = fileURLToPath(new URL("../", import.meta.url));
  for (const folder of ["web", "scripts"]) {
    await mkdir(join(dir, folder));
    for (const file of await readdir(join(root, folder))) {
      if (file.endsWith(".mjs") && !file.endsWith(".test.mjs")) {
        await cp(join(root, folder, file), join(dir, folder, file));
      }
    }
  }
  for (const name of ["templates/starter", "tavern.manifest.json"]) {
    await cp(join(root, name), join(dir, name), { recursive: true });
  }
  process.env.HOST = "127.0.0.1";
  return dir;
}

test("CLI discovery respects explicit files, PATH and user-local installs", async t => {
  const { resolveAgyBinary } = await import("../web/agy.mjs");
  const dir = await scratch(t);
  const folder = join(dir, ".local", "bin");
  await mkdir(folder, { recursive: true });
  const exe = join(folder, process.platform === "win32" ? "agy.exe" : "agy");
  await writeFile(exe, "");
  assert.equal(resolveAgyBinary({}, dir), exe);
  assert.equal(resolveAgyBinary({ AGY_BIN: dir, PATH: folder }, join(dir, "other")), exe);
  assert.equal(resolveAgyBinary({ AGY_BIN: '"' + exe + '"' }, dir), exe);
});

test("CLI recovery distinguishes late install, failed probes, login and timeout", async t => {
  const dir = await scratch(t);
  delete process.env.AGY_BIN;
  await writeFile(join(dir, "web/agy.mjs"), `
    export const FALLBACK_MODELS = [];
    let mode = "missing";
    export const set = value => mode = value;
    export const resolveAgyBinary = () => mode === "missing" ? null : "test-cli";
    export const buildFallbackCapabilities = bin => ({ available: !!bin, bin });
    export function detectAgyCapabilitiesAsync(bin) {
      if (mode === "broken") return {bin, available:false, probeError:"spawn test EACCES"};
      if (mode === "slow") return {bin, available:true, probeError:"ETIMEDOUT"};
      return buildFallbackCapabilities(bin);
    }
    export async function fetchAvailableModelsAsync() {
      if (mode === "login") throw Error("login required");
      return mode === "offline" ? [] : [{id:"demo"}];
    }
    export async function fetchUsageAsync() {
      if (mode === "login") throw Error("login required");
      return [];
    }
    export function executeAgyWithRetry() { throw Error("unexpected generation"); }
  `);
  const cli = await import(pathToFileURL(join(dir, "web/agy.mjs")));
  const { createAppServer } = await import(pathToFileURL(join(dir, "web/server.mjs")));
  const server = createAppServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => { server.close(); server.closeAllConnections(); });
  const base = "http://127.0.0.1:" + server.address().port + "/api/";
  const state = async () => (await (await fetch(base + "state")).json()).server;
  const post = async path => (await fetch(base + path, {method:"POST", headers: {"Content-Type":"application/json"}, body:"{}"})).json();
  const initial = await state();
  assert.equal(initial.agy.issue, "CLI_NOT_FOUND");
  assert.equal((await post("setup/agy-login")).installed, false);
  cli.set("ready");
  const now = Date.now;
  try {
    Date.now = () => now() + 6000;
    await state();
    const updated = await state();
    assert.equal(updated.agy.available, true);
    assert.notEqual(updated.stateTag, initial.stateTag);
  } finally {
    Date.now = now;
  }
  for (const [mode, issue] of [["broken","EACCES"], ["slow","CLI_TIMEOUT"],
    ["offline","MODELS_UNAVAILABLE"], ["login","LOGIN_REQUIRED"], ["ready",null]]) {
    cli.set(mode);
    const json = await post("models/refresh");
    assert.equal(json.server.agy.issue, issue, mode);
  }
});

test("HTTP pairing, browser isolation, permissions and revocation", async t => {
  const dir = await scratch(t);
  // Replace only the scratch CLI adapter. No local credentials, subprocesses or quota.
  await writeFile(join(dir, "web/agy.mjs"), `
    export const FALLBACK_MODELS = [];
    export const resolveAgyBinary = () => "demo";
    export const buildFallbackCapabilities = () => ({ available: true, bin: "demo" });
    export const detectAgyCapabilitiesAsync = buildFallbackCapabilities;
    export const fetchAvailableModelsAsync = async () => [{ id: "gemini-demo" }];
    export let calls = 0, release;
    export const fetchUsageAsync = () => new Promise(resolve => { release = resolve; });
    export async function executeAgyWithRetry() {
      calls++;
      return { responseText: "Demo response", elapsedMs: 1 };
    }
  `);
  const cli = await import(pathToFileURL(join(dir, "web/agy.mjs")));
  const { createAppServer } = await import(pathToFileURL(join(dir, "web/server.mjs")));
  const server = createAppServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const port = server.address().port;
  function send(path, { phone = false, cookie = "", body, origin } = {}) {
    return new Promise((resolve, reject) => {
      const req = request({ host: "127.0.0.1", port, path, agent: false,
        localAddress: phone ? "127.0.0.2" : "127.0.0.1", method: body ? "POST" : "GET",
        headers: { cookie, "content-type": "application/json", ...(origin ? { origin } : {}) }
      }, res => {
        let text = "";
        res.setEncoding("utf8").on("data", chunk => { text += chunk; });
        res.on("end", () => resolve({ code: res.statusCode, headers: res.headers, text,
          json: text.startsWith("{") ? JSON.parse(text) : null }));
      });
      req.on("error", reject);
      req.end(body && JSON.stringify(body));
    });
  }
  const ready = await send("/api/ready");
  assert.equal(ready.code, 200);
  assert.equal(ready.headers["x-gravity-tavern"], "ready");
  assert.equal((await send("/api/qr")).code, 503);
  assert.equal((await send("/api/state", { phone: true })).code, 401);
  // An editor may update the summary independently of the current turn.
  const before = (await send("/api/state")).json;
  const pollState = "/api/state?sig=" + encodeURIComponent(before.server.stateTag);
  assert.equal((await send(pollState)).json.unchanged, true);
  await mkdir(join(dir, "sessions"), { recursive: true });
  await writeFile(join(dir, "sessions/summary.md"), "Updated summary");
  const changed = (await send(pollState)).json;
  assert.equal(changed.summary, "Updated summary");
  assert.notEqual(changed.server.stateTag, before.server.stateTag);
  // Simulate a new adapter without binding the test server to a LAN interface.
  const os = (await import("node:os")).default;
  const originalInterfaces = os.networkInterfaces;
  try {
    os.networkInterfaces = () => ({ test: [{ address: "127.0.0.1", family: "IPv4", internal: false }] });
    const connected = (await send("/api/state?sig=" + encodeURIComponent(changed.server.stateTag))).json;
    assert.equal(connected.server.urls[0].iface, "test");
    assert.notEqual(connected.server.stateTag, changed.server.stateTag);
  } finally {
    os.networkInterfaces = originalInterfaces;
  }
  const page = await send("/", { phone: true });
  const pending = (await send("/api/state")).json.devices.pending[0];
  assert(page.text.includes(pending.pairCode));
  const secret = /const sec = "([^"]+)"/.exec(page.text)[1];
  const poll = "/api/devices/poll?id=" + pending.id + "&s=" + secret;
  assert.equal((await send(poll, { phone: true })).json.status, "pending");
  const body = { id: pending.id, permanent: false };
  assert.equal((await send("/api/devices/approve", { body, origin: "null" })).code, 403);
  const grant = await send("/api/devices/approve", { body });
  assert.equal(grant.code, 200);
  assert(!grant.text.includes("tokenHash"));
  const result = await send(poll, { phone: true });
  assert.equal(result.json.status, "approved");
  const header = result.headers["set-cookie"][0];
  assert.match(header, /HttpOnly; SameSite=Lax/);
  const mobile = { phone: true, cookie: header.split(";")[0] };
  assert.equal((await send("/api/state", mobile)).json.devices, null);
  assert.equal((await send("/api/state", { phone: true })).code, 401);
  assert.equal((await send("/api/doctor", mobile)).code, 403);
  assert.equal((await send("/api/setup/agy-login", { ...mobile, body: {} })).code, 403);
  assert.equal((await send("/api/ready", mobile)).code, 403);
  assert.equal((await send("/api/mode", { ...mobile, body: { executionMode: "agent" } })).code, 403);
  assert.equal((await send("/api/sessions/fork", { ...mobile, body: { sourceCampaignId: "missing" } })).code, 404);
  const turn = { ...mobile, body: { clientMsgId: "demo", icText: "hello" } };
  const pair = await Promise.all([send("/api/turn", turn), send("/api/turn", turn)]);
  assert(pair.every(response => response.json.accepted), JSON.stringify(pair.map(r => r.json.error)));
  assert.equal(pair.filter(response => response.json.duplicate).length, 1);
  for (let i = 0; !cli.release && i < 100; i++) await new Promise(resolve => setTimeout(resolve, 20));
  const state = (await send("/api/state", mobile)).json;
  assert.equal(state.server.lastError, null);
  assert.equal(cli.calls, 1);
  assert.equal(typeof cli.release, "function");
  assert.equal(state.server.isRunning, false);
  assert.match(await readFile(join(dir, "turns/dm_output.md"), "utf8"), /Demo response/);
  assert(state.checkpoints.length > 0);
  cli.release([]);
  assert.equal((await send("/api/devices/revoke", { body: { id: grant.json.device.id } })).code, 200);
  assert.equal((await send("/api/state", mobile)).code, 401);
});

async function forkFixture(t) {
  const dir = await scratch(t);
  await writeFile(join(dir, "web/agy.mjs"), `
    export const FALLBACK_MODELS = [];
    export const resolveAgyBinary = () => null;
    export const buildFallbackCapabilities = () => ({ available:false, bin:null });
    export const detectAgyCapabilitiesAsync = buildFallbackCapabilities;
    export const fetchAvailableModelsAsync = async () => [];
    export const fetchUsageAsync = async () => [];
    export function executeAgyWithRetry() { throw Error("unexpected generation"); }
  `);
  const load = file => import(pathToFileURL(join(dir, "web", file)));
  const { createAppServer } = await load("server.mjs");
  const { createTurnCheckpoint } = await load("workspace.mjs");
  const server = createAppServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => { server.close(); server.closeAllConnections(); });
  const base = "http://127.0.0.1:" + server.address().port + "/api/";
  async function api(route, body) {
    const response = await fetch(base + route, body ? {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    } : {});
    return { status: response.status, data: await response.json() };
  }
  const campaign = join(dir, "sessions/campaigns/default");
  for (const turn of [1, 3]) {
    const md = "---\nturn: " + turn + "\n---\nStory " + turn;
    for (const file of ["turns/dm_output.md", "state/current_state.md", "turns/player_input.md",
      "sessions/logs/active_session.md", "sessions/summary.md"]) await writeFile(join(dir, file), md);
    if (turn === 1) await createTurnCheckpoint(dir, campaign, turn);
  }
  return { api, dir, campaign };
}

for (const turn of [2, 4]) {
  test("fork rejects missing or future turn " + turn + " without relabeling the current story", async t => {
    const { api } = await forkFixture(t);
    const before = (await api("state")).data;
    const result = await api("sessions/fork", { targetTurn: turn });
    assert.equal(result.status, 404);
    const after = (await api("state")).data;
    assert.deepEqual(after.campaigns, before.campaigns);
    assert.equal(after.server.activeChannel, before.server.activeChannel);
    assert.deepEqual(after.dmOutput, before.dmOutput);
    assert.equal(after.summary, before.summary);
  });
}

test("historical fork reads the exact snapshot, current fork keeps unsaved edits", async t => {
  const { api } = await forkFixture(t);
  const past = await api("sessions/fork", { targetTurn: 1 });
  assert.equal(past.status, 200);
  assert.equal(past.data.dmOutput.body, "Story 1");
  assert.equal(past.data.session.conversationId, null);
  assert.doesNotMatch(past.data.summary, /Story 3/);
  const current = await api("sessions/fork", { sourceCampaignId: "rp:default", targetTurn: 3 });
  assert.equal(current.status, 200);
  assert.equal(current.data.dmOutput.body, "Story 3");
  assert.equal(current.data.session.forkedFrom.turn, 3);
});

test("fork rejects a damaged checkpoint before touching live files", async t => {
  const { api, campaign } = await forkFixture(t);
  await rm(join(campaign, "checkpoints/turn-1/dm_output.md"));
  const result = await api("sessions/fork", { targetTurn: 1 });
  assert.equal(result.status, 404);
  const after = (await api("state")).data;
  assert.equal(after.dmOutput.body, "Story 3");
  assert.equal(after.campaigns.length, 1);
});

test("fork rolls back live files and metadata if session publication fails", async t => {
  const { api, dir } = await forkFixture(t);
  await mkdir(join(dir, "web/.web_session.json"));
  const result = await api("sessions/fork", { targetTurn: 1 });
  assert.equal(result.status, 500);
  const after = (await api("state")).data;
  assert.equal(after.dmOutput.body, "Story 3");
  assert.equal(after.campaigns.length, 1);
  assert.equal(after.server.activeCampaignId, "rp:default");
  assert.equal(JSON.parse(await readFile(join(dir, "web/.web_campaigns.json"), "utf8")).length, 1);
  assert.deepEqual(await readdir(join(dir, "sessions/campaigns")), ["default"]);
  assert.equal((await readdir(join(dir, "web"))).some(file => file.endsWith(".tmp")), false);
});

test("fork at the current turn uses the live edits over an older checkpoint", async t => {
  const { api, dir, campaign } = await forkFixture(t);
  const { createTurnCheckpoint } = await import(pathToFileURL(join(dir, "web/workspace.mjs")));
  await createTurnCheckpoint(dir, campaign, 3);
  await writeFile(join(dir, "turns/dm_output.md"), "---\nturn: 3\n---\nEdited result");
  const result = await api("sessions/fork", { targetTurn: 3 });
  assert.equal(result.status, 200);
  assert.equal(result.data.dmOutput.body, "Edited result");
  const folder = join(dir, "sessions/campaigns", result.data.session.id.slice(3));
  assert.equal(await readFile(join(folder, "summary.md"), "utf8"),
    await readFile(join(folder, "checkpoints/turn-3/summary.md"), "utf8"));
});

test("overlapping forks preserve both original sources and their active channel", async t => {
  const { api } = await forkFixture(t);
  const results = await Promise.all([1, 3].map(targetTurn =>
    api("sessions/fork", { sourceCampaignId: "rp:default", targetTurn })));
  for (const [index, result] of results.entries()) {
    assert.equal(result.status, 200);
    assert.equal(result.data.dmOutput.body, "Story " + [1, 3][index]);
    assert.equal(result.data.session.id, result.data.server.activeChannel);
  }
  const final = (await api("state")).data;
  assert.equal(new Set(final.campaigns.map(c => c.id)).size, 3);
  assert.equal(final.dmOutput.body, results.find(r => r.data.session.id === final.server.activeChannel).data.dmOutput.body);
});

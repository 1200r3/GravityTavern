import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { createApiEngine } from "../web/api-engine.mjs";
import { createEngine } from "../web/engine.mjs";

const config = { GT_API_MODEL: "test-model", GT_API_KEY: "dummy-local-secret" };

test("API configuration rejects insecure or incomplete destinations", () => {
  for (const GT_API_URL of ["http://example.org", "https://user@example.org", "https://example.org/?key=x", "file:///test"]) {
    assert.throws(() => createApiEngine({ ...config, GT_API_URL }), /GT_API_URL/);
  }
  assert.throws(() => createApiEngine({ ...config, GT_API_KEY: "", GT_API_URL: "https://example.org" }), /GT_API_KEY/);
});

test("API adapter never redirects, retries, exposes errors, or uses agent mode", async t => {
  let count = 0;
  const server = createServer((req, res) => {
    count++;
    if (req.url === "/timeout") return;
    if (req.url === "/redirect") res.writeHead(307, { Location: "/unexpected" });
    if (req.url === "/bad") res.writeHead(401);
    if (req.url === "/partial") return res.end(JSON.stringify({ choices: [{ finish_reason: "length", message: { content: "partial" } }] }));
    res.end(config.GT_API_KEY);
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => { server.close(); server.closeAllConnections(); });
  for (const [path, expected] of [["bad", /HTTP 401/], ["redirect", /connection failed/], ["partial", /incomplete/], ["timeout", /timeout/]]) {
    const engine = createEngine(createApiEngine({ ...config, GT_API_URL: "http://127.0.0.1:" + server.address().port + "/" + path }));
    assert.equal(engine.supportsAgent, false);
    assert.equal((await engine.usage()).usageStatus, "unavailable");
    await assert.rejects(engine.generate({ prompt: "test" }), /Agent/);
    const previous = count;
    await assert.rejects(engine.generate({ prompt: "test", plainText: true, timeoutMs: path === "timeout" ? 300 : 5000 }), expected);
    assert.equal(count, previous + 1);
  }
});

test("first-run API selection validates before changing the process engine", async () => {
  const { applyApiChoice } = await import("./first-run.mjs");
  const env = { GT_ENGINE: "antigravity" };
  const choice = { url: "https://example.org/v1/chat/completions", model: " demo ", key: "" };
  assert.throws(() => applyApiChoice(choice,env));
  assert.deepEqual(env, { GT_ENGINE: "antigravity" });
  applyApiChoice({ ...choice, key: "test-key" },env);
  assert.equal(env.GT_ENGINE,"api");
  assert.equal(env.GT_API_MODEL,"demo");
  assert.equal(env.GT_API_URL,choice.url);
  assert.equal(env.GT_API_KEY,"test-key");
  applyApiChoice({ ...choice, url: "http://127.0.0.1:8080/v1/chat/completions" },env);
  assert.equal(env.GT_API_KEY,"");
});

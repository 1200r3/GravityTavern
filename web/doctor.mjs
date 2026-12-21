/**
 * Environment diagnostic helper (Node, agy CLI, login/models, network URLs, port, save state).
 */

import fs from "node:fs";
import fsp from "node:fs/promises";
import net from "node:net";
import { networkUrls } from "./lan.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveAgyBinary } from "./agy.mjs";
import { probes } from "./probes.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

export function getLanUrls(port = 3210) {
  return networkUrls(port, process.env.HOST || "0.0.0.0");
}

export function checkPortFree(port = 3210) {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once("error", (err) => {
      resolve({ free: false, code: err.code || "BUSY" });
    });
    tester.once("listening", () => {
      tester.close(() => resolve({ free: true, code: "OK" }));
    });
    tester.listen(port, "0.0.0.0");
  });
}

export async function runDoctorChecks({ port = 3210, skipPortCheck = false, api = process.env.GT_ENGINE === "api" } = {}) {
  const nodeOk = Number.parseInt(process.versions.node.split(".")[0], 10) >= 18;
  const agyBin = api ? null : resolveAgyBinary();
  const agyCaps = api ? { available: false } : await probes.capabilities(agyBin);

  const modelList = api ? { value: [process.env.GT_API_MODEL], source: "configured" } : agyCaps.available ? await probes.models(agyBin) : { value: [], source: "fallback" };
  const usage = agyCaps.available ? await probes.usage(agyBin) :
    { rows: [], authStatus: "unknown", usageStatus: "unavailable" };
  const authError = usage.authStatus === "required" ? "请在电脑端登录 agy" :
    usage.usageStatus === "timeout" ? "额度查询超时，稍后重试" :
    usage.usageStatus === "ok" ? null : "额度暂不可用";

  const rollScriptExists = fs.existsSync(path.join(ROOT_DIR, ".agents", "skills", "dice-roller", "scripts", "roll.mjs"));
  const lanUrls = getLanUrls(port);
  const portInfo = skipPortCheck ? { free: null, code: "RUNNING" } : await checkPortFree(port);

  let campaignsCount = 0;
  try {
    const rawCamp = await fsp.readFile(path.join(__dirname, ".web_campaigns.json"), "utf8");
    const parsed = JSON.parse(rawCamp);
    if (Array.isArray(parsed)) campaignsCount = parsed.length;
  } catch {
    campaignsCount = 1;
  }

  return {
    engine: api ? "api" : "antigravity",
    checkedAt: Date.now(),
    node: { ok: nodeOk, version: process.version, platform: process.platform },
    agy: {
      ok: Boolean(agyCaps.available),
      bin: agyBin,
      error: agyCaps.probeError || null,
    },
    authStatus: usage.authStatus,
    usageStatus: usage.usageStatus,
    auth: {
      ok: !api && (usage.authStatus === "verified" || (usage.authStatus === "unknown" && modelList.source !== "fallback")),
      error: authError,
      loginCommand: api ? null : "agy login",
      quotaCount: usage.rows.length,
    },
    models: {
      ok: modelList.source !== "fallback",
      source: modelList.source,
      count: modelList.value.length,
    },
    diceScript: { ok: rollScriptExists },
    network: {
      port,
      portFree: portInfo.free,
      portStatus: portInfo.code,
      lanUrls,
    },
    saves: {
      campaignsCount,
    },
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  if (process.env.GT_ENGINE === "api") {
    const { apiConfig } = await import("./api-engine.mjs");
    apiConfig();
  }
  const port = Number.parseInt(process.env.PORT || "3210", 10);
  const res = await runDoctorChecks({ port });
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify(res, null, 2));
  } else {
    console.log("=== 夜光酒馆 (Local-RP) 环境体检 ===");
    console.log(`Node.js     : ${res.node.ok ? "✔" : "✖"} ${res.node.version} (${res.node.platform})`);
    if (res.engine === "api") console.log("API · configuration only, credentials unverified");
    else {
      console.log(`agy CLI     : ${res.agy.ok ? "✔" : "✖"} ${res.agy.bin || res.agy.error}`);
      console.log(`账号登录状态: ${res.auth.ok ? "✔ 已登录" : `✖ 未就绪 (${res.auth.error || "请先运行 agy login"})`}`);
    }
    console.log(`可用模型列表: ${res.models.ok ? `✔ ${res.models.count} 个` : "✖ 使用兜底列表"}`);
    console.log(`端口 ${port}   : ${res.network.portFree ? "✔ 空闲可用" : `⚠️ 状态 ${res.network.portStatus}`}`);
    console.log(`局域网/热点 : ${res.network.lanUrls.map((u) => u.url + (u.isHotspot ? " [热点]" : "")).join(" | ") || "暂无"}`);
  }
}

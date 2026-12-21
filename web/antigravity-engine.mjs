import {
  FALLBACK_MODELS,
  resolveAgyBinary,
  buildFallbackCapabilities,
  executeAgyWithRetry,
} from "./agy.mjs";
import { probes } from "./probes.mjs";
import { runDoctorChecks } from "./doctor.mjs";

export function createAntigravityEngine() {
  const initialAgyBin = resolveAgyBinary();
  let agyCaps = buildFallbackCapabilities(initialAgyBin);
  let availableModels = [...FALLBACK_MODELS];
  let modelSource = "fallback";
  let lastScan = Date.now();
  let scanId = 0;
  let loginRequired = false;
  let modelIssue = null;

  function cliIssue() {
    if (!agyCaps.bin) return process.env.AGY_BIN ? "AGY_BIN_INVALID" : "CLI_NOT_FOUND";
    if (agyCaps.probeError) {
      const error = agyCaps.probeError;
      if (/超时|ETIMEDOUT/i.test(error)) return "CLI_TIMEOUT";
      return (error.match(/EACCES|EPERM|ENOENT|ENOEXEC|EINVAL|exit -?\d+/i) || ["CLI_PROBE_FAILED"])[0];
    }
    return loginRequired ? "LOGIN_REQUIRED" : modelIssue;
  }

  async function refreshModels(bin, force = false) {
    const id = scanId;
    const result = await probes.models(bin, force);
    if (id !== scanId) return;
    availableModels = result.value;
    modelSource = result.source;
    modelIssue = result.failure ? "MODELS_UNAVAILABLE" : null;
    if (result.required) loginRequired = true;
  }

  async function scanCli(bin, force = false) {
    const id = ++scanId;
    lastScan = Date.now();
    let caps;
    try {
      caps = await probes.capabilities(bin, force);
    } catch (err) {
      caps = { ...buildFallbackCapabilities(null), bin, probeError: err.code || "CLI_PROBE_FAILED" };
    }
    if (id !== scanId) return;
    if (bin !== agyCaps.bin) loginRequired = false;
    agyCaps = caps;
    if (caps.available) await refreshModels(bin, force);
    else {
      availableModels = [...FALLBACK_MODELS];
      modelSource = "fallback";
    }
  }

  function checkNewInstallation() {
    if (agyCaps.bin || Date.now() - lastScan < 5000) return;
    lastScan = Date.now();
    const bin = resolveAgyBinary();
    if (bin) scanCli(bin).catch(() => {});
  }

  if (initialAgyBin) scanCli(initialAgyBin).catch(() => {});

  async function ensureAgyReady() {
    if (!agyCaps.available) {
      const bin = resolveAgyBinary();
      const id = ++scanId;
      const caps = await probes.capabilities(bin);
      if (id === scanId) {
        agyCaps = caps;
        if (agyCaps.available) refreshModels(bin).catch(() => {});
      }
    }
    return agyCaps.available;
  }

  async function usage(force = false) {
    const id = scanId;
    const result = await probes.usage(agyCaps.bin, force);
    if (id === scanId && result.authStatus !== "unknown") loginRequired = result.authStatus === "required";
    return result;
  }

  async function refresh() {
    const bin = resolveAgyBinary();
    await scanCli(bin, true);
    if (loginRequired && agyCaps.available && !agyCaps.probeError) await usage(true);
  }

  async function diagnose(options) {
    const id = scanId;
    const report = await runDoctorChecks(options);
    if (id === scanId && report.authStatus !== "unknown") loginRequired = report.authStatus === "required";
    return report;
  }

  async function quotaHint(model) {
    const result = await probes.usage(agyCaps.bin);
    if (result.usageStatus !== "ok") return null;
    const family = /^(gemini|claude)/i.exec(model || "")?.[1]?.toLowerCase();
    const matches = family ? result.rows.filter(r => r.pool.toLowerCase().includes(family)) : [];
    if (matches.length !== 1 || !matches[0].remaining) return null;
    return matches[0].pool + " 剩余 " + matches[0].remaining;
  }

  function setup() {
    const installed = Boolean(resolveAgyBinary());
    return { installed, message: installed
      ? "已找到 CLI。请重新检测，仅在明确需要登录时在电脑终端运行 agy login。"
      : "未找到 agy。请检查 PATH 或 AGY_BIN，未安装请访问 https://antigravity.google/docs/getting-started/?tab=cli ，然后重新检测。" };
  }

  return {
    id: "antigravity",
    supportsAgent: true,
    label: "agy CLI",
    get available() { return agyCaps.available; },
    get models() { return availableModels; },
    get modelSource() { return modelSource; },
    issue: cliIssue,
    ready: ensureAgyReady,
    checkInstallation: checkNewInstallation,
    refresh, usage, quotaHint, diagnose, setup,
    status(localAdmin = false) {
      return localAdmin
        ? { ...agyCaps, issue: cliIssue(), windows: process.platform === "win32" }
        : { available: agyCaps.available, assumedFallback: agyCaps.assumedFallback };
    },
    generate({ plainText = false, ...request }) {
      return executeAgyWithRetry({ ...request, agyCaps, disableSlashCommands: plainText });
    },
  };
}

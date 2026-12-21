/**
 * Antigravity CLI (agy) discovery, model listing, quota check, and stream-json execution helpers.
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn, spawnSync } from "node:child_process";

export const FALLBACK_MODELS = [
  { id: "gemini-4-carbon-high", label: "Gemini 4 Carbon (High) · 常用推荐", group: "Gemini 4 Carbon" },
  { id: "gemini-4-carbon-medium", label: "Gemini 4 Carbon (Medium)", group: "Gemini 4 Carbon" },
  { id: "gemini-4-carbon-low", label: "Gemini 4 Carbon (Low)", group: "Gemini 4 Carbon" },
  { id: "gemini-4-neon-xhigh", label: "Gemini 4 Neon (XHigh)", group: "Gemini 4 Neon" },
  { id: "gemini-4-neon-high", label: "Gemini 4 Neon (High)", group: "Gemini 4 Neon" },
  { id: "gemini-4-neon-medium", label: "Gemini 4 Neon (Medium)", group: "Gemini 4 Neon" },
  { id: "gemini-4-neon-low", label: "Gemini 4 Neon (Low)", group: "Gemini 4 Neon" },
  { id: "gemini-helium-xhigh", label: "Gemini Helium (XHigh)", group: "Gemini Helium" },
  { id: "gemini-helium-high", label: "Gemini Helium (High)", group: "Gemini Helium" },
  { id: "gemini-helium-medium", label: "Gemini Helium (Medium)", group: "Gemini Helium" },
  { id: "gemini-helium-low", label: "Gemini Helium (Low)", group: "Gemini Helium" },
  { id: "gemini-4-hydrogen-xhigh", label: "Gemini 4 Hydrogen (XHigh)", group: "Gemini 4 Hydrogen" },
  { id: "gemini-4-hydrogen-high", label: "Gemini 4 Hydrogen (High)", group: "Gemini 4 Hydrogen" },
  { id: "gemini-4-hydrogen-medium", label: "Gemini 4 Hydrogen (Medium)", group: "Gemini 4 Hydrogen" },
  { id: "gemini-4-hydrogen-low", label: "Gemini 4 Hydrogen (Low)", group: "Gemini 4 Hydrogen" },
  { id: "claude-opus-5-5-high", label: "Claude Opus 5.5 (High)", group: "Claude" },
  { id: "claude-opus-5-5-medium", label: "Claude Opus 5.5 (Medium)", group: "Claude" },
  { id: "claude-opus-5-5-low", label: "Claude Opus 5.5 (Low)", group: "Claude" },
  { id: "claude-sonnet-5-5-high", label: "Claude Sonnet 5.5 (High)", group: "Claude" },
  { id: "claude-sonnet-5-5-medium", label: "Claude Sonnet 5.5 (Medium)", group: "Claude" },
  { id: "claude-sonnet-5-5-low", label: "Claude Sonnet 5.5 (Low)", group: "Claude" },
  { id: "gemini-pro-orchestrator", label: "Orchestrator (Carbon)", group: "Orchestrator" },
  { id: "gemini-pro-orchestrator-neon", label: "Orchestrator (Neon)", group: "Orchestrator" },
];

export function classifyModelGroup(id, label) {
  const s = `${id} ${label}`.toLowerCase();
  if (s.includes("opus") || s.includes("sonnet") || s.includes("claude")) return "Claude";
  if (s.includes("orchestrator")) return "Orchestrator";
  if (s.includes("helium")) return "Gemini Helium";
  if (s.includes("carbon")) return "Gemini 4 Carbon";
  if (s.includes("neon")) return "Gemini 4 Neon";
  if (s.includes("hydrogen")) return "Gemini 4 Hydrogen";
  if (s.includes("gemini")) return "Gemini 4";
  return "其他模型";
}

export function resolveAgyBinary(env = process.env, home = os.homedir()) {
  const win = process.platform === "win32";
  const dirs = [
    ...(win ? [path.join(env.LOCALAPPDATA || home, "agy", "bin"),
      path.join(home, "AppData", "Local", "agy", "bin")] : []),
    ...String(env.PATH || "").split(path.delimiter).map(dir => dir.replace(/^"|"$/g, "")),
    path.join(home, ".local", "bin"), path.join(home, ".agy", "bin"),
    ...(win ? [] : ["/usr/local/bin", "/opt/homebrew/bin"]),
  ];
  const candidates = dirs.filter(dir => path.isAbsolute(dir)).map(dir => path.join(dir, win ? "agy.exe" : "agy"));
  if (env.AGY_BIN) candidates.unshift(env.AGY_BIN.trim().replace(/^"|"$/g, ""));
  for (const file of new Set(candidates)) {
    try {
      if (file && fs.statSync(file).isFile()) return path.resolve(file);
    } catch (err) {
      if (err.code === "EACCES" || err.code === "EPERM") return path.resolve(file);
    }
  }
  return null;
}

export function buildFallbackCapabilities(agyBin, probeError = null) {
  if (!agyBin) {
    return {
      available: false,
      bin: null,
      supportsSkipPermissions: false,
      supportsInputFormat: false,
      supportsOutputFormat: false,
      supportsConversation: false,
      supportsMode: false,
      supportsModel: false,
      supportsDisableSlash: false,
      supportsEffort: false,
      probeError: probeError || "未找到 agy 可执行文件",
    };
  }
  return {
    available: true,
    bin: agyBin,
    supportsSkipPermissions: true,
    supportsInputFormat: true,
    supportsOutputFormat: true,
    supportsConversation: true,
    supportsMode: true,
    supportsModel: true,
    supportsDisableSlash: true,
    supportsEffort: true,
    probeError: probeError || null,
    assumedFallback: true,
  };
}

function parseCapabilitiesFromHelp(agyBin, helpText, status) {
  return {
    available: status === 0,
    bin: agyBin,
    supportsSandbox: helpText.includes("--sandbox"),
    supportsSkipPermissions: helpText.includes("--dangerously-skip-permissions"),
    supportsInputFormat: helpText.includes("--input-format"),
    supportsOutputFormat: helpText.includes("--output-format"),
    supportsConversation: helpText.includes("--conversation"),
    supportsMode: helpText.includes("--mode"),
    supportsModel: helpText.includes("--model"),
    supportsDisableSlash: helpText.includes("--disable-slash-commands"),
    supportsEffort: helpText.includes("--effort"),
    probeError: status === 0 ? null : `exit ${status}`,
  };
}

export function detectAgyCapabilities(agyBin, timeoutMs = 25000) {
  if (!agyBin) return buildFallbackCapabilities(null);

  const res = spawnSync(agyBin, ["--help"], {
    encoding: "utf8",
    windowsHide: true,
    timeout: timeoutMs,
  });
  if (res.error) {
    const isTimeout = res.error.code === "ETIMEDOUT" || /ETIMEDOUT|timed out/i.test(res.error.message || "");
    if (isTimeout && fs.existsSync(agyBin)) {
      return buildFallbackCapabilities(agyBin, `探测超时（>${Math.round(timeoutMs / 1000)}s），已按默认 CLI 参数直连`);
    }
    return { ...buildFallbackCapabilities(null), bin: agyBin, probeError: res.error.message };
  }

  const helpText = `${res.stdout || ""}\n${res.stderr || ""}`;
  return parseCapabilitiesFromHelp(agyBin, helpText, res.status);
}

export function detectAgyCapabilitiesAsync(agyBin, timeoutMs = 25000) {
  return new Promise((resolve) => {
    if (!agyBin) return resolve(buildFallbackCapabilities(null));
    const child = spawn(agyBin, ["--help"], {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { child.kill("SIGTERM"); } catch {}
      if (fs.existsSync(agyBin)) {
        resolve(buildFallbackCapabilities(agyBin, `探测超时（>${Math.round(timeoutMs / 1000)}s），已按默认 CLI 参数直连`));
      } else {
        resolve({ ...buildFallbackCapabilities(null), bin: agyBin, probeError: "ETIMEDOUT" });
      }
    }, timeoutMs);
    child.stdout.on("data", (c) => (stdout += c.toString("utf8")));
    child.stderr.on("data", (c) => (stderr += c.toString("utf8")));
    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ ...buildFallbackCapabilities(null), bin: agyBin, probeError: err.message });
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(parseCapabilitiesFromHelp(agyBin, `${stdout}\n${stderr}`, code));
    });
  });
}

export function parseModelsText(text) {
  const models = [];
  const seen = new Set();
  for (const line of `${text || ""}`.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(/\t+/);
    const id = parts[0].trim();
    if (!id || seen.has(id)) continue;
    const label = parts.length >= 2 ? parts.slice(1).join(" ").trim() : id;
    seen.add(id);
    models.push({ id, label, group: classifyModelGroup(id, label) });
  }
  return models;
}

export function fetchAvailableModels(agyBin) {
  if (!agyBin) return [...FALLBACK_MODELS];
  const res = spawnSync(agyBin, ["models"], {
    encoding: "utf8",
    windowsHide: true,
    timeout: 45000,
  });
  if (res.error || res.status !== 0) return [...FALLBACK_MODELS];
  const models = parseModelsText(res.stdout);
  return models.length > 0 ? models : [...FALLBACK_MODELS];
}

export function fetchAvailableModelsAsync(agyBin, fallback = FALLBACK_MODELS) {
  return new Promise((resolve, reject) => {
    if (!agyBin) return resolve([...fallback]);
    const child = spawn(agyBin, ["models"], {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { child.kill("SIGTERM"); } catch {}
      resolve([...fallback]);
    }, 45000);
    child.stdout.on("data", (c) => (stdout += c.toString("utf8")));
    child.stderr.on("data", c => { stderr = (stderr + c.toString("utf8")).slice(-4096); });
    child.on("error", () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve([...fallback]);
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0 && !fallback.length && /unauthenticated|not logged in|login required|please (sign|log) in/i.test(stderr + stdout)) {
        return reject(new Error("login required"));
      }
      const models = code === 0 ? parseModelsText(stdout) : [];
      resolve(models.length > 0 ? models : [...fallback]);
    });
  });
}

export function fetchUsageAsync(agyBin) {
  return new Promise((resolve, reject) => {
    if (!agyBin) return reject(new Error("未找到 agy"));
    const child = spawn(agyBin, ["usage"], {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { child.kill("SIGTERM"); } catch {}
      reject(new Error("查询额度超时（超过 60 秒，agy 正在繁忙或冷启动）"));
    }, 60000);
    child.stdout.on("data", (c) => (stdout += c.toString("utf8")));
    child.stderr.on("data", (c) => (stderr += c.toString("utf8")));
    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0) {
        return reject(new Error(stderr.trim() || stdout.trim() || `usage exited with ${code}`));
      }
      const rows = stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          const parts = line.split(/\t+/);
          return {
            pool: parts[0] || "",
            metric: parts[1] || "",
            remaining: parts[2] || "",
            resetAt: parts[3] || "",
          };
        });
      resolve(rows);
    });
  });
}

export function runAgyOnce({
  agyCaps,
  cwd,
  prompt,
  conversationId,
  modelId,
  effort,
  disableSlashCommands,
  mode = "auto",
  timeoutMs,
  onDelta,
}) {
  return new Promise((resolve, reject) => {
    const useStreamStdin = agyCaps.supportsInputFormat && agyCaps.supportsOutputFormat;
    const args = [];
    if (disableSlashCommands && agyCaps.supportsSandbox) args.push("--sandbox");
    if (!disableSlashCommands && agyCaps.supportsSkipPermissions) args.push("--dangerously-skip-permissions");
    if (mode && agyCaps.supportsMode) args.push("--mode", mode);
    if (disableSlashCommands && agyCaps.supportsDisableSlash) args.push("--disable-slash-commands");
    // Only pass --effort when modelId does not already encode a tier suffix (-low|-medium|-high|-xhigh)
    const modelEncodesTier = Boolean(modelId && /-(none|low|medium|high|xhigh|max)$/i.test(modelId.trim()));
    if (effort && agyCaps.supportsEffort && !modelEncodesTier) args.push("--effort", effort);
    if (modelId && agyCaps.supportsModel) args.push("--model", modelId);
    if (conversationId && agyCaps.supportsConversation) args.push("--conversation", conversationId);

    if (useStreamStdin) {
      args.push("--input-format", "stream-json", "--output-format", "stream-json", "-p", "");
    } else {
      if (agyCaps.supportsOutputFormat) args.push("--output-format", "json");
      args.push("-p", prompt);
    }

    const child = spawn(agyCaps.bin, args, {
      cwd,
      windowsHide: true,
      stdio: [useStreamStdin ? "pipe" : "ignore", "pipe", "pipe"],
    });

    let lineBuffer = "";
    let rawStdout = "";
    let stderr = "";
    let settled = false;
    let deltaText = "";
    let finalResult = null;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill("SIGTERM");
      reject(new Error(`agy 执行超时（超过 ${Math.round(timeoutMs / 1000)} 秒）`));
    }, timeoutMs);

    const handleLine = (line) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith("{")) return;
      try {
        const evt = JSON.parse(trimmed);
        if (evt.event === "step_update" && evt.step_update?.step_type === "agent_response") {
          const piece = evt.step_update.text_delta || "";
          if (piece) {
            deltaText += piece;
            if (typeof onDelta === "function") onDelta(deltaText);
          }
        } else if (evt.event === "result" && evt.result) {
          finalResult = evt.result;
        } else if (!evt.event && (evt.response !== undefined || evt.status)) {
          finalResult = evt;
        }
      } catch {
        // ignore partial/non-JSON line
      }
    };

    child.stdout.on("data", (chunk) => {
      const s = chunk.toString("utf8");
      rawStdout += s;
      lineBuffer += s;
      let idx;
      while ((idx = lineBuffer.indexOf("\n")) >= 0) {
        const line = lineBuffer.slice(0, idx);
        lineBuffer = lineBuffer.slice(idx + 1);
        handleLine(line);
      }
    });

    child.stderr.on("data", (c) => (stderr += c.toString("utf8")));

    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });

    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (lineBuffer.trim()) handleLine(lineBuffer);
      resolve({
        code,
        stdout: rawStdout.trim(),
        stderr: stderr.trim(),
        finalResult,
        deltaText,
      });
    });

    if (useStreamStdin) {
      const payload = JSON.stringify({ event: "user", message: { content: prompt } });
      child.stdin.write(payload + "\n");
      child.stdin.end();
    }
  });
}

export async function executeAgyWithRetry({
  agyCaps,
  cwd,
  prompt,
  conversationId,
  modelId,
  effort,
  disableSlashCommands,
  mode = "auto",
  timeoutMs,
  onClearConv,
  onDelta,
}) {
  const started = Date.now();
  let run = await runAgyOnce({
    agyCaps,
    cwd,
    prompt,
    conversationId,
    modelId,
    effort,
    disableSlashCommands,
    mode,
    timeoutMs,
    onDelta,
  });

  const reason = String(run.finalResult?.error || run.stderr || run.stdout || "");
  const expired = /(?:conversation|session).{0,70}(?:not found|expired|does not exist)|(?:invalid|unknown|expired) (?:conversation|session) id/i.test(reason);
  if ((run.code !== 0 || run.finalResult?.status === "ERROR") && conversationId &&
      expired && !/429|quota|rate.limit|login|auth|credential/i.test(reason)) {
    await onClearConv();
    run = await runAgyOnce({
      agyCaps,
      cwd,
      prompt,
      conversationId: null,
      modelId,
      effort,
      disableSlashCommands,
      mode,
      timeoutMs,
      onDelta,
    });
  }

  if (run.code !== 0 || run.finalResult?.status === "ERROR") {
    const detail = run.finalResult?.error || run.stderr || run.stdout || `退出码 ${run.code}`;
    const authHint = /login|auth|unauthorized|credential|sign in/i.test(detail)
      ? "\n提示：请先在电脑终端运行一次 agy 完成 Google 账号登录。"
      : "";
    throw new Error(`agy 调用失败：${detail}${authHint}`);
  }

  const parsed = run.finalResult;
  return {
    newConversationId: parsed?.conversation_id || parsed?.conversationId || parsed?.session_id || null,
    responseText: (parsed?.response || run.deltaText || run.stdout || "").trim(),
    usage: parsed?.usage || null,
    elapsedMs: Date.now() - started,
  };
}

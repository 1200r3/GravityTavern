import { createAntigravityEngine } from "./antigravity-engine.mjs";
import { createApiEngine } from "./api-engine.mjs";

function configuredEngine() {
  switch (process.env.GT_ENGINE || "antigravity") {
    case "antigravity": return createAntigravityEngine();
    case "api": return createApiEngine();
    default: throw Error("Unknown GT_ENGINE");
  }
}

/**
 * One engine per server. Never switch accounts or send a failed turn to
 * another provider. Conversation IDs belong to the selected engine.
 *
 * generate receives { cwd, prompt, modelId, conversationId, plainText,
 * timeoutMs, onClearConv, onDelta }. onDelta receives cumulative text.
 * Resolve with { responseText, newConversationId, usage, elapsedMs }.
 * Providers without quota telemetry can omit usage and quotaHint.
 */
export function createEngine(adapter = configuredEngine()) {
  for (const name of ["ready", "generate", "refresh", "status", "issue"]) {
    if (typeof adapter[name] !== "function") throw new TypeError("Missing engine method " + name);
  }
  if (!adapter.id || !adapter.label || !Array.isArray(adapter.models)) {
    throw new TypeError("Expected engine id, label and models");
  }
  return {
    id: adapter.id,
    label: adapter.label,
    supportsAgent: adapter.supportsAgent === true,
    fixedModel: adapter.fixedModel || null,
    get available() { return adapter.available; },
    get models() { return adapter.models; },
    get modelSource() { return adapter.modelSource || "fallback"; },
    ready: () => adapter.ready(),
    refresh: () => adapter.refresh(),
    issue: () => adapter.issue(),
    status(localAdmin = false) {
      const info = adapter.status(localAdmin);
      if (localAdmin) return info;
      return { available: info.available, assumedFallback: info.assumedFallback };
    },
    checkInstallation: () => adapter.checkInstallation?.(),
    setup: () => adapter.setup?.() ?? { installed: false, message: "请在电脑端配置引擎" },
    diagnose: options => adapter.diagnose?.(options) ?? { authStatus: "unknown" },
    usage: () => adapter.usage?.() ?? {
      rows: [], source: "fallback", checkedAt: null, usageStatus: "unavailable", authStatus: "unknown",
    },
    quotaHint: model => adapter.quotaHint?.(model) ?? null,
    async generate(request) {
      if (!adapter.supportsAgent && !request.plainText) throw Error("Agent mode unavailable");
      const result = await adapter.generate(request);
      if (typeof result?.responseText !== "string") throw new Error("Invalid engine response");
      return result;
    },
  };
}

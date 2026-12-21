// Only the host chooses the destination and credentials. Never follow redirects,
// include provider error bodies in state, or retry a potentially billed request.
export function apiConfig(env = process.env) {
  const model = env.GT_API_MODEL?.trim();
  const key = env.GT_API_KEY?.trim();
  let url;
  try { url = new URL(env.GT_API_URL); } catch { throw Error("Invalid GT_API_URL"); }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.username || url.password || url.search || url.hash ||
      !(url.protocol === "https:" || (local && url.protocol === "http:"))) {
    throw Error("GT_API_URL requires HTTPS or local HTTP, without credentials, query or fragment");
  }
  if (!model || model.length > 200 || /[\r\n]/.test(model)) throw Error("Invalid GT_API_MODEL");
  if ((!local && !key) || (key && /[^!-~]/.test(key))) throw Error("Invalid GT_API_KEY");
  return { model, key, url };
}

export function createApiEngine(env = process.env) {
  const { model, key, url } = apiConfig(env);
  return {
    id: "api", label: "Chat Completions API", available: true,
    supportsAgent: false, fixedModel: model,
    models: [{ id: model, group: "API", label: "API · " + model }],
    modelSource: "configured",
    status: () => ({ available: true, assumedFallback: false, issue: null }),
    ready: () => true,
    issue: () => null,
    refresh() {},
    setup: () => ({ installed: false, message: "API" }),
    async diagnose(options) {
      const { runDoctorChecks } = await import("./doctor.mjs");
      return runDoctorChecks({ ...options, api: true });
    },
    async generate({ prompt, plainText, timeoutMs = 480000 }) {
      if (!plainText) throw Error("API mode requires a text prompt");
      const start = Date.now();
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const res = await fetch(url, {
          method: "POST", redirect: "error", signal: ctrl.signal,
          headers: { "Content-Type": "application/json", ...(key ? { Authorization: "Bearer " + key } : {}) },
          body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }], stream: false }),
        }).catch(() => null);
        if (!res) throw Error("API connection failed");
        if (!res.ok) {
          await res.body?.cancel().catch(() => {});
          throw Error("API HTTP " + res.status);
        }
        const data = await res.json().catch(() => null);
        const choice = data?.choices?.[0];
        const content = choice?.message?.content;
        if (typeof content !== "string" || !content.trim() || (choice.finish_reason && choice.finish_reason !== "stop")) {
          throw Error("API returned an invalid or incomplete reply");
        }
        const total = data.usage?.total_tokens;
        return {
          responseText: content.trim(), newConversationId: null,
          elapsedMs: Date.now() - start,
          usage: Number.isSafeInteger(total) ? { total_tokens: total } : null,
        };
      } catch (err) {
        if (ctrl.signal.aborted) throw Error("API timeout");
        throw err;
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

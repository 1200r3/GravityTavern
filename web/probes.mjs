import { detectAgyCapabilitiesAsync, fetchAvailableModelsAsync, fetchUsageAsync, FALLBACK_MODELS } from "./agy.mjs";

export function createProbes({ detect = detectAgyCapabilitiesAsync, models = fetchAvailableModelsAsync,
  usage = fetchUsageAsync, now = Date.now } = {}) {
  const cache = new Map();
  const flights = new Map();

  function probe(key, ttl, read, force, fallback) {
    const previous = cache.get(key);
    if (flights.has(key)) return flights.get(key);
    if (!force && previous && now() - previous.checkedAt < ttl) {
      return Promise.resolve({ ...previous, source: "cache" });
    }
    const result = Promise.resolve().then(read).then(value => {
      const item = { value, checkedAt: now(), source: "live" };
      cache.set(key, item);
      return item;
    }).catch(error => {
      const timeout = /超时|ETIMEDOUT|timed out/i.test(error.message);
      const required = /unauthenticated|not logged in|login required|please (sign|log) in/i.test(error.message);
      const cached = !required && previous;
      return { value: cached ? cached.value : fallback, checkedAt: cached ? cached.checkedAt : null,
        source: cached ? "cache" : "fallback", failure: timeout ? "timeout" : "unavailable", required };
    }).finally(() => flights.delete(key));
    flights.set(key, result);
    return result;
  }

  return {
    async capabilities(bin, force = false) {
      const result = await probe("cli:" + bin, 30000, () => detect(bin), force);
      if (!result.value) throw new Error("无法检测 agy");
      return result.value;
    },
    models(bin, force = false) {
      return probe("models:" + bin, 300000, async () => {
        const list = await models(bin, []);
        if (!list.length) throw new Error("模型列表不可用");
        return list;
      }, force, [...FALLBACK_MODELS]);
    },
    async usage(bin, force = false) {
      const item = await probe("usage:" + bin, 60000, () => usage(bin), force, []);
      return { rows: item.value, source: item.source, checkedAt: item.checkedAt,
        usageStatus: item.failure || "ok", authStatus: item.required ? "required" : item.failure ? "unknown" : "verified" };
    },
  };
}

export const probes = createProbes();

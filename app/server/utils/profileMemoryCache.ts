/**
 * Fork (FORK.md 3.20): on the Node server there is no `caches.default`, so the Tarkov.dev import
 * would hit players.tarkov.dev on every request. This is a small in-process stand-in: bounded
 * (least recently used entries leave first), per-entry TTL, nothing persisted. Entries are the
 * public upstream profile of one account and mode, keyed by the upstream URL, so they are the
 * same for every viewer; the viewer-dependent parts (freshness limit, `allowStale`) are applied
 * per request by the caller, never stored here.
 */
export interface ProfileMemoryCache<T> {
  get: (key: string) => T | undefined;
  set: (key: string, value: T, ttlMs: number) => void;
  size: () => number;
}
export function createProfileMemoryCache<T>(
  maxEntries: number,
  now: () => number = Date.now
): ProfileMemoryCache<T> {
  const entries = new Map<string, { value: T; expiresAt: number }>();
  return {
    get(key) {
      const entry = entries.get(key);
      if (!entry) return undefined;
      if (entry.expiresAt <= now()) {
        entries.delete(key);
        return undefined;
      }
      entries.delete(key);
      entries.set(key, entry);
      return entry.value;
    },
    set(key, value, ttlMs) {
      if (!Number.isFinite(ttlMs) || ttlMs <= 0) return;
      entries.delete(key);
      entries.set(key, { value, expiresAt: now() + ttlMs });
      while (entries.size > maxEntries) {
        const oldest = entries.keys().next().value;
        if (oldest === undefined) break;
        entries.delete(oldest);
      }
    },
    size: () => entries.size,
  };
}

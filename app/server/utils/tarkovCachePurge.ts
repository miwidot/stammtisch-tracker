import { readErrorBodySnippet } from '@/server/utils/fetchWithTimeout';
import type { H3Event } from 'h3';
import { normalizeSupabaseUrl } from '~/server/utils/adminSupabase';
import { createLogger } from '~/server/utils/logger';
const logger = createLogger('TarkovCacheMeta');
async function readRows<T>(url: URL, serviceKey: string, signal: AbortSignal): Promise<T[]> {
  const response = await fetch(url, {
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      Accept: 'application/json',
    },
    signal,
  });
  if (!response.ok) {
    logger.error('Non-OK response from Supabase.', {
      url: url.toString(),
      status: response.status,
      body: await readErrorBodySnippet(response),
    });
    throw new Error(`Supabase answered ${response.status}`);
  }
  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) {
    logger.error('Expected array response from Supabase.', { url: url.toString() });
    throw new TypeError('Unexpected Supabase response shape');
  }
  return rows as T[];
}
async function readLegacyPurge(supabaseUrl: string, serviceKey: string, signal: AbortSignal) {
  const url = new URL(`${supabaseUrl}/rest/v1/admin_audit_log`);
  url.searchParams.set('select', 'created_at,details');
  url.searchParams.set('action', 'eq.cache_purge');
  url.searchParams.set('order', 'created_at.desc.nullslast');
  url.searchParams.set('details', 'cs.{"success":true}');
  url.searchParams.set('limit', '1');
  const rows = await readRows<{
    created_at?: string | null;
    details?: { success?: boolean } | null;
  }>(url, serviceKey, signal);
  return rows.find((row) => row?.details?.success === true)?.created_at ?? null;
}
async function readLastPurge(supabaseUrl: string, serviceKey: string, signal: AbortSignal) {
  const url = new URL(`${supabaseUrl}/rest/v1/app_settings`);
  url.searchParams.set('select', 'value');
  url.searchParams.set('key', 'eq.tarkov_cache_purge');
  const rows = await readRows<{ value?: { lastPurgeAt?: unknown } }>(url, serviceKey, signal);
  // Older databases have the settings table but lack the backfilled row.
  if (rows.length === 0) return readLegacyPurge(supabaseUrl, serviceKey, signal);
  const timestamp = rows[0]?.value?.lastPurgeAt;
  return typeof timestamp === 'string' ? timestamp : null;
}
type CacheMeta = { data: { lastPurgeAt: string | null }; error?: string };
type Lookup = { value: CacheMeta; memoizable: boolean };
// Fork (FORK.md 3.21): the client polls this on every tab focus. Successful answers, including
// "no purge marker yet" (which costs a second query against the audit table), are kept for a
// minute, and concurrent callers share one lookup. Errors, timeouts and a missing Supabase
// configuration are never memoized.
const META_TTL_MS = 60_000;
let memo: { at: number; value: CacheMeta } | undefined;
let inflight: Promise<CacheMeta> | undefined;
/** Test hook: forget the memo and any lookup in flight. */
export function resetTarkovCacheMetaMemo(): void {
  memo = undefined;
  inflight = undefined;
}
export function readTarkovCacheMeta(event: H3Event): Promise<CacheMeta> {
  if (memo && Date.now() - memo.at < META_TTL_MS) return Promise.resolve(memo.value);
  inflight ??= lookupTarkovCacheMeta(event)
    .then(({ value, memoizable }) => {
      if (memoizable) memo = { at: Date.now(), value };
      return value;
    })
    .finally(() => {
      inflight = undefined;
    });
  return inflight;
}
const fail = (error?: string): Lookup => ({
  value: { data: { lastPurgeAt: null }, ...(error ? { error } : {}) },
  memoizable: false,
});
async function lookupTarkovCacheMeta(event: H3Event): Promise<Lookup> {
  const config = useRuntimeConfig(event);
  const supabaseUrl = normalizeSupabaseUrl(config.supabaseUrl);
  const serviceKey =
    typeof config.supabaseServiceKey === 'string' ? config.supabaseServiceKey.trim() : '';
  if (!supabaseUrl || !serviceKey) {
    logger.warn('Supabase not configured - skipping cache meta lookup');
    return fail();
  }
  const timeoutMs = 2500;
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    const lastPurgeAt = await readLastPurge(supabaseUrl, serviceKey, signal);
    return { value: { data: { lastPurgeAt } }, memoizable: true };
  } catch (error) {
    if (signal.aborted) {
      logger.warn(`Cache meta request timed out after ${timeoutMs}ms.`);
      return fail(`Cache meta request timed out after ${timeoutMs}ms.`);
    }
    logger.error('Error reading cache metadata from Supabase.', { error });
    return fail();
  }
}

// @vitest-environment happy-dom
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const config = vi.hoisted(() => ({
  supabaseUrl: 'http://127.0.0.1:8200',
  supabaseServiceKey: 'service-key',
}));
mockNuxtImport('useRuntimeConfig', () => () => config);
vi.mock('~/server/utils/logger', () => ({
  createLogger: () => ({ warn: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));
vi.mock('@/server/utils/fetchWithTimeout', () => ({ readErrorBodySnippet: async () => '' }));
const fetchMock = vi.fn();
const rows = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const load = async () => {
  vi.resetModules();
  const mod = await import('@/server/utils/tarkovCachePurge');
  mod.resetTarkovCacheMetaMemo();
  return mod;
};
const event = {} as never;
describe('readTarkovCacheMeta (fork: memoized for a minute)', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  it('answers repeated calls within a minute from memory and refreshes after it', async () => {
    fetchMock.mockImplementation(async () =>
      rows([{ value: { lastPurgeAt: '2026-11-30T00:00:00.000Z' } }])
    );
    const { readTarkovCacheMeta } = await load();
    expect(await readTarkovCacheMeta(event)).toEqual({
      data: { lastPurgeAt: '2026-11-30T00:00:00.000Z' },
    });
    await readTarkovCacheMeta(event);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 61_000);
    await readTarkovCacheMeta(event);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it('also memoizes the missing-marker case, including its audit-table fallback', async () => {
    fetchMock.mockImplementation(async (url: URL) =>
      String(url).includes('app_settings')
        ? rows([])
        : rows([{ created_at: '2026-11-01T00:00:00Z', details: { success: true } }])
    );
    const { readTarkovCacheMeta } = await load();
    const first = await readTarkovCacheMeta(event);
    expect(first.data.lastPurgeAt).toBe('2026-11-01T00:00:00Z');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await readTarkovCacheMeta(event);
    await readTarkovCacheMeta(event);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it('shares one lookup between concurrent callers', async () => {
    let release!: () => void;
    fetchMock.mockImplementation(
      () =>
        new Promise((resolve) => (release = () => resolve(rows([{ value: { lastPurgeAt: 'x' } }]))))
    );
    const { readTarkovCacheMeta } = await load();
    const calls = [
      readTarkovCacheMeta(event),
      readTarkovCacheMeta(event),
      readTarkovCacheMeta(event),
    ];
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    release();
    await Promise.all(calls);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it.each([
    ['an upstream 500', () => rows({}, 500)],
    ['a non-array body', () => rows({ not: 'rows' })],
  ])('never memoizes %s, so the next call tries again', async (_name, failure) => {
    fetchMock.mockImplementationOnce(async () => failure());
    const { readTarkovCacheMeta } = await load();
    expect(await readTarkovCacheMeta(event)).toEqual({ data: { lastPurgeAt: null } });
    fetchMock.mockImplementationOnce(async () => rows([{ value: { lastPurgeAt: 'later' } }]));
    expect((await readTarkovCacheMeta(event)).data.lastPurgeAt).toBe('later');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it('never memoizes a network failure or a missing configuration', async () => {
    fetchMock.mockRejectedValueOnce(new Error('network down'));
    const { readTarkovCacheMeta } = await load();
    expect(await readTarkovCacheMeta(event)).toEqual({ data: { lastPurgeAt: null } });
    fetchMock.mockImplementationOnce(async () => rows([{ value: { lastPurgeAt: 'ok' } }]));
    expect((await readTarkovCacheMeta(event)).data.lastPurgeAt).toBe('ok');
    config.supabaseServiceKey = '';
    const again = await load();
    expect(await again.readTarkovCacheMeta(event)).toEqual({ data: { lastPurgeAt: null } });
    expect(await again.readTarkovCacheMeta(event)).toEqual({ data: { lastPurgeAt: null } });
    config.supabaseServiceKey = 'service-key';
  });
});

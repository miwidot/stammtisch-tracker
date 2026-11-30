// @vitest-environment happy-dom
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const logSink = vi.hoisted(() => [] as unknown[][]);
const {
  consumeSharedRateLimitWithResetMock,
  createSharedCacheHandleMock,
  fetchMock,
  getProxyAwareClientIdentifierMock,
  getQueryMock,
  getRateLimiterBindingMock,
  getRequestHeaderMock,
  readSharedCacheMock,
  setResponseHeaderMock,
  setResponseHeadersMock,
  useRuntimeConfigMock,
  verifyTurnstileTokenMock,
  writeSharedCacheMock,
} = vi.hoisted(() => ({
  consumeSharedRateLimitWithResetMock: vi.fn(),
  createSharedCacheHandleMock: vi.fn(),
  fetchMock: vi.fn(),
  getProxyAwareClientIdentifierMock: vi.fn(),
  getQueryMock: vi.fn(),
  getRateLimiterBindingMock: vi.fn(),
  getRequestHeaderMock: vi.fn(),
  readSharedCacheMock: vi.fn(),
  setResponseHeaderMock: vi.fn(),
  setResponseHeadersMock: vi.fn(),
  useRuntimeConfigMock: vi.fn(),
  verifyTurnstileTokenMock: vi.fn(),
  writeSharedCacheMock: vi.fn(),
}));
mockNuxtImport('useRuntimeConfig', () => useRuntimeConfigMock);
vi.mock('h3', () => ({
  createError: (options: { statusCode: number; statusMessage: string; data?: unknown }) =>
    Object.assign(new Error(options.statusMessage), options),
  defineEventHandler: (handler: unknown) => handler,
  getQuery: getQueryMock,
  getRequestHeader: getRequestHeaderMock,
  setResponseHeader: setResponseHeaderMock,
  setResponseHeaders: setResponseHeadersMock,
}));
vi.mock('@/server/utils/logger', () => ({
  createLogger: () => ({
    error: (...args: unknown[]) => logSink.push(args),
    warn: (...args: unknown[]) => logSink.push(args),
  }),
}));
vi.mock('@/server/utils/requestIdentity', () => ({
  getProxyAwareClientIdentifier: getProxyAwareClientIdentifierMock,
}));
vi.mock('@/server/utils/sharedEdgeStore', () => ({
  consumeSharedRateLimitWithReset: consumeSharedRateLimitWithResetMock,
  createSharedCacheHandle: createSharedCacheHandleMock,
  getRateLimiterBinding: getRateLimiterBindingMock,
  readSharedCache: readSharedCacheMock,
  writeSharedCache: writeSharedCacheMock,
}));
vi.mock('@/server/utils/turnstile', () => ({
  verifyTurnstileToken: verifyTurnstileTokenMock,
}));
const HANDLE = { cache: null, origin: { host: 'test.local', protocol: 'https:' } };
const ID = '8560316';
const body = (updated = Date.now() - 60_000) => ({
  aid: Number(ID),
  info: { experience: 1000, nickname: 'TestPlayer', side: 'Usec' },
  skills: { Common: [] },
  updated,
});
const ok = (payload: unknown, extra: { contentLength?: string } = {}) => ({
  headers: {
    get: (name: string) =>
      name.toLowerCase() === 'content-length' ? (extra.contentLength ?? null) : null,
  },
  json: async () => payload,
  ok: true,
  status: 200,
});
const loadHandler = async () => {
  vi.resetModules();
  return (await import('@/server/api/tarkov-dev/profile.get')).default as (
    event: unknown
  ) => Promise<Record<string, unknown>>;
};
describe('Tarkov.dev profile route hardening (fork)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    consumeSharedRateLimitWithResetMock.mockResolvedValue({
      allowed: true,
      resetAt: Date.now() + 1,
    });
    createSharedCacheHandleMock.mockReturnValue(HANDLE);
    getProxyAwareClientIdentifierMock.mockReturnValue('203.0.113.10');
    getRateLimiterBindingMock.mockReturnValue(null);
    getRequestHeaderMock.mockReturnValue(undefined);
    readSharedCacheMock.mockResolvedValue(null);
    writeSharedCacheMock.mockResolvedValue(undefined);
    getQueryMock.mockReturnValue({ url: `https://tarkov.dev/players/regular/${ID}` });
    useRuntimeConfigMock.mockReturnValue({
      apiProtection: { trustProxy: true },
      public: { appUrl: 'https://tarkov-stammtisch.de' },
      tarkovDevProfileCacheTtlMs: 900000,
      turnstileSecretKey: '',
    });
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  it.each([
    ['pvp', 1],
    ['pvp,pve', 2],
    ['pvp,pve,seasonal', 3],
    ['pvp,pvp,pve,pve', 2],
  ])('charges the rate limit once per distinct requested mode (%s)', async (modes, charges) => {
    getQueryMock.mockReturnValue({ url: `https://tarkov.dev/players/regular/${ID}`, modes });
    fetchMock.mockResolvedValue(ok(body()));
    await (
      await loadHandler()
    )({});
    expect(consumeSharedRateLimitWithResetMock).toHaveBeenCalledTimes(charges * 2);
  });
  it('refuses a multi-mode request when the budget does not cover every mode, before any upstream request', async () => {
    getQueryMock.mockReturnValue({
      url: `https://tarkov.dev/players/regular/${ID}`,
      modes: 'pvp,pve,seasonal',
    });
    consumeSharedRateLimitWithResetMock
      .mockResolvedValueOnce({ allowed: true, resetAt: null })
      .mockResolvedValueOnce({ allowed: true, resetAt: null })
      .mockResolvedValueOnce({ allowed: false, resetAt: Date.now() + 30_000 });
    await expect((await loadHandler())({})).rejects.toMatchObject({ statusCode: 429 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('serves a repeat request from the in-process cache when the server has no edge cache', async () => {
    fetchMock.mockResolvedValue(ok(body()));
    const handler = await loadHandler();
    await handler({});
    await handler({});
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('lets the in-process entry expire with the configured TTL', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    fetchMock.mockImplementation(async () => ok(body(Date.now())));
    const handler = await loadHandler();
    await handler({});
    vi.setSystemTime(Date.now() + 899_000);
    await handler({});
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 2_000);
    await handler({});
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it('applies the freshness limit per request even to a cached profile', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // 6.9 days old when fetched; a cache TTL of 15 minutes keeps it while it ages past 7 days.
    const updated = Date.now() - 6.9 * 86_400_000;
    fetchMock.mockImplementation(async () => ok(body(updated)));
    const handler = await loadHandler();
    await expect(handler({})).resolves.toMatchObject({ aid: Number(ID) });
    vi.setSystemTime(Date.now() + 10 * 60_000);
    await expect(handler({})).resolves.toMatchObject({ aid: Number(ID) });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 4 * 3_600_000);
    // The entry expired (TTL), so this is a fresh fetch of a now stale profile: refused.
    await expect(handler({})).rejects.toMatchObject({ statusCode: 422 });
    getQueryMock.mockReturnValue({
      url: `https://tarkov.dev/players/regular/${ID}`,
      allowStale: '1',
    });
    await expect(handler({})).resolves.toMatchObject({ aid: Number(ID) });
  });
  it('keeps separate modes and accounts apart in the cache', async () => {
    fetchMock.mockImplementation(async (url: string) => ok({ ...body(), marker: url }));
    const handler = await loadHandler();
    const pvp = await handler({});
    getQueryMock.mockReturnValue({ url: `https://tarkov.dev/players/pve/${ID}` });
    const pve = await handler({});
    getQueryMock.mockReturnValue({ url: 'https://tarkov.dev/players/regular/1234567' });
    const other = await handler({});
    expect([pvp.marker, pve.marker, other.marker]).toEqual([
      `https://players.tarkov.dev/profile/${ID}.json`,
      `https://players.tarkov.dev/pve/${ID}.json`,
      'https://players.tarkov.dev/profile/1234567.json',
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
  it('sends one upstream request for identical concurrent requests', async () => {
    let release!: () => void;
    fetchMock.mockImplementation(
      () => new Promise((resolve) => (release = () => resolve(ok(body()))))
    );
    const handler = await loadHandler();
    const calls = [handler({}), handler({}), handler({})];
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    release();
    const results = await Promise.all(calls);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(results.every((entry) => entry.aid === Number(ID))).toBe(true);
  });
  it('does not coalesce requests that differ in freshness handling', async () => {
    const releases: Array<() => void> = [];
    fetchMock.mockImplementation(
      () => new Promise((resolve) => releases.push(() => resolve(ok(body()))))
    );
    const handler = await loadHandler();
    const url = `https://tarkov.dev/players/regular/${ID}`;
    getQueryMock.mockReturnValueOnce({ url }).mockReturnValueOnce({ url, fresh: '1' });
    const both = [handler({}), handler({})];
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    releases.forEach((release) => release());
    await Promise.all(both);
  });
  it('refuses redirects and bounds the wait', async () => {
    fetchMock.mockResolvedValue(ok(body()));
    await (
      await loadHandler()
    )({});
    expect(fetchMock).toHaveBeenCalledWith(
      `https://players.tarkov.dev/profile/${ID}.json`,
      expect.objectContaining({ redirect: 'error', signal: expect.any(AbortSignal) })
    );
  });
  it('rejects an oversized upstream body by declared length and by streamed size, without caching it', async () => {
    fetchMock.mockResolvedValueOnce(ok(body(), { contentLength: String(3 * 1024 * 1024) }));
    const handler = await loadHandler();
    await expect(handler({})).rejects.toMatchObject({ statusCode: 502 });
    const big = new Uint8Array(3 * 1024 * 1024).fill(0x20);
    fetchMock.mockResolvedValueOnce({
      headers: { get: () => null },
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(big);
          controller.close();
        },
      }),
      json: async () => body(),
      ok: true,
      status: 200,
    });
    await expect(handler({})).rejects.toMatchObject({ statusCode: 502 });
    expect(writeSharedCacheMock).not.toHaveBeenCalled();
    fetchMock.mockResolvedValueOnce(ok(body()));
    await expect(handler({})).resolves.toMatchObject({ aid: Number(ID) });
  });
});

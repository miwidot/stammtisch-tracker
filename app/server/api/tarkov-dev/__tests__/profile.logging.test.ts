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
const ACCOUNT_ID = '8560316';
const HANDLE = { cache: null, origin: { host: 'test.local', protocol: 'https:' } };
const response = (status: number, json: () => Promise<unknown>) => ({
  headers: { get: () => null },
  json,
  ok: status >= 200 && status < 300,
  status,
});
const loadHandler = async () => {
  vi.resetModules();
  return (await import('@/server/api/tarkov-dev/profile.get')).default as (
    event: unknown
  ) => Promise<unknown>;
};
const logged = () => JSON.stringify(logSink);
/** Every log argument, so nothing hides in a key, a message, a cause or a nested object. */
const expectNoAccountId = () => {
  expect(logSink.length).toBeGreaterThan(0);
  expect(logged()).not.toContain(ACCOUNT_ID);
};
describe('Tarkov.dev profile route logging (fork: no account id in logs)', () => {
  beforeEach(() => {
    logSink.length = 0;
    vi.clearAllMocks();
    getQueryMock.mockReturnValue({ url: `https://tarkov.dev/players/regular/${ACCOUNT_ID}` });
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
    useRuntimeConfigMock.mockReturnValue({
      apiProtection: { trustProxy: true },
      public: { appUrl: 'https://tarkov-stammtisch.de' },
      turnstileSecretKey: '',
    });
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it('redacts the id when the upstream request fails with an error that names the URL', async () => {
    const failure = new TypeError('fetch failed', {
      cause: new Error(`getaddrinfo ENOTFOUND players.tarkov.dev/profile/${ACCOUNT_ID}.json`),
    });
    failure.message = `request to https://players.tarkov.dev/profile/${ACCOUNT_ID}.json failed`;
    fetchMock.mockRejectedValue(failure);
    await expect((await loadHandler())({})).rejects.toMatchObject({ statusCode: 502 });
    expectNoAccountId();
    expect(logged()).toContain('<id>');
  });
  it('redacts the id on a timeout', async () => {
    fetchMock.mockRejectedValue(
      Object.assign(new Error(`aborted ${ACCOUNT_ID}`), { name: 'TimeoutError' })
    );
    await expect((await loadHandler())({})).rejects.toMatchObject({ statusCode: 504 });
    expectNoAccountId();
  });
  it('redacts the id on a 404', async () => {
    fetchMock.mockResolvedValue(response(404, async () => ({})));
    await expect((await loadHandler())({})).rejects.toMatchObject({ statusCode: 404 });
    expectNoAccountId();
  });
  it('redacts the id on an upstream 5xx', async () => {
    fetchMock.mockResolvedValue(response(503, async () => ({})));
    await expect((await loadHandler())({})).rejects.toMatchObject({ statusCode: 502 });
    expectNoAccountId();
  });
  it('redacts the id when the body is not JSON', async () => {
    fetchMock.mockResolvedValue(
      response(200, async () => {
        throw new SyntaxError(`Unexpected token in /profile/${ACCOUNT_ID}.json`);
      })
    );
    await expect((await loadHandler())({})).rejects.toMatchObject({ statusCode: 502 });
    expectNoAccountId();
  });
  it('redacts the id when the payload is invalid', async () => {
    fetchMock.mockResolvedValue(
      response(200, async () => ({ aid: Number(ACCOUNT_ID), junk: true }))
    );
    await expect((await loadHandler())({})).rejects.toMatchObject({ statusCode: 502 });
    expectNoAccountId();
  });
  it('redacts the id and the client key when the shared cache fails', async () => {
    readSharedCacheMock.mockImplementation(
      async (_handle: unknown, _prefix: string, key: string, onError: (info: object) => void) => {
        onError({ action: 'read', error: new Error(`cache down for ${key}`), key });
        return null;
      }
    );
    fetchMock.mockResolvedValue(response(404, async () => ({})));
    await expect((await loadHandler())({})).rejects.toMatchObject({ statusCode: 404 });
    expect(logged()).toContain('Tarkov.dev profile cache operation failed');
    expectNoAccountId();
  });
  it('redacts the id in the multi-mode path for every mode', async () => {
    getQueryMock.mockReturnValue({
      url: `https://tarkov.dev/players/regular/${ACCOUNT_ID}`,
      modes: 'pvp,pve,seasonal',
    });
    fetchMock.mockRejectedValue(new Error(`boom ${ACCOUNT_ID}`));
    await (
      await loadHandler()
    )({});
    expectNoAccountId();
    expect(logSink.length).toBeGreaterThanOrEqual(3);
  });
  it('leaves a short number such as the HTTP status readable', async () => {
    fetchMock.mockResolvedValue(response(503, async () => ({})));
    await expect((await loadHandler())({})).rejects.toBeDefined();
    expect(logged()).toContain('503');
  });
});

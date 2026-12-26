// @vitest-environment happy-dom
// Fork: the middleware must judge the same path h3 routes on. Real h3 app and router, no mocks of
// the request: an encoded path that reaches a handler has to pass the same checks as the plain one.
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { createApp, createRouter, defineEventHandler, toPlainHandler } from 'h3';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import apiProtection from '@/server/middleware/api-protection';
vi.mock('@/server/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));
mockNuxtImport('useRuntimeConfig', () => () => ({
  apiProtection: { requireAuth: true, allowedHosts: 'tracker.example' },
  public: { appUrl: 'https://tracker.example' },
}));
mockNuxtImport('useRouter', () => () => ({
  beforeEach: vi.fn(),
  beforeResolve: vi.fn(),
  onError: vi.fn(),
  afterEach: vi.fn(),
}));
const router = createRouter()
  .get(
    '/api/tarkov/access-check',
    defineEventHandler(() => 'public')
  )
  .get(
    '/api/admin/secret',
    defineEventHandler(() => 'protected')
  )
  .get(
    '/api/tarkov/**',
    defineEventHandler(() => 'public-catch-all')
  );
const app = createApp().use(apiProtection).use(router);
const send = toPlainHandler(app);
const request = async (path: string, host = 'tracker.example') => {
  const response = await send({ method: 'GET', path, headers: { host } });
  return { status: response.status, body: String(response.body) };
};
describe('api protection judges the routed path', () => {
  beforeAll(() => {
    vi.stubEnv('NODE_ENV', 'production');
  });
  it.each([
    '/api/tarkov/access-check',
    '/%61pi/tarkov/access-check',
    '/api/%74arkov/access-check',
    '/%61%70%69/tarkov/access-check',
  ])('rejects a foreign Host on %s', async (path) => {
    expect((await request(path, 'evil.example')).status).toBe(403);
  });
  it.each(['/api/admin/secret', '/%61pi/admin/secret', '/api/%61dmin/secret'])(
    'requires a login on %s',
    async (path) => {
      expect((await request(path)).status).toBe(401);
    }
  );
  it('keeps the public route public, encoded or not', async () => {
    for (const path of ['/api/tarkov/access-check', '/%61pi/tarkov/access-check?x=%2F']) {
      expect(await request(path)).toMatchObject({ status: 200, body: 'public' });
    }
  });
  // None of these may deliver the protected handler's answer without a login.
  it.each([
    '/%2561pi/admin/secret',
    '/api%2Fadmin%2Fsecret',
    '/api/tarkov%2F..%2Fadmin/secret',
    '/api/tarkov/../admin/secret',
    '/api/tarkov/%2e%2e/admin/secret',
    '/api/admin/x/%2e%2e/%2e%2e/tarkov/y',
    '/API/admin/secret',
    '//api/admin/secret',
    '/%61pi/admin/secret%zz',
    '/api/%E0%A4%A/secret',
  ])('never leaks a protected handler through %s', async (path) => {
    const response = await request(path);
    expect(response.body).not.toBe('protected');
    expect(response.status).not.toBe(500);
  });
  it('does not treat a dot segment below a public prefix as public', async () => {
    expect((await request('/api/tarkov/%2e%2e/admin/secret')).status).toBe(401);
  });
});

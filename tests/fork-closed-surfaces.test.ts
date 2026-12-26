// Fork: surfaces added by upstream that stay closed here (app/utils/forkConfig.ts). The test setup
// turns every flag on for upstream's own tests, so this file pins the shipped values.
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { describe, expect, it, vi } from 'vitest';
import { resolveContributorsSnapshot } from '../scripts/nuxt/contributorsSnapshot';
vi.mock('@/utils/forkConfig', () => ({
  LEADERBOARDS_ENABLED: false,
  SUPPORTER_UI_ENABLED: false,
}));
mockNuxtImport('defineNuxtRouteMiddleware', () => (handler: unknown) => handler);
mockNuxtImport(
  'createError',
  () => (options: { statusCode: number }) => Object.assign(new Error('closed'), options)
);
const statusOf = (run: () => unknown): number | undefined => {
  try {
    run();
  } catch (error) {
    return (error as { statusCode?: number }).statusCode;
  }
  return undefined;
};
describe('leaderboards', () => {
  it('answers the page with 404 while the flag is off', async () => {
    const guard = (await import('@/middleware/no-supporter-sales.global'))
      .default as unknown as (to: { path: string }) => unknown;
    expect(statusOf(() => guard({ path: '/leaderboards' }))).toBe(404);
    expect(statusOf(() => guard({ path: '/tasks' }))).toBeUndefined();
  });
});
describe('season pass administration', () => {
  it('is closed on the server, including sub-paths and query strings', async () => {
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler);
    vi.stubGlobal('createError', (options: object) => Object.assign(new Error('closed'), options));
    const guard = (await import('@/server/middleware/no-stripe-endpoints'))
      .default as unknown as (event: { path: string }) => unknown;
    for (const path of [
      '/api/admin/season-pass',
      '/api/admin/season-pass?userId=1',
      '/api/stripe/season-pass',
    ]) {
      expect(statusOf(() => guard({ path }))).toBe(404);
    }
    expect(statusOf(() => guard({ path: '/api/admin/supporter' }))).toBeUndefined();
    vi.unstubAllGlobals();
  });
});
describe('contributor snapshot at build time', () => {
  const seed = { items: [] };
  it.each([undefined, '', 'false', 'TRUE', '1'])(
    'never asks GitHub when UPSTREAM_GITHUB_ENABLED is %j',
    async (value) => {
      const build = vi.fn(async () => ({ items: ['live'] }));
      const env = { UPSTREAM_GITHUB_ENABLED: value } as NodeJS.ProcessEnv;
      expect(await resolveContributorsSnapshot(env, true, seed, build)).toBe(seed);
      expect(build).not.toHaveBeenCalled();
    }
  );
  it('asks only for a build command with the switch on', async () => {
    const build = vi.fn(async () => ({ items: ['live'] }));
    const env = { UPSTREAM_GITHUB_ENABLED: 'true' } as NodeJS.ProcessEnv;
    expect(await resolveContributorsSnapshot(env, false, seed, build)).toBe(seed);
    expect(await resolveContributorsSnapshot(env, true, seed, build)).toEqual({ items: ['live'] });
    expect(build).toHaveBeenCalledTimes(1);
  });
});

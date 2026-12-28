// @vitest-environment happy-dom
// Fork flags (app/utils/forkConfig.ts, FORK.md 3.19): supporter badges, API activity and profile
// handle renaming are off. Each switch must hold where the data or the write happens, not only
// in the UI. This file replaces the global "everything on" mock with the real fork values.
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { effectScope, nextTick } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const client = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
}));
vi.mock('@/utils/forkConfig', () => ({
  LIGHT_THEME_ENABLED: false,
  OVERFLOW_MENU_ENABLED: false,
  STREAMER_MODE_PREFERENCE_ENABLED: false,
  ANTIFANDOM_PREFERENCE_ENABLED: false,
  SUPPORTER_UI_ENABLED: false,
  API_ACTIVITY_ENABLED: false,
  PROFILE_HANDLE_RENAME_ENABLED: false,
  LEADERBOARDS_ENABLED: false,
  CLOUD_SYNC_LABEL_ENABLED: false,
}));
mockNuxtImport('useNuxtApp', () => () => ({
  $supabase: { client, user: { loggedIn: true, id: 'user-1' } },
}));
beforeEach(() => vi.clearAllMocks());
describe('shipped fork flags', () => {
  it('are all off in the real module', async () => {
    const actual = await vi.importActual<typeof import('@/utils/forkConfig')>('@/utils/forkConfig');
    expect(actual.SUPPORTER_UI_ENABLED).toBe(false);
    expect(actual.API_ACTIVITY_ENABLED).toBe(false);
    expect(actual.PROFILE_HANDLE_RENAME_ENABLED).toBe(false);
    expect(actual.LEADERBOARDS_ENABLED).toBe(false);
    expect(actual.CLOUD_SYNC_LABEL_ENABLED).toBe(false);
  });
});
describe('supporter badges (server side)', () => {
  it('never looks a badge up, even when the view would return one', async () => {
    const restFetch = vi.fn(async () => Response.json([{ badge: 'supporter' }]));
    const { loadSharedProfileSupporterBadge, withSharedProfileSupporterBadge } =
      await import('@/server/utils/sharedProfileSupporterBadge');
    const badge = await loadSharedProfileSupporterBadge(restFetch, 'user-1', 'pvp', 0);
    expect(badge).toBeNull();
    expect(restFetch).not.toHaveBeenCalled();
    expect(withSharedProfileSupporterBadge({ data: 1 }, badge)).toEqual({ data: 1 });
  });
});
describe('API request activity', () => {
  it('never calls the RPC that this stack does not have', async () => {
    const { useApiTokenActivity } = await import('@/features/settings/useApiTokenActivity');
    const scope = effectScope();
    const activity = scope.run(() => useApiTokenActivity(() => 'token-1'))!;
    await nextTick();
    await nextTick();
    expect(client.rpc).not.toHaveBeenCalled();
    expect(activity.failed.value).toBe(true);
    scope.stop();
  });
});
describe('profile handle renaming', () => {
  const handleTable = (existing: string | null) => {
    const update = vi.fn();
    const insert = vi.fn(async () => ({ error: null }));
    const select = vi.fn(() => ({
      eq: () => ({
        maybeSingle: async () => ({ data: existing ? { handle: existing } : null, error: null }),
      }),
    }));
    client.from.mockReturnValue({ select, update, insert });
    return { update, insert };
  };
  const loaded = async () => {
    const { useOwnProfileHandle } = await import('@/composables/useOwnProfileHandle');
    const scope = effectScope();
    const handle = scope.run(() => useOwnProfileHandle())!;
    for (let i = 0; i < 5; i++) await nextTick();
    return { handle, scope };
  };
  it('refuses to rename a claimed handle without sending any write', async () => {
    const table = handleTable('rat_one');
    const { handle, scope } = await loaded();
    expect(handle.handle.value).toBe('rat_one');
    expect(await handle.save('rat_two')).toBe('failed');
    expect(table.update).not.toHaveBeenCalled();
    expect(table.insert).not.toHaveBeenCalled();
    expect(handle.handle.value).toBe('rat_one');
    scope.stop();
  });
  it('still lets an account claim its first handle', async () => {
    const table = handleTable(null);
    const { handle, scope } = await loaded();
    expect(await handle.save('rat_one')).toBe('saved');
    expect(table.insert).toHaveBeenCalledWith({ handle: 'rat_one', user_id: 'user-1' });
    expect(table.update).not.toHaveBeenCalled();
    scope.stop();
  });
  it('rejects an invalid handle before any request', async () => {
    const table = handleTable(null);
    const { handle, scope } = await loaded();
    expect(await handle.save('Bad Handle!')).toBe('invalid');
    expect(table.insert).not.toHaveBeenCalled();
    scope.stop();
  });
});

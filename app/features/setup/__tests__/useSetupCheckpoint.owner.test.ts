// @vitest-environment happy-dom
// Fork (FORK.md 3.19): a setup checkpoint belongs to one signed-in account and never leaks to
// another account, a signed-out visitor or a later session on the same browser.
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { beforeEach, describe, expect, it } from 'vitest';
import { nextTick, reactive } from 'vue';
import { setupCheckpointKey, useSetupCheckpoint } from '@/features/setup/useSetupCheckpoint';
const user = reactive({ id: null as string | null, loggedIn: false });
mockNuxtImport('useNuxtApp', () => () => ({ $supabase: { user } }));
const signIn = (id: string) => Object.assign(user, { id, loggedIn: true });
const signOut = () => Object.assign(user, { id: null, loggedIn: false });
const stored = () =>
  Object.keys(localStorage)
    .filter((key) => key.startsWith('tarkovtracker-setup-v2:'))
    .sort();
describe('setup checkpoint ownership', () => {
  beforeEach(() => {
    localStorage.clear();
    signOut();
  });
  it('keys the checkpoint by account id and has no guest key at all', () => {
    expect(setupCheckpointKey('user-a')).toBe('tarkovtracker-setup-v2:user-a');
    expect(setupCheckpointKey(null)).not.toMatch(/guest/i);
  });
  it('never writes a signed-out checkpoint to browser storage', async () => {
    const cp = useSetupCheckpoint();
    cp.selectPath('manual');
    cp.dismiss();
    await nextTick();
    expect(stored()).toEqual([]);
    expect(cp.ready.value).toBe(false);
  });
  it('does not read or migrate a legacy guest checkpoint into an account', async () => {
    localStorage.setItem(
      'tarkovtracker-setup-v2:guest',
      JSON.stringify({ path: 'manual', step: 'profile', outcomes: {}, tarkovDevImportedModes: [] })
    );
    signIn('user-a');
    const cp = useSetupCheckpoint();
    await nextTick();
    expect(cp.step.value).toBe('start');
    cp.selectPath('import');
    await nextTick();
    expect(JSON.parse(localStorage.getItem('tarkovtracker-setup-v2:guest')!).step).toBe('profile');
    expect(stored()).toEqual(['tarkovtracker-setup-v2:guest', 'tarkovtracker-setup-v2:user-a']);
  });
  it('shows account B nothing of account A, also after logout and on re-login of A', async () => {
    signIn('user-a');
    const cp = useSetupCheckpoint();
    cp.selectPath('manual');
    cp.dismiss();
    await nextTick();
    expect(cp.dismissed.value).toBe(true);
    expect(cp.step.value).toBe('profile');
    signOut();
    await nextTick();
    expect(cp.step.value).toBe('start');
    expect(cp.dismissed.value).toBe(false);
    signIn('user-b');
    await nextTick();
    expect(cp.step.value).toBe('start');
    expect(cp.dismissed.value).toBe(false);
    expect(cp.isCompleted.value).toBe(false);
    signOut();
    signIn('user-a');
    await nextTick();
    expect(cp.step.value).toBe('profile');
    expect(cp.dismissed.value).toBe(true);
    // Switching keys may write the untouched default under the new key, but never A's data.
    for (const key of stored().filter((name) => name !== setupCheckpointKey('user-a'))) {
      expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({
        path: 'import',
        step: 'start',
        outcomes: {},
      });
      expect(localStorage.getItem(key)).not.toContain('dismissed');
    }
    expect(JSON.parse(localStorage.getItem(setupCheckpointKey('user-a'))!).dismissed).toBe(true);
  });
  it('keeps a signed-out visitor from inheriting the last account after logout', async () => {
    signIn('user-a');
    const cp = useSetupCheckpoint();
    cp.selectPath('backup');
    await nextTick();
    signOut();
    await nextTick();
    expect(cp.step.value).toBe('start');
    expect(cp.path.value).toBe('import');
  });
});

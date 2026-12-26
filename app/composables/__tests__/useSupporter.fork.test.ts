// Fork: with the supporter UI off nothing may ask for objects of the skipped payment migrations.
import { describe, expect, it, vi } from 'vitest';
import { useNuxtApp } from '#imports';
import { useSupporter } from '@/composables/useSupporter';
vi.mock('@/utils/forkConfig', () => ({ LEADERBOARDS_ENABLED: false, SUPPORTER_UI_ENABLED: false }));
describe('supporter status with the supporter UI off', () => {
  it('neither reads the status view nor subscribes, e.g. after an admin grant', async () => {
    const { $supabase } = useNuxtApp();
    const from = vi.fn();
    const channel = vi.fn();
    Object.assign($supabase.client, { from, channel });
    Object.assign($supabase.user, { id: 'user-1', loggedIn: true });
    const supporter = useSupporter();
    await expect(supporter.fetchStatus('user-1')).resolves.toBe(false);
    await expect(supporter.subscribe('user-1')).resolves.toBe(false);
    expect(from).not.toHaveBeenCalled();
    expect(channel).not.toHaveBeenCalled();
  });
});

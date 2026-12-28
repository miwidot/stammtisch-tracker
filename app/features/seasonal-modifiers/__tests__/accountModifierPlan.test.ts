// @vitest-environment happy-dom
import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, ref } from 'vue';
import { createAccountModifierPlan } from '@/features/seasonal-modifiers/accountModifierPlan';
import { liveModifierIds } from '@/features/seasonal-modifiers/modifierIds';
import {
  createModifierPlanRepository,
  readModifierPlanCandidate,
} from '@/features/seasonal-modifiers/modifierPlanStorage';
import { seasonTwoModifiersStorageKey } from '@/utils/storageKeys';
import type { SupabaseClient } from '@supabase/supabase-js';
let effects: ReturnType<typeof effectScope>;
const { prodigy: perk, deadline: drawback } = liveModifierIds;
const forkPreviewSlugs = `
  untar_control tough_times peace_market no_insurance supply_shortage
  smart_pmcs fast_crafting refs_builders advanced_hideout introvert
  tap_rack_roll kleptomaniac the_tarkov_shooter hercules prodigy
  average extrovert incompetent personality_vacuum lockpicker
  friends_extract cold_blooded safecracker bushborne lucky
  schizo loose_tongue three_fingered shaky_aim no_scav_runs
  unlucky heavyweight marathon_runner youth sprinter
  exhaustion third_leg juice_time sailors_nostalgia diet
  thrombophilia hypodipsia polyphagia sturdy_bones coagulopathy
  hemophilia osteoporosis well_that_hurt polydipsia chronic_fatigue_syndrome
  dr_jekyll allergic peacekeepers_insurance street_tax no_repairs
  no_love_from_fence no_flea_market enhanced_secure_container kappa_protocol zero_to_hero
  deadline broken_secure_container
`
  .trim()
  .split(/\s+/);
function openAccount(owner = ref<string | null>('owner')) {
  const repo = {
    read: vi.fn<(id: string) => Promise<string[] | null>>().mockResolvedValue(null),
    initialize: vi
      .fn<(id: string, ids: string[]) => Promise<string[] | null>>()
      .mockImplementation(async (_id, ids) => ids),
    save: vi.fn<(id: string, ids: string[]) => Promise<void>>().mockResolvedValue(undefined),
  };
  const plan = effects.run(() =>
    createAccountModifierPlan(owner, repo, readModifierPlanCandidate)
  )!;
  return { owner, repo, plan };
}
beforeEach(() => {
  effects = effectScope();
});
afterEach(() => {
  effects.stop();
  localStorage.clear();
});
describe('account modifier plans', () => {
  it('imports only the account’s own earlier local copy, never a guest plan, and keeps an explicitly empty cloud plan', async () => {
    localStorage.setItem(seasonTwoModifiersStorageKey(null), JSON.stringify([drawback]));
    const { plan, repo } = openAccount();
    repo.read.mockResolvedValueOnce([]);
    await plan.load();
    expect(plan.modifierIds.value).toEqual([]);
    expect(repo.initialize).not.toHaveBeenCalled();
    await plan.load();
    expect(repo.initialize).not.toHaveBeenCalled();
    expect(plan.modifierIds.value).toEqual([]);
    localStorage.setItem(seasonTwoModifiersStorageKey('owner'), JSON.stringify([perk]));
    await plan.load();
    expect(repo.initialize).toHaveBeenCalledWith('owner', [perk]);
    expect(plan.modifierIds.value).toEqual([perk]);
  });
  it('keeps the winning cloud plan if another browser creates it during import', async () => {
    localStorage.setItem(seasonTwoModifiersStorageKey('owner'), JSON.stringify([perk]));
    const { plan, repo } = openAccount();
    repo.initialize.mockResolvedValueOnce([drawback]);
    await plan.load();
    expect(plan.modifierIds.value).toEqual([drawback]);
  });
  it('lets nothing of a guest slot or of another account reach the next account', async () => {
    const { owner, plan, repo } = openAccount();
    localStorage.setItem(seasonTwoModifiersStorageKey('owner'), JSON.stringify([perk]));
    localStorage.setItem(seasonTwoModifiersStorageKey(null), JSON.stringify([drawback]));
    await plan.load();
    expect(plan.modifierIds.value).toEqual([perk]);
    owner.value = 'other';
    await plan.load();
    expect(repo.initialize).toHaveBeenCalledTimes(1);
    expect(repo.initialize).not.toHaveBeenCalledWith('other', expect.anything());
    expect(plan.modifierIds.value).toEqual([]);
  });
  it('does not import or accept edits until the cloud load succeeds', async () => {
    localStorage.setItem(seasonTwoModifiersStorageKey('owner'), JSON.stringify([perk]));
    const { plan, repo } = openAccount();
    repo.read.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([drawback]);
    await plan.load();
    expect(plan.status.value).toBe('error');
    expect(repo.initialize).not.toHaveBeenCalled();
    plan.save([perk]);
    expect(repo.save).not.toHaveBeenCalled();
    await plan.load();
    expect(plan.status.value).toBe('ready');
    expect(plan.modifierIds.value).toEqual([drawback]);
  });
  it('ignores a stale read from an account that signed out before import', async () => {
    const { owner, plan, repo } = openAccount();
    const read = Promise.withResolvers<string[] | null>();
    repo.read.mockReturnValueOnce(read.promise);
    localStorage.setItem(seasonTwoModifiersStorageKey('owner'), JSON.stringify([perk]));
    const loading = plan.load();
    owner.value = 'other';
    repo.read.mockResolvedValueOnce([drawback]);
    await plan.load();
    read.resolve(null);
    await loading;
    expect(repo.initialize).not.toHaveBeenCalled();
    expect(plan.modifierIds.value).toEqual([drawback]);
  });
  it('serializes rapid edits, saves the final empty plan, and restores it in a fresh browser', async () => {
    const first = openAccount();
    await first.plan.load();
    const write = Promise.withResolvers<undefined>();
    first.repo.save.mockReturnValueOnce(write.promise);
    first.plan.save([perk]);
    first.plan.save([perk, drawback]);
    first.plan.save([]);
    expect(first.repo.save.mock.calls).toEqual([['owner', [perk]]]);
    write.resolve(undefined);
    await flushPromises();
    expect(first.repo.save.mock.calls).toEqual([
      ['owner', [perk]],
      ['owner', []],
    ]);
    const second = openAccount();
    localStorage.setItem(seasonTwoModifiersStorageKey('owner'), JSON.stringify([drawback]));
    second.repo.read.mockResolvedValueOnce(first.repo.save.mock.lastCall![1]);
    await second.plan.load();
    expect(second.plan.modifierIds.value).toEqual([]);
    expect(second.repo.initialize).not.toHaveBeenCalled();
  });
  it('retries the latest draft after a failed write and ignores stale results on account changes', async () => {
    const { owner, plan, repo } = openAccount();
    await plan.load();
    const write = Promise.withResolvers<undefined>();
    repo.save.mockReturnValueOnce(write.promise);
    plan.save([perk]);
    plan.save([drawback]);
    write.reject(new Error('offline'));
    await flushPromises();
    expect(plan.saveFailed.value).toBe(true);
    expect(plan.modifierIds.value).toEqual([drawback]);
    const retryWrite = Promise.withResolvers<undefined>();
    repo.save.mockReturnValueOnce(retryWrite.promise);
    const saving = plan.retrySave();
    expect(repo.save).toHaveBeenLastCalledWith('owner', [drawback]);
    owner.value = 'other';
    repo.read.mockResolvedValueOnce([perk]);
    await plan.load();
    retryWrite.reject(new Error('old account'));
    await saving;
    expect(plan.modifierIds.value).toEqual([perk]);
    expect(plan.saveFailed.value).toBe(false);
    expect(plan.saving.value).toBe(false);
  });
});
describe('plans saved with preview IDs', () => {
  const saved = ['preview:untar-control:prodigy', 'preview:untar-control:deadline'];
  it('imports the account’s own local copy as live IDs and skips unrelated values', () => {
    localStorage.setItem(
      seasonTwoModifiersStorageKey('owner'),
      JSON.stringify([...saved, perk, 'not-a-modifier', 7])
    );
    expect(readModifierPlanCandidate('owner')).toEqual([perk, drawback]);
  });
  it('never imports a guest plan stored with preview IDs (fork)', () => {
    localStorage.setItem(seasonTwoModifiersStorageKey(null), JSON.stringify(saved));
    expect(readModifierPlanCandidate('owner')).toEqual([]);
  });
  it('has a live ID for every slug the fork’s preview catalog could have stored', () => {
    // Slugs of the overlay file `src/previews/untar-control.json` served before the live catalog.
    const stored = forkPreviewSlugs.map((slug) => `preview:untar-control:${slug}`);
    localStorage.setItem(seasonTwoModifiersStorageKey('owner'), JSON.stringify(stored));
    const migrated = readModifierPlanCandidate('owner');
    expect(migrated).toHaveLength(62);
    expect(migrated.every((id) => /^[a-f0-9]{24}$/.test(id))).toBe(true);
  });
  it.each([
    ['maps a stored account plan', { modifier_ids: saved }, [perk, drawback]],
    ['keeps an explicitly empty plan', { modifier_ids: [] }, []],
    ['reports a plan that was never saved', null, null],
  ])('%s without writing it back', async (_label, data, expected) => {
    const query = {
      select: () => query,
      eq: () => query,
      abortSignal: () => query,
      maybeSingle: async () => ({ data, error: null }),
      upsert: vi.fn(),
    };
    const client = { from: () => query } as unknown as SupabaseClient;
    expect(await createModifierPlanRepository(() => client).read('owner')).toEqual(expected);
    expect(query.upsert).not.toHaveBeenCalled();
  });
});

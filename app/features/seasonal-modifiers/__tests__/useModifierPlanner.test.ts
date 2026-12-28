// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it } from 'vitest';
import { computed, defineComponent, reactive, ref, unref } from 'vue';
import { createAccountModifierPlan } from '@/features/seasonal-modifiers/accountModifierPlan';
import { liveModifierIds } from '@/features/seasonal-modifiers/modifierIds';
import { readModifierPlanCandidate } from '@/features/seasonal-modifiers/modifierPlanStorage';
import { useModifierPlanner } from '@/features/seasonal-modifiers/useModifierPlanner';
import { seasonTwoModifiersStorageKey } from '@/utils/storageKeys';
import type { ModifierDisplay } from '@/features/seasonal-modifiers/planner';
const modifier = (id: string, netCost: number): ModifierDisplay => ({
  id,
  name: id,
  effect: '',
  netCost,
  category: 'skills',
});
const perk = modifier('perk', 5);
const drawback = modifier('drawback', -5);
const replacement = modifier('replacement', 3);
function openPlanner(
  owner = ref<string | null>(null),
  catalog = ref([perk, drawback]),
  backend: {
    read?: () => Promise<string[] | null>;
    save?: (id: string, picks: string[]) => Promise<void>;
    readCandidate?: (owner: string) => string[];
  } = {}
) {
  let planner!: ReturnType<typeof useModifierPlanner>;
  const cloud = new Map<string, string[]>();
  const wrapper = mount(
    defineComponent({
      setup() {
        const account = reactive(
          createAccountModifierPlan(
            owner,
            {
              read: backend.read ?? (async (id) => cloud.get(id) ?? null),
              initialize: async (id, picks) => {
                cloud.set(id, picks);
                return picks;
              },
              save:
                backend.save ??
                (async (id, picks) => {
                  cloud.set(id, picks);
                }),
            },
            backend.readCandidate ?? (() => [])
          )
        );
        planner = useModifierPlanner(
          computed(() => catalog.value),
          owner,
          account
        );
        return () => null;
      },
    })
  );
  return { ...planner, cloud, close: () => wrapper.unmount() };
}
function toggle(planner: ReturnType<typeof useModifierPlanner>, item: ModifierDisplay) {
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.addEventListener('change', (event) => planner.toggle(item, event), { once: true });
  input.dispatchEvent(new Event('change'));
}
const renamed = (item: ModifierDisplay, names: Record<string, string>, locale: string) => ({
  ...item,
  name: names[locale]!,
});
describe('seasonal modifier selection persistence', () => {
  beforeEach(() => localStorage.clear());
  it('isolates shared selections, edits and resets from personal picks', () => {
    const planner = openPlanner();
    toggle(planner, perk);
    planner.sharedIds.value = [drawback.id];
    expect([...planner.selected.value]).toEqual([drawback.id]);
    toggle(planner, perk);
    expect(planner.net.value).toBe(0);
    planner.clear();
    expect(planner.selected.value.size).toBe(0);
    planner.sharedIds.value = null;
    expect([...planner.selected.value]).toEqual([perk.id]);
    planner.close();
  });
  it('keeps a shared build usable when the account plan cannot load', async () => {
    const planner = openPlanner(ref('user'), undefined, {
      read: () => Promise.reject(new Error('offline')),
    });
    await flushPromises();
    expect(planner.status.value).toBe('error');
    planner.sharedIds.value = [];
    expect(planner.status.value).toBe('ready');
    toggle(planner, perk);
    expect([...planner.selected.value]).toEqual([perk.id]);
    planner.sharedIds.value = null;
    expect(planner.status.value).toBe('error');
    planner.close();
  });
  it('does not report a failed personal save on a shared build', async () => {
    const planner = openPlanner(ref('user'), undefined, {
      save: () => Promise.reject(new Error('offline')),
    });
    await flushPromises();
    toggle(planner, perk);
    await flushPromises();
    expect(planner.saveFailed.value).toBe(true);
    planner.sharedIds.value = [];
    expect(planner.saveFailed.value).toBe(false);
    planner.close();
  });
  it('drops a blocked-pick message when leaving the shared build', async () => {
    const costly = modifier('costly', 6);
    const planner = openPlanner(undefined, ref([perk, drawback, costly]));
    planner.sharedIds.value = [perk.id];
    await nextTick();
    toggle(planner, costly);
    expect(planner.blocked.value?.name).toBe(costly.name);
    planner.sharedIds.value = null;
    await nextTick();
    expect(planner.blocked.value).toBeNull();
    planner.close();
  });
  it('keeps selections, budget and suggestion when the displayed language changes', () => {
    const locale = ref('en');
    const catalog = computed(() => [
      renamed(perk, { en: 'Prodigy', de: 'Wunderkind' }, locale.value),
      renamed(drawback, { en: 'Deadline', de: 'Stichtag' }, locale.value),
    ]);
    const planner = openPlanner(undefined, catalog);
    toggle(planner, catalog.value[0]!);
    const before = { net: planner.net.value, closest: planner.suggestion.value.closest };
    locale.value = 'de';
    expect(planner.suggestion.value.additions.map((item) => item.name)).toEqual(['Stichtag']);
    expect([...unref(planner.selected)]).toEqual([perk.id]);
    expect({ net: planner.net.value, closest: planner.suggestion.value.closest }).toEqual(before);
    planner.close();
  });
  it('shows the blocked pick in the current language and survives its removal', () => {
    const locale = ref('en');
    const removed = ref(false);
    const big = modifier('big', 9);
    const catalog = computed(() => [
      ...(removed.value ? [] : [renamed(big, { en: 'Big', de: 'Gross' }, locale.value)]),
      modifier('small', -4),
    ]);
    const planner = openPlanner(undefined, catalog);
    toggle(planner, big);
    expect(planner.blocked.value).toEqual({ name: 'Big', attempted: 9, minimum: 5 });
    locale.value = 'de';
    expect(planner.blocked.value).toEqual({ name: 'Gross', attempted: 9, minimum: 5 });
    removed.value = true;
    expect(planner.blocked.value).toBeNull();
    removed.value = false;
    expect(planner.blocked.value?.name).toBe('Gross');
    planner.clear();
    expect(planner.blocked.value).toBeNull();
    planner.close();
  });
  it('keeps signed-out picks in memory only and writes nothing to storage', () => {
    const planner = openPlanner();
    toggle(planner, drawback);
    toggle(planner, perk);
    expect([...unref(planner.selected)].sort()).toEqual([drawback.id, perk.id].sort());
    expect(Object.keys(localStorage)).toEqual([]);
    expect(planner.saveFailed.value).toBe(false);
    planner.close();
    const reopened = openPlanner();
    expect([...unref(reopened.selected)]).toEqual([]);
    reopened.close();
  });
  it('deletes a leftover guest plan and never reads it', () => {
    localStorage.setItem(seasonTwoModifiersStorageKey(null), JSON.stringify([drawback.id]));
    const planner = openPlanner();
    expect([...unref(planner.selected)]).toEqual([]);
    expect(localStorage.getItem(seasonTwoModifiersStorageKey(null))).toBeNull();
    planner.close();
  });
  it('does not carry signed-out picks into an account, nor an account’s picks back out after sign-out or expiry', async () => {
    const owner = ref<string | null>(null);
    const planner = openPlanner(owner);
    toggle(planner, drawback);
    owner.value = 'account-a';
    await flushPromises();
    expect([...unref(planner.selected)]).toEqual([]);
    toggle(planner, perk);
    expect([...unref(planner.selected)]).toEqual([perk.id]);
    owner.value = null;
    expect([...unref(planner.selected)]).toEqual([]);
    toggle(planner, replacement);
    owner.value = 'account-b';
    await flushPromises();
    expect([...unref(planner.selected)]).toEqual([]);
    owner.value = 'account-a';
    await flushPromises();
    expect([...unref(planner.selected)]).toEqual([perk.id]);
    expect(Object.keys(localStorage)).toEqual([]);
    planner.close();
  });
  it('ignores storage events from other tabs while signed out', () => {
    const key = seasonTwoModifiersStorageKey(null);
    const planner = openPlanner();
    toggle(planner, drawback);
    localStorage.setItem(key, JSON.stringify([perk.id]));
    window.dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage }));
    expect([...unref(planner.selected)]).toEqual([drawback.id]);
    planner.close();
  });
});
const excluding = (id: string, netCost: number, ...excludes: string[]) => ({
  ...modifier(id, netCost),
  excludes,
});
describe('exclusions', () => {
  beforeEach(() => localStorage.clear());
  const lucky = excluding('lucky', 1, 'unlucky');
  const unlucky = excluding('unlucky', -1, 'lucky');
  it('refuses an incompatible pick, names the conflict and allows it once resolved', () => {
    const planner = openPlanner(undefined, ref([lucky, unlucky, drawback]));
    toggle(planner, lucky);
    expect([...planner.blockedIds.value]).toEqual(['unlucky']);
    toggle(planner, unlucky);
    expect([...planner.selected.value]).toEqual(['lucky']);
    expect(planner.blocked.value).toEqual({ name: 'unlucky', conflicts: ['lucky'] });
    toggle(planner, lucky);
    toggle(planner, unlucky);
    expect([...planner.selected.value]).toEqual(['unlucky']);
    planner.close();
  });
  it('never suggests or counts on an incompatible drawback', () => {
    const planner = openPlanner(undefined, ref([excluding('costly', 5, 'drawback'), drawback]));
    toggle(planner, excluding('costly', 5, 'drawback'));
    expect(planner.blocked.value).toEqual({ name: 'costly', attempted: 5, minimum: 5 });
    toggle(planner, drawback);
    expect(planner.suggestion.value.additions).toEqual([]);
    planner.close();
  });
  it('refuses a small drawback that rules out the only one covering the build', () => {
    const large = excluding('large', -5, 'little');
    const little = excluding('little', -1, 'large');
    const planner = openPlanner(undefined, ref([perk, large, little]));
    toggle(planner, perk);
    toggle(planner, little);
    expect(planner.blocked.value).toEqual({ name: 'little', attempted: 4, minimum: 4 });
    toggle(planner, large);
    expect(planner.net.value).toBe(0);
    planner.close();
  });
  it('opens a saved preview plan with now-incompatible picks and lets the user repair it', async () => {
    const { lucky: luckyId, unlucky: unluckyId } = liveModifierIds;
    const saved = ['preview:untar-control:lucky', 'preview:untar-control:unlucky'];
    // Fork: only the account's own earlier local copy is imported, there is no guest plan.
    localStorage.setItem(seasonTwoModifiersStorageKey('user'), JSON.stringify(saved));
    const live = [excluding(luckyId, 1, unluckyId), excluding(unluckyId, -1, luckyId)];
    const planner = openPlanner(ref('user'), ref(live), {
      readCandidate: readModifierPlanCandidate,
    });
    await flushPromises();
    expect([...planner.selected.value]).toEqual([luckyId, unluckyId]);
    expect(planner.conflicts.value).toEqual([live]);
    toggle(planner, live[0]!);
    await flushPromises();
    expect(planner.conflicts.value).toEqual([]);
    expect(planner.cloud.get('user')).toEqual([unluckyId]);
    planner.close();
  });
  it('still accepts drawbacks when a rebalanced saved plan is over budget', async () => {
    const catalog = [modifier('owned', 9), modifier('small', -2)];
    const planner = openPlanner(ref('user'), ref(catalog), { read: async () => ['owned'] });
    await flushPromises();
    toggle(planner, catalog[1]!);
    expect(planner.net.value).toBe(7);
    planner.close();
  });
});

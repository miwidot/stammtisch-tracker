// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it } from 'vitest';
import { computed, defineComponent, reactive, ref, unref } from 'vue';
import { createAccountModifierPlan } from '@/features/seasonal-modifiers/accountModifierPlan';
import { previewModifiers } from '@/features/seasonal-modifiers/seasonTwo';
import { useModifierPlanner } from '@/features/seasonal-modifiers/useModifierPlanner';
import { seasonTwoModifiersStorageKey } from '@/utils/storageKeys';
import type { ModifierDisplay } from '@/features/seasonal-modifiers/planner';
import type { SeasonPreview } from '@/types/seasonPreview';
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
function openPlanner(owner = ref<string | null>(null), catalog = ref([perk, drawback])) {
  let planner!: ReturnType<typeof useModifierPlanner>;
  const cloud = new Map<string, string[]>();
  const wrapper = mount(
    defineComponent({
      setup() {
        const account = reactive(
          createAccountModifierPlan(
            owner,
            {
              read: async (id) => cloud.get(id) ?? null,
              initialize: async () => null,
              save: async (id, picks) => {
                cloud.set(id, picks);
              },
            },
            () => []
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
  return { ...planner, close: () => wrapper.unmount() };
}
function toggle(planner: ReturnType<typeof useModifierPlanner>, item: ModifierDisplay) {
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.addEventListener('change', (event) => planner.toggle(item, event), { once: true });
  input.dispatchEvent(new Event('change'));
}
const perkId = (slug: string) => `preview:untar-control:${slug}`;
const localizedPreview = {
  season: {
    data: {
      perks: {
        common: [],
        personal: [
          { id: perkId('prodigy'), name: 'p name', description: 'p desc', points: -4 },
          { id: perkId('deadline'), name: 'd name', description: 'd desc', points: 4 },
        ],
      },
    },
  },
  season_en: { data: { 'p name': 'Prodigy', 'p desc': 'x', 'd name': 'Deadline', 'd desc': 'y' } },
  season_de: { data: { 'p name': 'Wunderkind', 'd name': 'Stichtag' } },
} as unknown as SeasonPreview;
describe('seasonal modifier selection without a guest plan (fork)', () => {
  beforeEach(() => localStorage.clear());
  it('keeps selections, budget and suggestion when the displayed language changes', () => {
    const locale = ref('en');
    const catalog = computed(() => previewModifiers(localizedPreview, locale.value));
    const planner = openPlanner(undefined, catalog);
    toggle(planner, catalog.value[0]!);
    expect(catalog.value.map((item) => item.name)).toEqual(['Prodigy', 'Deadline']);
    const before = { net: planner.net.value, suggestion: planner.suggestion.value.closest };
    locale.value = 'de-DE';
    expect(catalog.value.map((item) => item.name)).toEqual(['Wunderkind', 'Stichtag']);
    expect([...unref(planner.selected)]).toEqual([perkId('prodigy')]);
    expect({ net: planner.net.value, suggestion: planner.suggestion.value.closest }).toEqual(
      before
    );
    locale.value = 'en';
    expect([...unref(planner.selected)]).toEqual([perkId('prodigy')]);
    planner.close();
  });
  it('shows the blocked pick in the current language and survives its removal', () => {
    const preview = {
      season: {
        data: {
          perks: {
            common: [],
            personal: [
              { id: perkId('big'), name: 'b name', description: 'b desc', points: -9 },
              { id: perkId('small'), name: 's name', description: 's desc', points: 4 },
            ],
          },
        },
      },
      season_en: { data: { 'b name': 'Big', 'b desc': 'x', 's name': 'Small', 's desc': 'y' } },
      season_de: { data: { 'b name': 'Gross', 's name': 'Klein' } },
    } as unknown as SeasonPreview;
    const locale = ref('en');
    const removed = ref(false);
    const catalog = computed(() =>
      previewModifiers(preview, locale.value).filter(
        (item) => !(removed.value && item.id.endsWith('big'))
      )
    );
    const planner = openPlanner(undefined, catalog);
    toggle(planner, previewModifiers(preview, 'en')[0]!);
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

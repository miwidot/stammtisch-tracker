// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime';
import { flushPromises } from '@vue/test-utils';
import { beforeEach, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import ModifierBoards from '@/features/seasonal-modifiers/ModifierBoards.vue';
import { liveModifierIds } from '@/features/seasonal-modifiers/modifierIds';
import ModifierSeasonHeader from '@/features/seasonal-modifiers/ModifierSeasonHeader.vue';
import SeasonalModifiersPage from '@/pages/resources/seasonal-modifiers.vue';
import archive from '@/server/utils/kordBreach.json';
const { fetchCatalog } = vi.hoisted(() => ({ fetchCatalog: vi.fn() }));
// Fork: the login wall would redirect this signed-out test and drop the shared-link query. The wall
// has its own test (app/middleware/__tests__/require-auth.global.test.ts).
vi.mock('@/middleware/require-auth.global', () => ({ default: () => {} }));
vi.mock('@/utils/tarkovApiFetch', async (original) => ({
  ...(await original<typeof import('@/utils/tarkovApiFetch')>()),
  tarkovApiFetch: fetchCatalog,
}));
mockNuxtImport('useLazyFetch', () => () => ({
  data: ref(archive),
  status: ref('success'),
  execute: async () => {},
}));
const { lucky, unlucky, prodigy } = liveModifierIds;
const perk = (id: string, name: string, points: number, excludes: string[] = []) => ({
  id,
  type: 'personal',
  name,
  description: 'Effect',
  points,
  mutuallyExclusiveSeasonalPerkIds: excludes,
  effects: [],
});
beforeEach(() => {
  localStorage.clear();
  clearNuxtData();
  fetchCatalog.mockReset().mockResolvedValue({
    data: {
      seasonalPerks: [
        perk(prodigy, 'Prodigy', -3),
        perk(lucky, 'Lucky', -1, [unlucky]),
        perk(unlucky, 'Unlucky', 1),
      ],
    },
  });
});
it('loads the live Seasonal catalog and flags incompatible picks from an old shared link', async () => {
  const wrapper = await mountSuspended(SeasonalModifiersPage, {
    route: '/resources/seasonal-modifiers?untar=lucky,unlucky',
  });
  try {
    await flushPromises();
    expect(fetchCatalog).toHaveBeenCalledWith(
      '/api/tarkov/editions',
      expect.objectContaining({ query: { gameMode: 'pvp-season', cacheBust: undefined } })
    );
    expect(wrapper.findComponent(ModifierBoards).props('selected')).toEqual(
      new Set([lucky, unlucky])
    );
    expect(wrapper.text()).toContain('Lucky + Unlucky');
    expect(wrapper.text()).not.toContain('Provisional');
  } finally {
    wrapper.unmount();
  }
});
it('ignores empty and malformed values in a shared link', async () => {
  const wrapper = await mountSuspended(SeasonalModifiersPage, {
    route: '/resources/seasonal-modifiers?untar=,No%20such!',
  });
  try {
    await flushPromises();
    const { perks, drawbacks } = wrapper.findComponent(ModifierBoards).props('visible');
    expect([...perks, ...drawbacks]).toHaveLength(3);
  } finally {
    wrapper.unmount();
  }
});
it('reports an unavailable catalog', async () => {
  fetchCatalog.mockRejectedValue(new Error('offline'));
  const wrapper = await mountSuspended(SeasonalModifiersPage, {
    route: '/resources/seasonal-modifiers',
  });
  try {
    await flushPromises();
    expect(wrapper.text()).toContain('temporarily unavailable');
  } finally {
    wrapper.unmount();
  }
});
it('keeps the Season 1 list full when navigation opens an unknown shared build', async () => {
  const wrapper = await mountSuspended(SeasonalModifiersPage, {
    route: '/resources/seasonal-modifiers',
  });
  const shown = () => {
    const boards = wrapper.findComponent(ModifierBoards);
    if (!boards.exists()) return null;
    const { perks, drawbacks } = boards.props('visible');
    return perks.length + drawbacks.length;
  };
  try {
    await flushPromises();
    expect(shown()).toBe(3);
    wrapper.findComponent(ModifierSeasonHeader).vm.$emit('update:archive', true);
    await flushPromises();
    const full = archive.filter((row) => row.points !== null).length;
    expect(shown()).toBe(full);
    await useRouter().push('/resources/seasonal-modifiers?untar=unknown_modifier');
    await flushPromises();
    expect(shown()).toBe(full);
    wrapper.findComponent(ModifierSeasonHeader).vm.$emit('update:archive', false);
    await flushPromises();
    expect(shown()).not.toBe(full);
  } finally {
    wrapper.unmount();
  }
});
it('takes the Season 2 catalog from our own editions route only (fork)', async () => {
  const wrapper = await mountSuspended(SeasonalModifiersPage, {
    route: '/resources/seasonal-modifiers',
  });
  try {
    await flushPromises();
    expect(fetchCatalog.mock.calls.map(([url]) => url)).toEqual(['/api/tarkov/editions']);
    expect(wrapper.text()).not.toMatch(/1970|Provisional/);
  } finally {
    wrapper.unmount();
  }
});
it('shows modifiers the game leaves in English in German (fork)', async () => {
  fetchCatalog.mockResolvedValue({
    data: {
      seasonalPerks: [
        {
          ...perk(liveModifierIds.three_fingered, 'Three-Fingered', 1),
          description: '• 15% chance of dropping a magazine when reloading',
        },
      ],
    },
  });
  const i18n = useNuxtApp().$i18n;
  const previous = i18n.locale.value;
  await i18n.setLocale('de');
  const wrapper = await mountSuspended(SeasonalModifiersPage, {
    route: '/resources/seasonal-modifiers',
  });
  try {
    await flushPromises();
    expect(wrapper.text()).toContain('Dreifingrig');
    expect(wrapper.text()).toContain('Beim Nachladen fällt mit einer Wahrscheinlichkeit von 15 %');
    expect(wrapper.text()).not.toContain('Three-Fingered');
  } finally {
    wrapper.unmount();
    await i18n.setLocale(previous);
  }
});

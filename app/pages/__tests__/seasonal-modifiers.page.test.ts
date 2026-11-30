// @vitest-environment happy-dom
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Suspense, defineComponent, h, ref } from 'vue';
import { UNTAR_CONTROL_POSTER_URL, UNTAR_CONTROL_PREVIEW_ID } from '@/types/seasonPreview';
import type { PreviewPerk, SeasonPreview } from '@/types/seasonPreview';
const state = vi.hoisted(() => ({ data: null as unknown, status: 'success' }));
mockNuxtImport('useI18n', () => () => ({
  t: (key: string, params?: Record<string, string>) =>
    params ? `${key}:${Object.values(params).join('|')}` : key,
  locale: { value: 'de' },
}));
mockNuxtImport('useNuxtApp', () => () => ({ $supabase: { user: { id: 'user-1' } } }));
mockNuxtImport('useLazyFetch', () => async () => ({
  data: ref(state.data),
  status: ref(state.status),
}));
vi.mock('@/features/seasonal-modifiers/accountModifierPlan', () => ({
  useAccountModifierPlanStore: () => ({
    modifierIds: [],
    status: 'ready',
    saving: false,
    saveFailed: false,
    load: vi.fn(),
    save: vi.fn(),
    retrySave: vi.fn(),
  }),
}));
const perk = <T extends number | null>(slug: string, points: T): PreviewPerk<T> => {
  const id = `${UNTAR_CONTROL_PREVIEW_ID}:${slug}`;
  return {
    id,
    name: `${id} name`,
    description: `${id} description`,
    points,
    exclusiveToPerks: [],
    imageLink: null,
  };
};
const preview = (): SeasonPreview => {
  const common = [perk('smart_pmcs', null)];
  const personal = [perk('prodigy', -4), perk('deadline', 4)];
  const name = `${UNTAR_CONTROL_PREVIEW_ID} name`;
  return {
    provisional: true,
    source: UNTAR_CONTROL_POSTER_URL,
    season: {
      data: {
        id: UNTAR_CONTROL_PREVIEW_ID,
        name,
        start: null,
        end: null,
        perks: { common, personal },
      },
      translations: ['$.data.name', '$.data.perks.*.*.name', '$.data.perks.*.*.description'],
    },
    season_en: {
      data: {
        [name]: 'UNTAR Control',
        [common[0]!.name]: 'Smart PMCs',
        [common[0]!.description]: 'Gain skill experience 25% faster.',
        [personal[0]!.name]: 'Prodigy',
        [personal[0]!.description]: 'Gain skill experience 20% faster.',
        [personal[1]!.name]: 'Deadline',
        [personal[1]!.description]: 'Reach an ending within 30 days.',
      },
    },
  };
};
const passthrough = (name: string) =>
  defineComponent({
    name,
    setup:
      (_, { slots }) =>
      () =>
        h('div', { 'data-stub': name }, [slots.default?.(), slots.actions?.()]),
  });
const mountPage = async () => {
  const { default: Page } = await import('@/pages/resources/seasonal-modifiers.vue');
  const wrapper = mount(
    defineComponent({ setup: () => () => h(Suspense, null, { default: () => h(Page) }) }),
    {
      global: {
        stubs: {
          PageHeader: passthrough('PageHeader'),
          ModifierPlanStatus: passthrough('ModifierPlanStatus'),
          ModifierBudget: true,
          ModifierBoards: true,
          NuxtLink: { template: '<a><slot /></a>' },
          UIcon: true,
          UBadge: { template: '<span data-testid="badge"><slot /></span>' },
          UButton: true,
          UInput: true,
          USelect: true,
          ULink: { template: '<a><slot /></a>' },
          UAlert: { props: ['title'], template: '<div data-testid="alert">{{ title }}</div>' },
        },
      },
    }
  );
  await flushPromises();
  return wrapper;
};
describe('Season 2 planner page (fork: provisional, source from our own catalog)', () => {
  beforeEach(() => {
    state.data = preview();
    state.status = 'success';
  });
  it('marks the data provisional and shows unannounced season dates as unknown, never as 0', async () => {
    const wrapper = await mountPage();
    expect(wrapper.find('[data-testid="badge"]').text()).toBe(
      'page.seasonal_modifiers.provisional'
    );
    expect(wrapper.text()).toContain('page.seasonal_modifiers.notice');
    const dates = wrapper.get('[data-testid="season-dates"]').text();
    expect(dates).toBe('page.seasonal_modifiers.dates_unknown');
    expect(dates).not.toMatch(/1970|\b0\b/);
  });
  it('shows a clear empty state instead of a board while the catalog is missing', async () => {
    state.data = null;
    state.status = 'error';
    const wrapper = await mountPage();
    expect(wrapper.get('[data-testid="alert"]').text()).toBe(
      'page.seasonal_modifiers.catalog_pending'
    );
    expect(wrapper.find('[data-testid="season-dates"]').exists()).toBe(false);
    expect(wrapper.find('[data-stub="ModifierPlanStatus"]').exists()).toBe(false);
  });
  it('shows the loading state while the catalog is requested', async () => {
    state.data = null;
    state.status = 'pending';
    const wrapper = await mountPage();
    expect(wrapper.get('[data-testid="alert"]').text()).toBe(
      'page.seasonal_modifiers.catalog_loading'
    );
  });
});

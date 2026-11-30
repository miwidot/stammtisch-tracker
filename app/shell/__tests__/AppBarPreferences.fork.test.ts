// @vitest-environment happy-dom
// Fork decision (LIGHT_THEME_ENABLED = false): the account panel offers language but never the
// theme picker, and signing in starts the nonce handoff instead of navigating to /login.
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
vi.mock('@/utils/forkConfig', () => ({ LIGHT_THEME_ENABLED: false, OVERFLOW_MENU_ENABLED: false }));
const HANDOFF_URL = 'https://dev.tarkov-stammtisch.de/api/tracker/handoff';
const mockStartHandoff = vi.fn();
vi.mock('@/composables/useTrackerHandoff', () => ({
  useTrackerHandoff: () => ({ startHandoff: mockStartHandoff, trackerHandoffUrl: HANDOFF_URL }),
}));
vi.mock('@/composables/useSignOut', () => ({ useSignOut: () => ({ requestSignOut: vi.fn() }) }));
vi.mock('@/composables/useTheme', () => ({
  useTheme: () => ({
    themeMode: ref('dark'),
    isLightTheme: ref(false),
    setThemeMode: vi.fn(),
  }),
}));
vi.mock('vue-i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}));
const mountPanel = async (loggedIn: boolean) => {
  const { default: AppBarPreferences } = await import('@/shell/AppBarPreferences.vue');
  return mount(AppBarPreferences, {
    props: { loggedIn, open: true, onCloseAutoFocus: () => undefined },
    global: {
      stubs: {
        AppBarLocalePicker: { template: '<div data-testid="locale-picker" />' },
        AppBarPreferencesTrigger: true,
        AppBarThemePicker: { template: '<div data-testid="theme-picker" />' },
        UButton: {
          props: ['to', 'icon'],
          template: '<a :href="to" :data-icon="icon"><slot /></a>',
        },
        UIcon: true,
        UPopover: { template: '<div><slot name="content" /></div>' },
      },
    },
  });
};
describe('AppBarPreferences (fork)', () => {
  beforeEach(() => mockStartHandoff.mockClear());
  it.each([true, false])('never renders the theme picker (logged in: %s)', async (loggedIn) => {
    const wrapper = await mountPanel(loggedIn);
    expect(wrapper.find('[data-testid="theme-picker"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="locale-picker"]').exists()).toBe(true);
  });
  it('links the guest sign-in to the handoff URL and starts the handoff on click', async () => {
    const wrapper = await mountPanel(false);
    const link = wrapper.get('a[data-icon="i-lucide-log-in"]');
    expect(link.attributes('href')).toBe(HANDOFF_URL);
    expect(link.attributes('href')).not.toBe('/login');
    await link.trigger('click');
    expect(mockStartHandoff).toHaveBeenCalledTimes(1);
  });
  it('offers no API-token shortcut, because the settings API tab is not part of this instance', async () => {
    const wrapper = await mountPanel(true);
    expect(wrapper.html()).not.toContain('/settings#api');
  });
});

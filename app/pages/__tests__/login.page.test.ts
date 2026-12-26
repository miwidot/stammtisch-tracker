// @vitest-environment happy-dom
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage from '@/pages/login.vue';
const { startHandoff, supabaseMock } = vi.hoisted(() => ({
  startHandoff: vi.fn(),
  supabaseMock: {
    isOfflineMode: false,
    client: { auth: { signInWithOAuth: vi.fn() } },
  },
}));
mockNuxtImport('useNuxtApp', () => () => ({ $supabase: supabaseMock }));
mockNuxtImport('useTrackerHandoff', () => () => ({ startHandoff }));
mockNuxtImport('useLegalLinks', () => () => ({ privacyUrl: '/privacy', termsUrl: '/terms' }));
mockNuxtImport('useI18n', () => () => ({ t: (key: string) => key }));
// Fork: the only sign-in is the handoff from the Stammtisch account (FORK.md 3.1). Upstream's OAuth
// provider buttons, their "last used" badge and the preview test account are not offered.
describe('login page (fork: Stammtisch handoff)', () => {
  const mountPage = () =>
    mount(LoginPage, {
      global: {
        mocks: { $t: (key: string) => key },
        stubs: {
          UButton: {
            props: ['disabled', 'to'],
            emits: ['click'],
            template:
              '<button :disabled="disabled" :data-to="to" @click="$emit(\'click\')"><slot /></button>',
          },
          UCard: {
            template: '<section><slot name="header" /><slot /><slot name="footer" /></section>',
          },
          UIcon: true,
        },
      },
    });
  const signInButtons = () =>
    mountPage()
      .findAll('button')
      .filter((button) => !button.attributes('data-to'));
  beforeEach(() => {
    vi.clearAllMocks();
    supabaseMock.isOfflineMode = false;
  });
  it('offers exactly one sign-in button, which starts the handoff and no OAuth flow', async () => {
    const buttons = signInButtons();
    expect(buttons).toHaveLength(1);
    await buttons[0]!.trigger('click');
    expect(startHandoff).toHaveBeenCalledTimes(1);
    expect(supabaseMock.client.auth.signInWithOAuth).not.toHaveBeenCalled();
    expect(mountPage().text()).not.toMatch(
      /continue_(twitch|discord|google|github)|preview_account/
    );
  });
  it('disables sign-in in offline mode', async () => {
    supabaseMock.isOfflineMode = true;
    const button = signInButtons()[0]!;
    expect(button.attributes('disabled')).toBeDefined();
    await button.trigger('click');
    expect(startHandoff).not.toHaveBeenCalled();
  });
});

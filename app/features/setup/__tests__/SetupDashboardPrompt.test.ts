// @vitest-environment happy-dom
// Fork (FORK.md 3.19): the dashboard prompt is for signed-in accounts and must not judge
// "no progress" before that account's cloud state has loaded.
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, reactive } from 'vue';
import SetupDashboardPrompt from '@/features/setup/SetupDashboardPrompt.vue';
import { setupCheckpointKey } from '@/features/setup/useSetupCheckpoint';
import { progressLoadedFromAccount } from '@/stores/tarkov/metadataStoreBridge';
const user = reactive({ id: null as string | null, loggedIn: false });
const tarkovState = reactive({
  pvp: { taskCompletions: {} as Record<string, unknown> },
  pve: {},
  seasonal: {},
});
mockNuxtImport('useNuxtApp', () => () => ({ $supabase: { user } }));
vi.mock('@/stores/useTarkov', () => ({ useTarkovStore: () => ({ $state: tarkovState }) }));
const withProgress = () => {
  tarkovState.pvp.taskCompletions = { 'task-1': { complete: true, timestamp: 1 } };
};
const mountPrompt = async () => {
  const wrapper = mount(SetupDashboardPrompt, {
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        UIcon: true,
        UBadge: { template: '<span data-testid="badge"><slot /></span>' },
        UButton: {
          props: ['to'],
          template: '<a :href="to" @click="$emit(\'click\')"><slot /></a>',
        },
      },
    },
  });
  await flushPromises();
  return wrapper;
};
const prompt = (wrapper: Awaited<ReturnType<typeof mountPrompt>>) =>
  wrapper.find('[data-testid="setup-dashboard-prompt"]');
const signIn = (id: string) => Object.assign(user, { id, loggedIn: true });
describe('SetupDashboardPrompt (fork)', () => {
  beforeEach(() => {
    localStorage.clear();
    Object.assign(user, { id: null, loggedIn: false });
    tarkovState.pvp.taskCompletions = {};
    progressLoadedFromAccount.value = false;
  });
  it('welcomes a new account without progress once its cloud state has loaded', async () => {
    signIn('new-user');
    progressLoadedFromAccount.value = true;
    const wrapper = await mountPrompt();
    expect(prompt(wrapper).exists()).toBe(true);
    expect(wrapper.text()).toContain('setup.dashboard_welcome_title');
    expect(wrapper.get('a[href="/setup"]').text()).toBe('setup.dashboard_cta');
  });
  it('shows nothing before the cloud state loaded, then decides on the loaded state', async () => {
    signIn('existing-user');
    const wrapper = await mountPrompt();
    // Local state is still empty here; judging now would flash the prompt at a user with progress.
    expect(prompt(wrapper).exists()).toBe(false);
    withProgress();
    progressLoadedFromAccount.value = true;
    await nextTick();
    expect(prompt(wrapper).exists()).toBe(false);
  });
  it('stays hidden for an account that already has tracked progress', async () => {
    signIn('existing-user');
    withProgress();
    progressLoadedFromAccount.value = true;
    expect(await prompt(await mountPrompt()).exists()).toBe(false);
  });
  it('stays hidden for a dismissed prompt and for a finished setup', async () => {
    signIn('dismissed-user');
    progressLoadedFromAccount.value = true;
    localStorage.setItem(
      setupCheckpointKey('dismissed-user'),
      JSON.stringify({
        path: 'import',
        step: 'start',
        outcomes: {},
        tarkovDevImportedModes: [],
        dismissed: true,
      })
    );
    expect(prompt(await mountPrompt()).exists()).toBe(false);
    signIn('done-user');
    localStorage.setItem(
      setupCheckpointKey('done-user'),
      JSON.stringify({
        path: 'import',
        step: 'done',
        outcomes: {},
        tarkovDevImportedModes: [],
        completedAt: 1,
      })
    );
    expect(prompt(await mountPrompt()).exists()).toBe(false);
  });
  it('offers to resume a half-finished setup, even for an account with some progress', async () => {
    signIn('half-user');
    withProgress();
    progressLoadedFromAccount.value = true;
    localStorage.setItem(
      setupCheckpointKey('half-user'),
      JSON.stringify({ path: 'manual', step: 'profile', outcomes: {}, tarkovDevImportedModes: [] })
    );
    const wrapper = await mountPrompt();
    expect(prompt(wrapper).exists()).toBe(true);
    expect(wrapper.text()).toContain('setup.dashboard_resume_title');
    expect(wrapper.get('a[href="/setup"]').text()).toBe('setup.resume');
    expect(wrapper.get('[data-testid="badge"]').text()).toBe('setup.step_counter');
  });
  it('never shows the prompt without a session, whatever the checkpoint or progress says', async () => {
    progressLoadedFromAccount.value = true;
    localStorage.setItem(
      'tarkovtracker-setup-v2:guest',
      JSON.stringify({ path: 'manual', step: 'profile', outcomes: {}, tarkovDevImportedModes: [] })
    );
    expect(prompt(await mountPrompt()).exists()).toBe(false);
  });
  it("does not show one account's half-finished checkpoint to another account, nor after logout", async () => {
    signIn('account-a');
    progressLoadedFromAccount.value = true;
    localStorage.setItem(
      setupCheckpointKey('account-a'),
      JSON.stringify({ path: 'manual', step: 'profile', outcomes: {}, tarkovDevImportedModes: [] })
    );
    const wrapper = await mountPrompt();
    expect(wrapper.text()).toContain('setup.dashboard_resume_title');
    Object.assign(user, { id: null, loggedIn: false });
    await nextTick();
    expect(prompt(wrapper).exists()).toBe(false);
    signIn('account-b');
    await nextTick();
    expect(prompt(wrapper).exists()).toBe(true);
    expect(wrapper.text()).toContain('setup.dashboard_welcome_title');
    expect(wrapper.text()).not.toContain('setup.dashboard_resume_title');
  });
  it('reads the cloud-loaded signal from the real session bridge', async () => {
    const { markProgressMetadataHydrated, resetProgressMetadataHydration } =
      await import('@/stores/tarkov/metadataStoreBridge');
    expect(progressLoadedFromAccount.value).toBe(false);
    markProgressMetadataHydrated();
    expect(progressLoadedFromAccount.value).toBe(true);
    resetProgressMetadataHydration();
    expect(progressLoadedFromAccount.value).toBe(false);
  });
});

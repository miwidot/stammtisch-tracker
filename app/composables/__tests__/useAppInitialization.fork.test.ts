// @vitest-environment happy-dom
// Fork (FORK.md 3.19): with SUPPORTER_UI_ENABLED=false a signed-in account never triggers the
// supporters query or the realtime subscription, while sync and the rest of startup still run.
import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, reactive, ref } from 'vue';
import { useAppInitialization } from '@/composables/useAppInitialization';
vi.mock('@/utils/forkConfig', () => ({ SUPPORTER_UI_ENABLED: false }));
const mockInitializeProgressAuthority = vi.hoisted(() => vi.fn(async (..._args: unknown[]) => {}));
vi.mock('@/stores/tarkov/progressAuthority', async () => {
  const { createProgressPolicyAuthority } = await import('#tests/test-helpers/progressAuthority');
  return {
    ...createProgressPolicyAuthority(),
    initializeProgressAuthority: mockInitializeProgressAuthority,
  };
});
const localeRef = ref('en');
const setLocale = vi.fn(async (value: string) => {
  localeRef.value = value;
});
const mockPreferencesStore = reactive({
  localeOverride: 'de' as string | null,
});
const mockMetadataStore = reactive({
  fetchAllData: vi.fn(async () => {}),
  hasInitialized: true,
  languageCode: 'en',
  updateLanguageAndGameMode: vi.fn((localeOverride?: string) => {
    if (localeOverride) {
      mockMetadataStore.languageCode = localeOverride === 'uk' ? 'en' : localeOverride;
    }
  }),
});
const mockShowLoadFailed = vi.fn();
const mockSupabaseUser = reactive({
  loggedIn: false,
  id: null as string | null,
});
const mockSupabase = {
  user: mockSupabaseUser,
  client: { auth: { getSession: vi.fn() } },
};
const mockSupporter = { fetchStatus: vi.fn(), subscribe: vi.fn(), reset: vi.fn() };
vi.mock('@/composables/useSupporter', () => ({ useSupporter: () => mockSupporter }));
const mockInitializeTarkovSync = vi.fn(async () => {});
const mockSettlePendingProgressHandoffs = vi.fn(async () => {});
const mockHasPendingProgressHandoff = vi.fn(() => false);
const mockResetTarkovStoreForSessionTransition = vi.fn();
const mockResetTarkovSync = vi.fn();
const mockPreserveUnsavedSessionProgress = vi.fn();
const mockMayHoldUnsyncedProgress = vi.fn((_userId: string) => true);
const mockMigrateDataIfNeeded = vi.fn(async () => {});
const mockProgressState = reactive({
  pvp: { level: 1 },
  pve: {},
  seasonal: {},
  currentGameMode: 'pvp',
});
const mockActivityLogResetForSession = vi.fn();
const mockActivityLogMigrateLegacyManualEntries = vi.fn();
vi.mock('vue-i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-i18n')>()),
  useI18n: () => ({
    availableLocales: ['en', 'de', 'fr'],
    locale: localeRef,
    setLocale,
  }),
}));
vi.mock('@/stores/useEftLogLiveSyncStore', () => ({
  useEftLogLiveSyncStore: () => ({
    suspendForSessionChange: vi.fn(),
    rehydrateForSession: vi.fn(async () => {}),
  }),
}));
vi.mock('@/utils/logger', () => ({
  logger: {
    debug: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
  },
}));
vi.mock('@/stores/usePreferences', () => ({
  usePreferencesStore: () => mockPreferencesStore,
}));
vi.mock('@/stores/useMetadata', () => ({
  useMetadataStore: () => mockMetadataStore,
}));
vi.mock('@/stores/useActivityLogStore', () => ({
  useActivityLogStore: () => ({
    resetForSession: mockActivityLogResetForSession,
    migrateLegacyManualEntries: mockActivityLogMigrateLegacyManualEntries,
  }),
}));
vi.mock('@/composables/useToastI18n', () => ({
  useToastI18n: () => ({
    showLoadFailed: mockShowLoadFailed,
  }),
}));
vi.mock('@/stores/useTarkov', () => ({
  initializeTarkovSync: () => mockInitializeTarkovSync(),
  hasPendingProgressHandoff: () => mockHasPendingProgressHandoff(),
  settlePendingProgressHandoffs: () => mockSettlePendingProgressHandoffs(),
  mayHoldUnsyncedProgress: (userId: string) => mockMayHoldUnsyncedProgress(userId),
  preserveUnsavedSessionProgress: (...args: unknown[]) =>
    mockPreserveUnsavedSessionProgress(...args),
  resetTarkovStoreForSessionTransition: (...args: unknown[]) =>
    mockResetTarkovStoreForSessionTransition(...args),
  resetTarkovSync: (...args: unknown[]) => mockResetTarkovSync(...args),
  useTarkovStore: () => ({
    $state: mockProgressState,
    migrateDataIfNeeded: () => mockMigrateDataIfNeeded(),
  }),
}));
mockNuxtImport('useNuxtApp', () => () => ({
  $supabase: mockSupabase,
}));
const mountWithComposable = async () => {
  const Component = defineComponent({
    setup() {
      useAppInitialization();
      return () => h('div');
    },
  });
  return mount(Component);
};
describe('useAppInitialization without supporter UI (fork)', () => {
  beforeEach(() => {
    mockSupabase.client.auth.getSession.mockReset().mockResolvedValue({ data: { session: null } });
    mockSupporter.fetchStatus.mockReset().mockResolvedValue(true);
    mockSupporter.subscribe.mockReset().mockResolvedValue(true);
    mockInitializeProgressAuthority.mockReset().mockResolvedValue(undefined);
    mockInitializeTarkovSync.mockClear();
    mockInitializeTarkovSync.mockResolvedValue(undefined);
    mockHasPendingProgressHandoff.mockReset().mockReturnValue(false);
    mockSettlePendingProgressHandoffs.mockReset().mockResolvedValue(undefined);
    mockResetTarkovStoreForSessionTransition.mockReset().mockResolvedValue(undefined);
    mockMigrateDataIfNeeded.mockResolvedValue(undefined);
    mockMayHoldUnsyncedProgress.mockReturnValue(true);
    mockSupabaseUser.loggedIn = false;
    mockSupabaseUser.id = null;
  });
  it('syncs progress for a signed-in account but never loads supporter status', async () => {
    const wrapper = await mountWithComposable();
    await flushPromises();
    mockSupabaseUser.loggedIn = true;
    mockSupabaseUser.id = 'account-1';
    await flushPromises();
    expect(mockInitializeTarkovSync).toHaveBeenCalledOnce();
    expect(mockSupporter.subscribe).not.toHaveBeenCalled();
    expect(mockSupporter.fetchStatus).not.toHaveBeenCalled();
    wrapper.unmount();
  });
});

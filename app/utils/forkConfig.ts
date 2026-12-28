/**
 * Fork-only feature flags — behavior that upstream TarkovTracker does not have an opinion on,
 * kept in one dedicated module per flag family so it can be intercepted by a single global
 * Vitest mock (see `tests/fork-test-setup.ts`). Upstream's own tests for a gated feature keep
 * exercising their original, unmodified behavior against the mocked (enabled) value; dedicated
 * fork tests override that mock to exercise this fork's actual (disabled) behavior. Do not
 * inline these flags into the files they gate — the mock interception only works while the flag
 * lives in its own importable module.
 */
/**
 * Fork decision: the light theme (upstream issue #102) is intentionally unreachable. Dark is
 * the Stammtisch design; this repo does not offer a light appearance to users. Flip this back
 * to `true` to fully restore upstream's light-theme behavior (normalization, boot script, and
 * the toggle controls in AppBar/AppearanceCard all key off this flag).
 */
export const LIGHT_THEME_ENABLED = false;
/**
 * Fork decision: the top-bar "..." overflow button is hidden on every breakpoint. Upstream uses
 * it to collect theme toggle (n/a here), help, activity log and language switcher when the bar
 * is too narrow for them, so below the wide-bar thresholds those entries are not reachable from
 * the bar. Flip back to `true` to restore upstream's behavior.
 */
export const OVERFLOW_MENU_ENABLED = false;
/**
 * Fork decision: the "Streamer-Modus" (privacy mode) row in the settings "App-Einstellungen" card
 * is hidden. While `false` the preference is also neutralised: `getStreamerMode` resolves to
 * `false`, the sync payload sends `streamer_mode: false`, and a previously stored `true` is
 * cleared on login (see `clearHiddenStreamerMode`). The streamer overlay routes are unaffected.
 * Flip back to `true` to restore upstream's behavior.
 */
export const STREAMER_MODE_PREFERENCE_ENABLED = false;
/**
 * Fork decision: the "antifandom.com verwenden" row is hidden. While `false`,
 * `getWikiUseAntifandom` resolves to upstream's default (`false`), so wiki links keep their
 * original fandom.com host. Flip back to `true` to restore upstream's behavior.
 */
export const ANTIFANDOM_PREFERENCE_ENABLED = false;
/**
 * Fork decision: no supporter badges or payment UI. While `false`, the profile API never looks
 * up a supporter badge (so no `supporterBadge` ever reaches a client, whatever a database row
 * says), the settings "show my supporter badge" switch and the badge on the own profile are not
 * rendered. `/supporter` and `/api/stripe/*` are 404 independently of this flag. Flip back to
 * `true` to restore upstream's behavior (also apply migration 20261123095052's consumers).
 */
export const SUPPORTER_UI_ENABLED = false;
/**
 * Fork decision: no per-token API request activity panel. While `false`, the activity buttons
 * and panels in the API token cards are not rendered and `useApiTokenActivity` never calls the
 * activity RPC (that RPC and its collector table come from migration 20261121121946, which this
 * fork does not apply, see RUNBOOK 7d). Flip back to `true` only
 * together with applying that migration.
 */
export const API_ACTIVITY_ENABLED = false;
/**
 * Fork decision: a claimed profile handle cannot be changed (owner has not decided yet).
 * While `false`, `useOwnProfileHandle().save` refuses to rename without any request, the
 * settings "change" button is not rendered, and the fork migration
 * `20261130090000_fork_disable_profile_handle_renames.sql` removes the UPDATE grant and policy
 * that upstream's `20261121122524` adds. Claiming a first handle is unaffected. Flip back to
 * `true` only after dropping that fork migration's effect (re-grant + policy).
 */
export const PROFILE_HANDLE_RENAME_ENABLED = false;
/**
 * Fork decision: no leaderboards. Upstream reads them from its own data service, which this
 * instance neither has nor may call. While `false`, the leaderboard base URL is empty (no
 * navigation entry, no request, no CSP origin), `/leaderboards` answers 404 and is not
 * prerendered. Flip back to `true` only with an own leaderboard service.
 */
export const LEADERBOARDS_ENABLED = false;
/**
 * Fork decision: no "Cloud sync" label in the top bar. Players read it as a separate product that
 * we do not offer. Display only: while `false`, signed-in users see no idle label, but progress is
 * still saved to their account and pending or failed saves still show their own indicator. The
 * signed-out "local only" hint is unaffected. Flip back to `true` to restore upstream's behavior.
 */
export const CLOUD_SYNC_LABEL_ENABLED = false;

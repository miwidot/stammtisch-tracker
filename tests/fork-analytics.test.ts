// @vitest-environment happy-dom
// Fork (FORK.md 3.11/3.19): no outbound client analytics. Google Analytics and Clarity need all of
// (1) a configured id, (2) the upstream production hostname, (3) a CSP that allows the script
// host. This instance has none of the three. Event helpers (including the two Supporter events of
// upstream 6b2f9d71) are no-ops without a loaded tracker, and the Supporter menu is not mounted.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isAnalyticsConfigured } from '@/composables/useAnalyticsConsent';
import { useAnalyticsEvents } from '@/composables/useAnalyticsEvents';
import { buildAppContentSecurityPolicy } from '@/utils/csp';
import { shouldEnableAnalyticsIntegrations } from '@/utils/runtimeConfig';
const root = join(import.meta.dirname, '..');
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
const OUR_HOSTS = [
  'https://tracker.tarkov-stammtisch.de',
  'https://trackerdev.tarkov-stammtisch.de',
  'http://127.0.0.1:3101',
];
describe('analytics gating', () => {
  it.each(OUR_HOSTS)('is off for %s even in a production build', (appUrl) => {
    const hostname = new URL(appUrl).hostname;
    expect(shouldEnableAnalyticsIntegrations({ appUrl, hostname, isProduction: true })).toBe(false);
    expect(
      isAnalyticsConfigured({
        appUrl,
        googleAnalyticsMeasurementId: 'G-ABCDEFGHIJ',
        microsoftClarityProjectId: 'abcdefghij',
      } as never)
    ).toBe(false);
  });
  it('only ever turns on for the upstream hostname, which this instance never uses', () => {
    expect(
      shouldEnableAnalyticsIntegrations({ hostname: 'tarkovtracker.org', isProduction: true })
    ).toBe(true);
    expect(
      shouldEnableAnalyticsIntegrations({ hostname: 'tarkov-stammtisch.de', isProduction: true })
    ).toBe(false);
  });
  it('takes both ids from the environment only, and only in a production build, with no default', () => {
    const config = readFileSync(join(root, 'nuxt.config.ts'), 'utf8');
    expect(config).toContain("process.env.GA_MEASUREMENT_ID || ''");
    expect(config).toContain("process.env.CLARITY_PROJECT_ID || ''");
    expect(config).not.toMatch(/G-[A-Z0-9]{10}/);
    expect(readFileSync(join(root, 'RUNBOOK.md'), 'utf8')).not.toMatch(
      /GA_MEASUREMENT_ID|CLARITY_PROJECT_ID/
    );
  });
  it('never allows an analytics host in the Content-Security-Policy', () => {
    const policy = buildAppContentSecurityPolicy({
      supabaseUrl: 'https://tracker.tarkov-stammtisch.de',
    } as never);
    for (const host of [
      'googletagmanager.com',
      'google-analytics.com',
      'analytics.google.com',
      'clarity.ms',
      'cloudflareinsights.com',
      'challenges.cloudflare.com',
    ]) {
      expect(policy).not.toContain(host);
    }
  });
});
describe('analytics events', () => {
  afterEach(() => {
    delete (window as { gtag?: unknown }).gtag;
    delete (window as { clarity?: unknown }).clarity;
    delete (window as { __ttGoogleAnalyticsReady?: boolean }).__ttGoogleAnalyticsReady;
    delete (window as { __ttMicrosoftClarityReady?: boolean }).__ttMicrosoftClarityReady;
  });
  it('sends nothing while no tracker script was loaded, for the Supporter events too', () => {
    const { trackEvent } = useAnalyticsEvents();
    expect(() => {
      trackEvent('app_bar_supporter_open', { audience: 'guest' });
      trackEvent('app_bar_supporter_cta_click', { audience: 'guest' });
    }).not.toThrow();
  });
  it('forwards an event only after a plugin marked its tracker ready', () => {
    const gtag = vi.fn();
    const clarity = vi.fn();
    Object.assign(window, { gtag, clarity });
    window.__ttGoogleAnalyticsReady = false;
    window.__ttMicrosoftClarityReady = false;
    useAnalyticsEvents().trackEvent('app_bar_supporter_open', { audience: 'guest' });
    expect(gtag).not.toHaveBeenCalled();
    expect(clarity).not.toHaveBeenCalled();
    window.__ttGoogleAnalyticsReady = true;
    useAnalyticsEvents().trackEvent('app_bar_supporter_open', { audience: 'guest' });
    expect(gtag).toHaveBeenCalledOnce();
  });
});
describe('Supporter menu', () => {
  it('is not part of the app bar or of any other mounted component, so its two events cannot fire', () => {
    const importers = walk(join(root, 'app'))
      .filter((file) => /\.(vue|ts)$/.test(file) && !/__tests__/.test(file))
      .filter((file) => readFileSync(file, 'utf8').includes('AppBarSupporter'))
      .map((file) => relative(root, file));
    expect(importers).toEqual([]);
    const events = walk(join(root, 'app'))
      .filter((file) => /\.(vue|ts)$/.test(file) && !/__tests__/.test(file))
      .filter((file) => readFileSync(file, 'utf8').includes('app_bar_supporter_'))
      .map((file) => relative(root, file));
    expect(events).toEqual(['app/shell/AppBarSupporter.vue']);
  });
});

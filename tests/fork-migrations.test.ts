// Guards the migration apply-list of the upstream sync (supabase/fork-migration-plan.json,
// RUNBOOK 7d): every migration is classified, skipped objects have no runtime caller, and the
// statements the partial entry omits are still the ones the file contains.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ACTIVE_SEASON } from '@/utils/constants';
const root = join(import.meta.dirname, '..');
const plan = JSON.parse(readFileSync(join(root, 'supabase/fork-migration-plan.json'), 'utf8')) as {
  classifiedAfter: string;
  apply: Record<string, string>;
  partial: Record<string, { omit: string[] }>;
  optional: Record<string, string>;
  skip: Record<string, string>;
  fork: Record<string, string>;
  skippedObjects: string[];
  allowedReferences: string[];
};
const migrationDir = join(root, 'supabase/migrations');
const migrations = readdirSync(migrationDir).filter((name) => name.endsWith('.sql'));
const versionOf = (name: string) => name.split('_')[0]!;
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name === 'node_modules' || name === '.nuxt' || name === '.output') return [];
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
describe('fork migration plan', () => {
  const classified = new Set([
    ...Object.keys(plan.apply),
    ...Object.keys(plan.partial),
    ...Object.keys(plan.optional),
    ...Object.keys(plan.skip),
  ]);
  it('classifies every upstream migration newer than the last reviewed one, exactly once', () => {
    const unclassified = migrations
      .filter((name) => !name.includes('_fork_'))
      .map(versionOf)
      .filter((version) => version > plan.classifiedAfter && !classified.has(version));
    expect(unclassified).toEqual([]);
    const all = [
      ...Object.keys(plan.apply),
      ...Object.keys(plan.partial),
      ...Object.keys(plan.optional),
      ...Object.keys(plan.skip),
    ];
    expect(new Set(all).size).toBe(all.length);
    for (const version of all) {
      expect(
        migrations.some((name) => versionOf(name) === version),
        `${version} has no migration file`
      ).toBe(true);
    }
  });
  it('lists every fork migration of this sync and keeps the handle migration shape', () => {
    const forkFiles = migrations
      .filter((name) => name.includes('_fork_') && versionOf(name) > plan.classifiedAfter)
      .map(versionOf)
      .filter((version) => version > '20261121150000');
    expect(forkFiles.sort()).toEqual(Object.keys(plan.fork).sort());
    const sql = readFileSync(
      join(
        migrationDir,
        migrations.find((name) => name.startsWith('20261130090000'))!
      ),
      'utf8'
    ).toLowerCase();
    expect(sql).toContain('revoke update (handle) on public.profile_handles from authenticated');
    expect(sql).toContain('drop policy if exists "rename own profile handle"');
    expect(sql).toContain('not valid');
    expect(sql).not.toContain('revoke insert');
  });
  it('keeps the skipped migrations (telemetry, audit retention, account deletion, payments, gateway) skipped and unclassified elsewhere', () => {
    for (const version of Object.keys(plan.skip)) {
      expect(plan.apply[version]).toBeUndefined();
      expect(plan.optional[version]).toBeUndefined();
    }
    expect(Object.keys(plan.skip).sort()).toEqual([
      '20261121121946',
      '20261127171744',
      '20261128225316',
      '20261129000744',
      '20261204015030',
      '20261204020017',
      '20261214005209',
      '20261217093000',
      '20261219054000',
      '20261220001000',
      '20261220020000',
      '20261221193000',
      '20261221210000',
    ]);
  });
  it('ends with a fork migration that unschedules the inactive account cleanup again', () => {
    const file = migrations.find((name) => name.startsWith('20261226120000_fork_'))!;
    const sql = readFileSync(join(migrationDir, file), 'utf8');
    expect(sql).toContain("cron.unschedule('inactive-account-cleanup')");
    // A later upstream file must not sort after it and schedule the job again.
    const later = migrations.filter((name) => name > file && !name.includes('_fork_'));
    for (const name of later) {
      expect(readFileSync(join(migrationDir, name), 'utf8')).not.toContain(
        'inactive-account-cleanup'
      );
    }
  });
  it('has no runtime caller of an object that a skipped migration would create', () => {
    const scanned = ['app', 'supabase/functions', 'workers', 'scripts']
      .flatMap((dir) => walk(join(root, dir)))
      .filter((file) => /\.(ts|vue|mjs|js)$/.test(file))
      .filter((file) => !/__tests__|\.test\.|\.spec\./.test(file))
      .filter((file) => !file.includes('database.types.ts'));
    const hits = scanned.flatMap((file) => {
      const text = readFileSync(file, 'utf8');
      return plan.skippedObjects
        .filter((object) => text.includes(object))
        .map((object) => `${relative(root, file)}: ${object}`);
    });
    const unexpected = hits.filter(
      (hit) => !plan.allowedReferences.some((allowed) => hit.startsWith(`${allowed}:`))
    );
    expect(unexpected).toEqual([]);
  });
  // Every other allowed caller is unreachable here: the /api/stripe and season pass admin routes
  // answer 404 (fork-closed-surfaces), useSupporter is gated (useSupporter.fork.test.ts), the
  // two Edge Functions are not deployed and the script is an upstream CI check.
  it('lets the API activity caller run only behind its flag', () => {
    const source = readFileSync(join(root, 'app/features/settings/useApiTokenActivity.ts'), 'utf8');
    const flag = source.indexOf('if (!API_ACTIVITY_ENABLED) return null;');
    expect(flag).toBeGreaterThan(-1);
    expect(source.indexOf('.rpc(')).toBeGreaterThan(flag);
  });
  it('omits exactly the statements that would open handle renames, and they are what the file holds', () => {
    const [version, entry] = Object.entries(plan.partial)[0]!;
    const file = migrations.find((name) => versionOf(name) === version)!;
    const sql = readFileSync(join(migrationDir, file), 'utf8').toLowerCase();
    expect(entry.omit).toHaveLength(2);
    for (const statement of entry.omit) expect(sql).toContain(statement.toLowerCase());
    // Nothing else in the file touches grants or policies.
    expect(sql.match(/\bgrant\b/g)).toHaveLength(1);
    expect(sql.match(/\bcreate policy\b/g)).toHaveLength(1);
  });
  it('documents the omitted statements and every decision in the RUNBOOK', () => {
    const runbook = readFileSync(join(root, 'RUNBOOK.md'), 'utf8');
    for (const version of [...classified, ...Object.keys(plan.fork)]) {
      expect(runbook, version).toContain(version);
    }
    for (const statement of Object.values(plan.partial).flatMap((entry) => entry.omit)) {
      expect(runbook).toContain(statement);
    }
  });
  it('applies the Season 2 end and keeps it in step with the app', () => {
    const file = migrations.find((name) => versionOf(name) === '20261226204500')!;
    expect(plan.apply).toHaveProperty('20261226204500');
    const sql = readFileSync(join(migrationDir, file), 'utf8');
    const end = /SELECT TIMESTAMPTZ '([^']+)\+00';/.exec(sql)?.[1];
    expect(new Date(`${end?.replace(' ', 'T')}Z`).toISOString()).toBe(ACTIVE_SEASON.endsAt);
  });
});

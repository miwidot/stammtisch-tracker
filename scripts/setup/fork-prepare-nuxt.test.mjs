// @vitest-environment node
// Servers install with NODE_ENV=production; the postinstall must still prepare Nuxt in development.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const execFileSync = vi.hoisted(() => vi.fn());
vi.mock('node:child_process', async (original) => ({
  ...(await original()),
  execFileSync,
}));
const run = () => import('./prepare-nuxt.mjs');
describe('fork postinstall', () => {
  beforeEach(() => {
    vi.resetModules();
    execFileSync.mockReset();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('TARKOVTRACKER_SKIP_NUXT_PREPARE', '');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  it('runs nuxt prepare in development mode on a production server', async () => {
    await run();
    const [, args, options] = execFileSync.mock.calls[0];
    expect(args.slice(1)).toEqual(['prepare']);
    expect(options.env.NODE_ENV).toBe('development');
  });
  it('fails the install when prepare fails', async () => {
    execFileSync.mockImplementation(() => {
      throw new Error('prepare failed');
    });
    await expect(run()).rejects.toThrow('prepare failed');
  });
  it('does nothing when CI opts out', async () => {
    vi.stubEnv('TARKOVTRACKER_SKIP_NUXT_PREPARE', 'true');
    await run();
    expect(execFileSync).not.toHaveBeenCalled();
  });
});

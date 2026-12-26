// Fork: the Node build has to send these itself (public/_headers is Cloudflare Pages only).
// Nuxt does not hand the route rules to the test environment, so this reads the config.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
const config = readFileSync('nuxt.config.ts', 'utf-8');
describe('service worker and manifest caching on the Node server', () => {
  it.each([
    ['/sw.js', 'no-cache, no-store, must-revalidate'],
    ['/manifest.webmanifest', 'no-cache'],
  ])('has a route rule for %s', (path, value) => {
    const escaped = path.replace(/[./]/g, '\\$&');
    expect(config).toMatch(
      new RegExp(`'${escaped}':\\s*\\{\\s*headers:\\s*\\{\\s*'cache-control':\\s*'${value}'`)
    );
  });
});

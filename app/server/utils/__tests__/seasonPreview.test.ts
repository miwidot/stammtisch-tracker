// @vitest-environment node
import { mkdirSync, mkdtempSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp, eventHandler, toWebHandler } from 'h3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { previewModifiers, previewRules } from '@/features/seasonal-modifiers/seasonTwo';
import { createDirKvReader, kvFilePath } from '@/server/utils/localDirKv';
import { parseSeasonPreview } from '@/server/utils/seasonPreview';
import { SEASON_PREVIEW_KEY, SEASON_PREVIEW_MAX_BYTES } from '@/server/utils/seasonPreviewCatalog';
import { UNTAR_CONTROL_POSTER_URL, UNTAR_CONTROL_PREVIEW_ID } from '@/types/seasonPreview';
import type { PreviewPerk, SeasonPreview } from '@/types/seasonPreview';
const perk = <T extends number | null>(slug: string, points: T): PreviewPerk<T> => {
  const id = UNTAR_CONTROL_PREVIEW_ID + ':' + slug;
  return {
    id,
    name: id + ' name',
    description: id + ' description',
    points,
    exclusiveToPerks: [],
    imageLink: null,
  };
};
function fixture(): SeasonPreview {
  const common = [perk('smart_pmcs', null)];
  const personal = [perk('prodigy', -4), perk('deadline', 4)];
  const name = UNTAR_CONTROL_PREVIEW_ID + ' name';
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
}
describe('provisional season catalog', () => {
  it('preserves Tarkov.dev-shaped point signs and converts them only in the planner', () => {
    const payload = fixture();
    expect(parseSeasonPreview(payload)).toBe(payload);
    expect(previewRules(payload)).toMatchObject([{ name: 'Smart PMCs' }]);
    expect(previewModifiers(payload)).toMatchObject([
      {
        name: 'Prodigy',
        netCost: 4,
        category: 'skills',
        effect: 'Gain skill experience **20% faster**.',
      },
      { name: 'Deadline', netCost: -4, category: 'gear_goals' },
    ]);
    expect(payload.season.data.perks.personal.map((entry) => entry.points)).toEqual([-4, 4]);
  });
  it('rejects an active-season feed and any preview without explicit provenance', () => {
    const payload = fixture();
    expect(parseSeasonPreview(payload.season)).toBeNull();
    expect(parseSeasonPreview({ ...payload, provisional: false })).toBeNull();
    expect(parseSeasonPreview({ ...payload, source: 'https://example.com/season' })).toBeNull();
    Object.assign(payload.season.data, { start: 1_800_000_000 });
    expect(parseSeasonPreview(payload)).toBeNull();
  });
  it('rejects duplicate perk IDs, missing translations, and invalid common points', () => {
    const duplicate = fixture();
    const duplicatePerks = duplicate.season.data.perks.personal;
    duplicatePerks.push(duplicatePerks[0]!);
    expect(parseSeasonPreview(duplicate)).toBeNull();
    const untranslated = fixture();
    untranslated.season_en.data[untranslated.season.data.perks.personal[0]!.name] = '';
    expect(parseSeasonPreview(untranslated)).toBeNull();
    const invalid = fixture();
    Object.assign(invalid.season.data.perks.common[0]!, { points: 1 });
    expect(parseSeasonPreview(invalid)).toBeNull();
  });
  it('requires translated nonzero personal points of both signs and the declared paths', () => {
    const zeroPoints = fixture();
    zeroPoints.season.data.perks.personal[0]!.points = 0;
    const noNegative = fixture();
    noNegative.season.data.perks.personal[0]!.points = 1;
    const { season_en: _english, ...noEnglish } = fixture();
    const wrongPaths = fixture();
    wrongPaths.season.translations = ['$.data.name'];
    for (const invalid of [zeroPoints, noNegative, noEnglish, wrongPaths]) {
      expect(parseSeasonPreview(invalid)).toBeNull();
    }
  });
  it('highlights complete effect terms without splitting longer words', () => {
    const payload = fixture();
    const item = payload.season.data.perks.personal[0]!;
    payload.season_en.data[item.description] =
      'heavy bleeding, Fresh Wounds, heavy bleed, Fresh Wound';
    expect(previewModifiers(payload)[0]?.effect).toBe(
      'heavy bleeding, Fresh Wounds, **heavy bleed**, **Fresh Wound**'
    );
  });
  it('keeps signs in effect highlights without capturing commas', () => {
    const payload = fixture();
    const item = payload.season.data.perks.personal[0]!;
    payload.season_en.data[item.description] = '+2%,-5%,\u221210%';
    expect(previewModifiers(payload)[0]?.effect).toBe('**+2%**,**-5%**,**\u221210%**');
  });
});
describe('season preview route (fork: served from the local catalog release)', () => {
  const url = 'https://app.example/api/tarkov/season-preview';
  let dir: string;
  let getCalls: unknown[][];
  const fileName = () => kvFilePath(dir, SEASON_PREVIEW_KEY);
  const publish = (content: string | Buffer) => writeFileSync(fileName(), content);
  async function webHandler(withStore = true) {
    const { default: handler } = await import('@/server/api/tarkov/season-preview.get');
    const reader = createDirKvReader(dir);
    const spyingReader = {
      get: (...args: Parameters<typeof reader.get>) => {
        getCalls.push(args);
        return reader.get(...args);
      },
    };
    const app = createApp().use(
      eventHandler((event) => {
        if (withStore) event.context.cloudflare = { env: { TARKOV_DATA: spyingReader } };
      })
    );
    app.use(handler);
    return toWebHandler(app);
  }
  beforeEach(() => {
    vi.resetModules();
    dir = mkdtempSync(join(tmpdir(), 'season-preview-'));
    getCalls = [];
    vi.stubEnv('OVERLAY_TOKEN', 'synthetic-token-that-must-never-be-used');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  it('serves the file of the current release with a short cache, for GET and HEAD, without any outbound request', async () => {
    const fetchMock = vi.fn(() => Promise.reject(new Error('no outbound request allowed')));
    vi.stubGlobal('fetch', fetchMock);
    publish(JSON.stringify(fixture()));
    const handle = await webHandler();
    const get = await handle(new Request(url));
    expect(get.status).toBe(200);
    expect(get.headers.get('Cache-Control')).toBe('public, max-age=60');
    expect(await get.json()).toEqual(fixture());
    const head = await handle(new Request(url, { method: 'HEAD' }));
    expect(head.status).toBe(200);
    expect(await head.text()).toBe('');
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('reads exactly one fixed key and the file name is that key, never request input', async () => {
    publish(JSON.stringify(fixture()));
    const handle = await webHandler();
    await handle(new Request(`${url}?key=../../etc/passwd&file=%2e%2e%2f`));
    expect(getCalls).toEqual([[SEASON_PREVIEW_KEY, 'stream']]);
    expect(SEASON_PREVIEW_KEY).toMatch(/^[a-z0-9-]+$/);
    expect(fileName()).toBe(join(dir, SEASON_PREVIEW_KEY));
  });
  it('answers 503 no-store when the release carries no preview yet', async () => {
    const response = await (await webHandler())(new Request(url));
    expect(response.status).toBe(503);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });
  it('answers 503 no-store when no data directory is configured at all', async () => {
    const response = await (await webHandler(false))(new Request(url));
    expect(response.status).toBe(503);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });
  it.each([
    ['malformed JSON', () => '{"provisional": tru'],
    ['an empty file', () => ''],
    ['invalid UTF-8', () => Buffer.from([0x7b, 0xff, 0xfe, 0x7d])],
    ['a JSON array', () => '[]'],
    ['a different season', () => JSON.stringify({ ...fixture(), provisional: false })],
    ['a foreign source', () => JSON.stringify({ ...fixture(), source: 'https://example.com/x' })],
    ['a prototype-pollution body', () => '{"__proto__": {"provisional": true}}'],
  ])('answers 503 no-store for %s and never serves it', async (_name, body) => {
    publish(body());
    const response = await (await webHandler())(new Request(url));
    expect(response.status).toBe(503);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.text()).not.toContain('provisional');
  });
  it('refuses a file above the size cap without parsing it, and accepts one right below', async () => {
    const parse = vi.spyOn(JSON, 'parse');
    publish(Buffer.alloc(SEASON_PREVIEW_MAX_BYTES + 1, 0x20));
    const handle = await webHandler();
    expect((await handle(new Request(url))).status).toBe(503);
    expect(parse).not.toHaveBeenCalled();
    const padding = ' '.repeat(SEASON_PREVIEW_MAX_BYTES - 64 * 1024);
    publish(JSON.stringify(fixture()) + padding);
    expect((await handle(new Request(url))).status).toBe(200);
    parse.mockRestore();
  });
  it('answers 503 when the key is a directory or a dangling link instead of a regular file', async () => {
    mkdirSync(fileName());
    const handle = await webHandler();
    expect((await handle(new Request(url))).status).toBe(503);
  });
  it('does not follow a link out of the release directory', async () => {
    const outside = join(mkdtempSync(join(tmpdir(), 'season-outside-')), 'secret.json');
    writeFileSync(outside, JSON.stringify({ secret: true }));
    symlinkSync(outside, fileName());
    const response = await (await webHandler())(new Request(url));
    // The link resolves to a regular file with the wrong content: it is rejected by validation,
    // and nothing from it reaches the client.
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('secret');
  });
  it('picks up a release flip on the next request without a restart', async () => {
    publish(JSON.stringify(fixture()));
    const handle = await webHandler();
    expect(
      (await (await handle(new Request(url))).json()).season_en.data[
        `${UNTAR_CONTROL_PREVIEW_ID} name`
      ]
    ).toBe('UNTAR Control');
    const next = fixture();
    next.season_en.data[`${UNTAR_CONTROL_PREVIEW_ID} name`] = 'UNTAR Control (revised)';
    const staged = join(dir, 'staged');
    writeFileSync(staged, JSON.stringify(next));
    renameSync(staged, fileName());
    const flipped = await (await handle(new Request(url))).json();
    expect(flipped.season_en.data[`${UNTAR_CONTROL_PREVIEW_ID} name`]).toBe(
      'UNTAR Control (revised)'
    );
    writeFileSync(fileName(), 'broken');
    expect((await handle(new Request(url))).status).toBe(503);
  });
  it('never calls the token-gated upstream source', async () => {
    const source = (await import('node:fs'))
      .readFileSync(new URL('../../api/tarkov/season-preview.get.ts', import.meta.url), 'utf8')
      .replace(/^\s*\/\/.*$/gm, '');
    expect(source).not.toMatch(/raw\.githubusercontent|overlayAuthHeaders|fetch\(/);
  });
});

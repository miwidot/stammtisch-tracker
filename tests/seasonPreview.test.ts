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
const textKey = (index: number, field: 'name' | 'description') =>
  fixture().season.data.perks.personal[index]![field];
function localized(overrides: Record<string, unknown> = {}) {
  const payload = fixture();
  const { personal, common } = payload.season.data.perks;
  const data = {
    [payload.season.data.name]: 'UNTAR Kontrolle',
    [common[0]!.name]: 'Schlaue PMCs',
    [personal[0]!.name]: 'Wunderkind',
    [personal[0]!.description]: 'Erfahrung 20 % schneller.',
    [personal[1]!.name]: 'Stichtag',
    ...overrides,
  };
  return { ...payload, season_de: { data } } as SeasonPreview;
}
describe('localized season text', () => {
  it('shows the active language per key and falls back to English for missing keys', () => {
    const payload = localized();
    expect(parseSeasonPreview(payload)).toEqual(payload);
    expect(previewRules(payload, 'de')).toMatchObject([{ name: 'Schlaue PMCs' }]);
    expect(previewRules(payload, 'de')[0]?.effect).toBe('Gain skill experience 25% faster.');
    expect(previewModifiers(payload, 'de')).toMatchObject([
      { name: 'Wunderkind', effect: 'Erfahrung **20 % schneller**.' },
      { name: 'Stichtag', effect: 'Reach an ending within **30 days**.' },
    ]);
  });
  it('keeps English output for English, a missing table, and unknown or hostile locales', () => {
    const payload = localized();
    const english = previewModifiers(fixture());
    expect(previewModifiers(payload, 'en')).toEqual(english);
    expect(previewModifiers(payload)).toEqual(english);
    expect(previewModifiers(fixture(), 'de')).toEqual(english);
    for (const locale of ['xx', '', '__proto__', 'constructor', 'season_en', 'toString']) {
      expect(previewModifiers(payload, locale)).toEqual(english);
    }
  });
  it('maps region variants to the base language', () => {
    const payload = localized();
    for (const locale of ['de-AT', 'de_CH', 'DE', 'de-DE']) {
      expect(previewModifiers(payload, locale)[0]?.name).toBe('Wunderkind');
    }
  });
  it('highlights text with the pattern of the language it is shown in', () => {
    const payload = localized({
      [textKey(1, 'description')]: 'Erreiche innerhalb von 30 Tagen ein Ende, Stufe 40, 5 kg mehr.',
    });
    expect(previewModifiers(payload, 'de')[1]?.effect).toBe(
      'Erreiche innerhalb von **30 Tagen** ein Ende, **Stufe 40**, **5 kg mehr**.'
    );
    const english = localized({ [textKey(0, 'description')]: '' });
    expect(previewModifiers(english, 'de')[0]?.effect).toBe(
      'Gain skill experience **20% faster**.'
    );
  });
  it('highlights German phrases and leaves other languages with plain number highlighting', () => {
    const phrases = [
      ['Stufe 40 und doppelt so schnell', '**Stufe 40** und **doppelt so schnell**'],
      [
        '25 % schneller, 25\u00a0% weniger, 5 kg später',
        '**25 % schneller**, **25\u00a0% weniger**, **5 kg später**',
      ],
      [
        '600 Sekunden lang +1 Gesundheitsregeneration',
        '**600 Sekunden** lang **+1 Gesundheitsregeneration**',
      ],
      ['Ansehen von \u22127,0 bei Fence', 'Ansehen von **\u22127,0** bei Fence'],
      [
        'im Solospiel; schweren Blutung; Frische Wunde',
        'im **Solospiel**; **schweren Blutung**; **Frische Wunde**',
      ],
      ['Status „In einem Raid gefunden“', 'Status „**In einem Raid gefunden**“'],
      [
        'Frische Wundversorgung, Solospielern, 30 Tageslicht',
        'Frische Wundversorgung, Solospielern, 30 Tageslicht',
      ],
    ];
    for (const [input, expected] of phrases) {
      const payload = localized({ [textKey(0, 'description')]: input });
      expect(previewModifiers(payload, 'de')[0]?.effect).toBe(expected);
    }
    const other = {
      ...fixture(),
      season_fr: { data: { [textKey(0, 'description')]: 'Niveau 40, 25 % de plus, 3,5' } },
    };
    expect(previewModifiers(other as SeasonPreview, 'fr-CA')[0]?.effect).toBe(
      'Niveau **40**, **25 %** de plus, **3,5**'
    );
  });
  it('ignores prototype-chain and malicious keys in a table', () => {
    const payload = fixture();
    const table = JSON.parse(
      `{"data":{"__proto__":{"polluted":"yes"},"constructor":"x","${textKey(0, 'name')}":"Wunderkind"}}`
    );
    const preview = { ...payload, season_de: table, season___proto__: table } as SeasonPreview;
    expect(previewModifiers(preview, 'de')[0]?.name).toBe('Wunderkind');
    expect(previewModifiers(preview, '__proto__')[0]?.name).toBe('Prodigy');
    const inherited = fixture();
    Object.setPrototypeOf(inherited, { season_de: { data: { [textKey(0, 'name')]: 'Geerbt' } } });
    expect(previewModifiers(inherited, 'de')[0]?.name).toBe('Prodigy');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
  it('drops unusable entries and tables without making the preview unavailable', () => {
    const key = textKey(0, 'name');
    const parsed = parseSeasonPreview(
      localized({
        [key]: '   ',
        [textKey(0, 'description')]: 42,
        [textKey(1, 'name')]: 'Stichtag',
        'not a catalog key': 'Fremd',
        __proto__x: 'x',
      })
    )!;
    expect(parsed.season_de?.data).toEqual({
      'preview:untar-control name': 'UNTAR Kontrolle',
      [fixture().season.data.perks.common[0]!.name]: 'Schlaue PMCs',
      [textKey(1, 'name')]: 'Stichtag',
    });
    expect(previewModifiers(parsed, 'de')[0]?.name).toBe('Prodigy');
    for (const bad of [null, 'text', 7, [], {}, { data: null }, { data: [] }, { data: {} }]) {
      const payload = { ...fixture(), season_de: bad, season_fr: bad };
      const parsedBad = parseSeasonPreview(payload);
      expect(parsedBad).not.toBeNull();
      expect(parsedBad).not.toHaveProperty('season_de');
      expect(previewModifiers(parsedBad!, 'de')).toEqual(previewModifiers(fixture()));
    }
  });
  it('still requires the English table', () => {
    const { season_en: _english, ...noEnglish } = localized();
    expect(parseSeasonPreview(noEnglish)).toBeNull();
    expect(parseSeasonPreview({ ...localized(), season_en: { data: {} } })).toBeNull();
  });
  it('does not treat other top-level fields as language tables', () => {
    const payload = { ...localized(), season_toolong: { data: { x: 'y' } }, extra: 1 };
    const parsed = parseSeasonPreview(payload) as unknown as Record<string, unknown>;
    expect(parsed.season_toolong).toEqual({ data: { x: 'y' } });
    expect(parsed.extra).toBe(1);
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
  it('serves a localized table from the release file and never 503s on a broken one', async () => {
    const german = localized();
    publish(JSON.stringify(german));
    const handle = await webHandler();
    const ok = await handle(new Request(url));
    expect(ok.status).toBe(200);
    const served = (await ok.json()) as SeasonPreview;
    expect(served.season_de).toEqual(german.season_de);
    expect(previewModifiers(served, 'de-DE')[0]?.name).toBe('Wunderkind');
    for (const bad of [null, 'text', [], { data: null }, { data: { [textKey(0, 'name')]: 5 } }]) {
      publish(JSON.stringify({ ...fixture(), season_de: bad }));
      const response = await handle(new Request(url));
      expect(response.status).toBe(200);
      const body = (await response.json()) as SeasonPreview;
      expect(body.season_de).toBeUndefined();
      expect(previewModifiers(body, 'de')).toEqual(previewModifiers(fixture()));
    }
  });
  it('serves a large localized table below the size cap and drops entries above it', async () => {
    const filler = 'Wort '.repeat(6_000);
    const personal = fixture().season.data.perks.personal;
    const table = Object.fromEntries(personal.map((entry) => [entry.description, filler]));
    const body = JSON.stringify({ ...fixture(), season_de: { data: table } });
    expect(Buffer.byteLength(body)).toBeGreaterThan(50_000);
    expect(Buffer.byteLength(body)).toBeLessThan(SEASON_PREVIEW_MAX_BYTES);
    publish(body);
    const handle = await webHandler();
    const response = await handle(new Request(url));
    expect(response.status).toBe(200);
    expect(((await response.json()) as SeasonPreview).season_de?.data).toEqual(table);
    publish(Buffer.alloc(SEASON_PREVIEW_MAX_BYTES + 1, 0x20));
    expect((await handle(new Request(url))).status).toBe(503);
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
      .readFileSync(
        new URL('../app/server/api/tarkov/season-preview.get.ts', import.meta.url),
        'utf8'
      )
      .replace(/^\s*\/\/.*$/gm, '');
    expect(source).not.toMatch(/raw\.githubusercontent|overlayAuthHeaders|fetch\(/);
  });
});

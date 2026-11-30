import { createLogger } from '@/server/utils/logger';
import { getPrecomputedStore } from '@/server/utils/precomputedTarkov';
import { parseSeasonPreview } from '@/server/utils/seasonPreview';
import type { SeasonPreview } from '@/types/seasonPreview';
/**
 * Fork (FORK.md 3.18): the Season 2 preview is read from the local catalog release the overlay
 * producer publishes next to the game data (`TARKOV_DATA_DIR/current`), not from a token-gated
 * GitHub URL. The key is a plain name without dots or separators, so the directory reader maps it
 * to the file of the same name; the producer (overlay repo, `scripts/producer/lib.ts`) uses the
 * same constant.
 */
export const SEASON_PREVIEW_KEY = 'season-preview-untar-control';
/** The real file is about 31 KB; this bounds what a damaged or hostile release can make us read. */
export const SEASON_PREVIEW_MAX_BYTES = 256 * 1024;
const logger = createLogger('SeasonPreviewCatalog');
type PreviewStore = NonNullable<ReturnType<typeof getPrecomputedStore>>;
export type SeasonPreviewResult =
  | { ok: true; preview: SeasonPreview }
  | { ok: false; reason: 'no_store' | 'missing' | 'too_large' | 'malformed' | 'invalid' | 'error' };
async function readBounded(body: ReadableStream<Uint8Array>): Promise<Uint8Array | null> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > SEASON_PREVIEW_MAX_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}
async function openPreview(store: PreviewStore): Promise<ReadableStream<Uint8Array> | null> {
  const body = await store.get(SEASON_PREVIEW_KEY, 'stream');
  if (body === null || body === undefined) return null;
  if (!(body instanceof ReadableStream)) throw new TypeError('Season preview is not a stream');
  return body as ReadableStream<Uint8Array>;
}
function parseBytes(bytes: Uint8Array): SeasonPreviewResult {
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return { ok: false, reason: 'malformed' };
  }
  const preview = parseSeasonPreview(json);
  return preview ? { ok: true, preview } : { ok: false, reason: 'invalid' };
}
/**
 * Reads and validates the preview of the current release. Called per request on purpose: the
 * producer flips `current` atomically, so a new release is served without a restart and nothing
 * is cached here that could outlive a flip.
 */
export async function readSeasonPreview(event: unknown): Promise<SeasonPreviewResult> {
  const store = getPrecomputedStore(event);
  if (!store) return { ok: false, reason: 'no_store' };
  try {
    const body = await openPreview(store);
    if (!body) return { ok: false, reason: 'missing' };
    const bytes = await readBounded(body);
    if (!bytes) return { ok: false, reason: 'too_large' };
    return parseBytes(bytes);
  } catch (error) {
    logger.warn('Season preview could not be read', error);
    return { ok: false, reason: 'error' };
  }
}

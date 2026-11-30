import { createError, defineEventHandler, setHeader } from 'h3';
import { createLogger } from '@/server/utils/logger';
import { readSeasonPreview } from '@/server/utils/seasonPreviewCatalog';
// Fork (FORK.md 3.18): upstream fetches a token-gated raw.githubusercontent.com URL at a pinned
// revision. This instance serves the file the overlay producer publishes into the local catalog
// release instead: no outbound request, no token. Return to upstream's fetch (git history of this
// file) once that source is readable without a token.
const TTL_SECONDS = 60;
const logger = createLogger('TarkovSeasonPreview');
export default defineEventHandler(async (event) => {
  const result = await readSeasonPreview(event);
  if (!result.ok) {
    // `missing` is the normal state before the first release carrying the file; the rest is not.
    if (result.reason !== 'missing') logger.warn('Season preview unavailable', result.reason);
    setHeader(event, 'Cache-Control', 'no-store');
    throw createError({ statusCode: 503, statusMessage: 'Season 2 preview unavailable' });
  }
  setHeader(event, 'Cache-Control', `public, max-age=${TTL_SECONDS}`);
  return result.preview;
});

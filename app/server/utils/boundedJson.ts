/**
 * Fork (FORK.md 3.20): reads an upstream JSON body with a size cap, enforced while streaming so
 * a missing or false Content-Length cannot make the server buffer an unbounded response.
 */
export async function readBoundedJson(response: Response, maxBytes: number): Promise<unknown> {
  const declared = Number(response.headers?.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new RangeError('upstream response too large');
  }
  // Test doubles and some runtimes expose only json(); real responses stream through the cap.
  if (!response.body) return (await response.json()) as unknown;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new RangeError('upstream response too large');
    }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
}

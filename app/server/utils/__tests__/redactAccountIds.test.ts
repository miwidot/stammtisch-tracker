import { describe, expect, it } from 'vitest';
import { redactAccountIds, withRedactedAccountIds } from '@/server/utils/redactAccountIds';
describe('redactAccountIds', () => {
  it('replaces runs of five or more digits in strings, URLs and numbers', () => {
    expect(redactAccountIds('https://players.tarkov.dev/profile/8560316.json')).toBe(
      'https://players.tarkov.dev/profile/<id>.json'
    );
    expect(redactAccountIds(8560316)).toBe('<id>');
    expect(redactAccountIds('status 503 after 10000 ms')).toBe('status 503 after <id> ms');
    expect(redactAccountIds(404)).toBe(404);
    expect(redactAccountIds('1234')).toBe('1234');
  });
  it('reduces errors to name, message and cause without a stack, and walks nested data', () => {
    const error = new Error('x 8560316', { cause: new Error('y 8560316') });
    const out = redactAccountIds({ list: [error], deep: { a: { b: { c: { d: '8560316' } } } } });
    const text = JSON.stringify(out);
    expect(text).not.toContain('8560316');
    expect(text).not.toContain('stack');
    expect(text).toContain('[nested]');
  });
  it('survives null, undefined, circular and exotic values', () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(() => redactAccountIds(circular)).not.toThrow();
    expect(redactAccountIds(null)).toBeNull();
    expect(redactAccountIds(undefined)).toBeUndefined();
    expect(redactAccountIds(10n)).toBe(10n);
  });
  it('wraps every logger method and tolerates missing ones', () => {
    const seen: unknown[][] = [];
    const wrapped = withRedactedAccountIds({
      error: (...a: unknown[]) => seen.push(a),
      warn: (...a: unknown[]) => seen.push(a),
    });
    wrapped.error('a 8560316', { id: 8560316 });
    wrapped.warn('b 8560316');
    wrapped.info?.('never throws');
    expect(JSON.stringify(seen)).not.toContain('8560316');
    expect(seen).toHaveLength(2);
  });
});

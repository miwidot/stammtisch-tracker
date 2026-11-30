/**
 * Fork (FORK.md 3.20): the Tarkov.dev import logs failures, and its upstream URL, cache keys and
 * fetch errors all carry the player's numeric Tarkov account id. Everything that reaches a log
 * line from that route goes through here first: any run of five or more digits becomes `<id>`,
 * errors are reduced to name and message (no stack, which repeats the message), and nested
 * objects are walked up to a small depth.
 */
const ID_RUN = /\d{5,}/g;
const MAX_DEPTH = 4;
type LogMethod = (...args: unknown[]) => void;
export interface RedactableLogger {
  debug?: LogMethod;
  error: LogMethod;
  info?: LogMethod;
  warn: LogMethod;
}
export function redactAccountIds(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return value.replace(ID_RUN, '<id>');
  if (typeof value === 'number') return /\d{5,}/.test(String(value)) ? '<id>' : value;
  if (value === null || value === undefined || typeof value !== 'object') return value;
  if (depth >= MAX_DEPTH) return '[nested]';
  if (value instanceof Error) {
    const cause = (value as { cause?: unknown }).cause;
    return {
      name: value.name,
      message: redactAccountIds(value.message, depth + 1),
      ...(cause === undefined ? {} : { cause: redactAccountIds(cause, depth + 1) }),
    };
  }
  if (Array.isArray(value)) return value.map((entry) => redactAccountIds(entry, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, redactAccountIds(entry, depth + 1)])
  );
}
export function withRedactedAccountIds<T extends RedactableLogger>(logger: T): RedactableLogger {
  const wrap = (method: LogMethod | undefined): LogMethod => {
    return (...args) => method?.(...args.map((arg) => redactAccountIds(arg)));
  };
  return {
    debug: wrap(logger.debug?.bind(logger)),
    error: wrap(logger.error.bind(logger)),
    info: wrap(logger.info?.bind(logger)),
    warn: wrap(logger.warn.bind(logger)),
  };
}

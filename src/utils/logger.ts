/**
 * Logger đơn giản. Trong production nên thay bằng pino/winston,
 * nhưng giữ nhẹ cho dự án nhỏ. Có prefix để dễ filter trong console.
 */
/* eslint-disable no-console */
type Level = 'info' | 'warn' | 'error' | 'debug';

function format(level: Level, msg: unknown, meta?: unknown): string {
  const ts = new Date().toISOString();
  const metaStr = meta !== undefined ? ` ${JSON.stringify(meta)}` : '';
  return `[${ts}] ${level.toUpperCase()}: ${String(msg)}${metaStr}`;
}

export const logger = {
  info: (msg: unknown, meta?: unknown) => console.info(format('info', msg, meta)),
  warn: (msg: unknown, meta?: unknown) => console.warn(format('warn', msg, meta)),
  error: (msg: unknown, meta?: unknown) => console.error(format('error', msg, meta)),
  debug: (msg: unknown, meta?: unknown) => {
    if (process.env.NODE_ENV !== 'production') console.debug(format('debug', msg, meta));
  },
};

/* eslint-disable no-console -- intentional logging sink */
/**
 * Structured browser logging — JSON lines (grep-friendly) or readable dev output.
 *
 * - Namespace (`ns`) identifies subsystem (e.g. `api.authFetch`, `voice.session`).
 * - Context objects are shallow-merged into the record; avoid PII in production builds.
 *
 * Env:
 * - NEXT_PUBLIC_LOG_LEVEL=debug|info|warn|error (default: debug in dev, info in production)
 * - NEXT_PUBLIC_LOG_JSON=true — always emit one JSON object per line (for log drains)
 */

export type LogLevelName = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_ORDER: Record<LogLevelName, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

export type LogContext = Record<string, unknown>;

function minLevel(): number {
  const raw = process.env.NEXT_PUBLIC_LOG_LEVEL?.toLowerCase();
  if (raw === 'debug' || raw === 'info' || raw === 'warn' || raw === 'error') {
    return LEVEL_ORDER[raw];
  }
  return process.env.NODE_ENV === 'production' ? 1 : 0;
}

function prefersJsonLines(): boolean {
  return process.env.NEXT_PUBLIC_LOG_JSON === 'true';
}

function shouldLog(level: LogLevelName): boolean {
  return LEVEL_ORDER[level] >= minLevel();
}

function serializeError(err: unknown): LogContext {
  if (err instanceof Error) {
    return {
      err_name: err.name,
      err_message: err.message,
      err_stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    };
  }
  if (err !== null && typeof err === 'object') {
    const o = err as Record<string, unknown>;
    const code = o.code ?? o.status;
    const message = o.message ?? o.msg ?? o.details;
    return {
      err_kind: 'object',
      ...(code !== undefined ? { err_code: code } : {}),
      ...(message !== undefined ? { err_message: String(message) } : {}),
      err_payload: process.env.NODE_ENV === 'development' ? o : undefined,
    };
  }
  return { err: String(err) };
}

function emit(level: LogLevelName, ns: string, msg: string, ctx?: LogContext): void {
  if (!shouldLog(level)) return;

  const record: Record<string, unknown> = {
    ts: new Date().toISOString(),
    level,
    service: 'salesnest-web',
    ns,
    msg,
    env: process.env.NODE_ENV,
    ...(ctx && Object.keys(ctx).length ? ctx : {}),
  };

  const json = JSON.stringify(record);

  if (prefersJsonLines() || process.env.NODE_ENV === 'production') {
    const sink =
      level === 'debug'
        ? console.debug
        : level === 'info'
          ? console.info
          : level === 'warn'
            ? console.warn
            : console.error;
    sink.call(console, json);
    return;
  }

  const prefix = `[${record.ts}] ${level.toUpperCase()} [${ns}]`;
  const detail = ctx && Object.keys(ctx).length ? ctx : undefined;
  switch (level) {
    case 'debug':
      // eslint-disable-next-line no-console
      console.debug(prefix, msg, detail);
      break;
    case 'info':
      // eslint-disable-next-line no-console
      console.info(prefix, msg, detail);
      break;
    case 'warn':
      // eslint-disable-next-line no-console
      console.warn(prefix, msg, detail);
      break;
    case 'error':
      // eslint-disable-next-line no-console
      console.error(prefix, msg, detail);
      break;
  }
}

export interface Logger {
  debug(msg: string, ctx?: LogContext): void;
  info(msg: string, ctx?: LogContext): void;
  warn(msg: string, ctx?: LogContext): void;
  error(msg: string, ctx?: LogContext): void;
}

/**
 * Create a namespaced logger. Prefer one logger per module/store.
 */
export function createLogger(namespace: string): Logger {
  return {
    debug: (msg, ctx) => emit('debug', namespace, msg, ctx),
    info: (msg, ctx) => emit('info', namespace, msg, ctx),
    warn: (msg, ctx) => emit('warn', namespace, msg, ctx),
    error: (msg, ctx) => emit('error', namespace, msg, ctx),
  };
}

/** Attach normalized error fields for `ctx`. */
export function withError(err: unknown): LogContext {
  return serializeError(err);
}

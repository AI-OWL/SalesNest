/** W3C trace context, the header OpenTelemetry propagates. FastAPI logs the trace id. */
const TRACEPARENT = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/;

const hex = (bytes: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');

/** Continues `incoming` when it is valid, otherwise starts a new trace. Each hop gets its own span id. */
export function traceparent(incoming?: string | null): string {
  const m = TRACEPARENT.exec((incoming ?? '').trim().toLowerCase());
  const ok = m && /[1-9a-f]/.test(m[1]) && /[1-9a-f]/.test(m[2]);
  return `00-${ok ? m[1] : hex(16)}-${hex(8)}-${ok ? m[3] : '01'}`;
}

export const traceIdOf = (tp: string) => tp.split('-')[1];

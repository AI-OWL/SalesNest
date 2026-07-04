/**
 * Collapse concurrent identical async work (e.g. Library refresh storms) into one request.
 */
const inflight = new Map<string, Promise<unknown>>();

export function dedupeAsync<T>(
  key: string,
  fn: () => Promise<T>,
  opts?: { timeoutMs?: number },
): Promise<T> {
  const existing = inflight.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const run = async (): Promise<T> => {
    const work = fn();
    if (!opts?.timeoutMs || opts.timeoutMs <= 0) return work;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error('Request timed out')),
        opts.timeoutMs,
      );
    });
    try {
      return await Promise.race([work, timeout]);
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  };

  const promise = run().finally(() => {
    inflight.delete(key);
  });
  inflight.set(key, promise);
  return promise;
}

/** Drop a pending deduped request so the next call starts fresh (e.g. after delete). */
export function clearInflightDedupe(key: string): void {
  inflight.delete(key);
}

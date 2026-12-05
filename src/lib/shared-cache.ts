import "server-only";

/**
 * A tiny in-memory cache for data that is the SAME for every signed-in person (academy settings,
 * the assistant's knowledge base). With ~400 people using the portal, these were read from the
 * database on nearly every page and every Briwon AI question.
 *
 * Kept per server instance for a short time (`ttlMs`). A save on this instance clears it at once;
 * other instances pick the change up within `ttlMs`. Never use it for per-person data.
 * Only successful loads are kept: a failed read is tried again on the next request.
 */
export function sharedCache<T>(ttlMs: number) {
  let value: { data: T; at: number } | null = null;
  let pending: Promise<T | null> | null = null;
  return {
    /** `load` runs only when nothing fresh is kept (it gets the caller's own database client). */
    async get(load: () => Promise<T | null>): Promise<T | null> {
      if (value && Date.now() - value.at < ttlMs) return value.data;
      // Many requests at the same moment share one database read.
      pending ??= load().then((data) => {
        if (data != null) value = { data, at: Date.now() };
        return data;
      }).finally(() => { pending = null; });
      return pending;
    },
    clear() { value = null; },
  };
}

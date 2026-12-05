import { describe, expect, it, vi } from "vitest";
import { sharedCache } from "./shared-cache";

describe("sharedCache", () => {
  it("loads once for many callers at the same moment, then serves from memory", async () => {
    const load = vi.fn(async () => ({ n: 1 }));
    const c = sharedCache<{ n: number }>(10_000);
    const all = await Promise.all(Array.from({ length: 50 }, () => c.get(load)));
    expect(all.every((v) => v?.n === 1)).toBe(true);
    await c.get(load);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("reloads after clear() and after the time runs out", async () => {
    vi.useFakeTimers();
    let n = 0;
    const c = sharedCache<{ n: number }>(1000);
    const load = async () => ({ n: ++n });
    expect((await c.get(load))?.n).toBe(1);
    c.clear();
    expect((await c.get(load))?.n).toBe(2);
    vi.advanceTimersByTime(1500);
    expect((await c.get(load))?.n).toBe(3);
    vi.useRealTimers();
  });

  it("does not keep a failed load", async () => {
    let fail = true;
    const c = sharedCache<{ ok: boolean }>(10_000);
    const load = async () => (fail ? null : { ok: true });
    expect(await c.get(load)).toBeNull();
    fail = false;
    expect(await c.get(load)).toEqual({ ok: true });
  });
});

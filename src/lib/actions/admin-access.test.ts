import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Remove / restore admin when the database functions (remove_admin.sql) are missing in production:
 * the server action falls back to the service-role client with the same rules.
 */
type Row = { id: string; email: string; full_name: string; role: string; is_active: boolean };
const ME = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const S = "33333333-3333-4333-8333-333333333333";
let profiles: Row[] = [];
const audit: Record<string, unknown>[] = [];
let rpcCode = "PGRST202";

/** Tiny in-memory stand-in for the parts of the Supabase query builder the fallback uses. */
function table(name: string) {
  const filters: ((r: Row) => boolean)[] = [];
  let patch: Partial<Row> | null = null;
  let head = false;
  const rows = () => profiles.filter((r) => filters.every((f) => f(r)));
  const q = {
    select: (_c?: string, opts?: { head?: boolean }) => { head = Boolean(opts?.head); return q; },
    eq: (k: keyof Row, v: unknown) => { filters.push((r) => r[k] === v); return q; },
    neq: (k: keyof Row, v: unknown) => { filters.push((r) => r[k] !== v); return q; },
    update: (p: Partial<Row>) => { patch = p; return q; },
    insert: async (row: Record<string, unknown>) => { if (name === "audit_logs") audit.push(row); return { error: null }; },
    maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
    then: (resolve: (v: unknown) => void) => {
      const hit = rows();
      if (patch) { hit.forEach((r) => Object.assign(r, patch)); resolve({ data: hit.map((r) => ({ id: r.id })), error: null }); }
      else resolve(head ? { count: hit.length, error: null } : { data: hit, error: null });
    },
  };
  return q;
}

vi.mock("@/lib/auth", () => ({ requireRole: vi.fn(async () => ({ id: ME, role: "admin" })) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({ rpc: async () => ({ error: { code: rpcCode, message: "Could not find the function public.remove_admin(p_profile) in the schema cache" } }) })),
}));
vi.mock("@/lib/supabase/admin", () => ({ hasServiceRoleKey: () => true, createAdminClient: () => ({ from: table }) }));
vi.mock("@/lib/invites", () => ({}));
vi.mock("./admin", () => ({ admitStudent: vi.fn() }));

const { setAdminAccess } = await import("./users");
const form = (profile_id: string, remove: boolean) => {
  const fd = new FormData(); fd.set("profile_id", profile_id); fd.set("remove", String(remove)); return fd;
};

describe("setAdminAccess without the database update", () => {
  beforeEach(() => {
    rpcCode = "PGRST202";
    audit.length = 0;
    profiles = [
      { id: ME, email: "me@x.com", full_name: "Me", role: "admin", is_active: true },
      { id: B, email: "b@x.com", full_name: "B", role: "admin", is_active: true },
      { id: S, email: "s@x.com", full_name: "S", role: "student", is_active: true },
    ];
  });

  it("removes another admin and writes the audit log", async () => {
    const r = await setAdminAccess(null, form(B, true));
    expect(r.ok).toBe(true);
    expect(profiles.find((p) => p.id === B)!.is_active).toBe(false);
    expect(audit[0]).toMatchObject({ actor_id: ME, action: "admin_removed", entity_id: B });
  });

  it("restores a removed admin", async () => {
    profiles[1]!.is_active = false;
    expect((await setAdminAccess(null, form(B, false))).ok).toBe(true);
    expect(profiles[1]!.is_active).toBe(true);
    expect(audit[0]).toMatchObject({ action: "admin_restored" });
  });

  it("refuses yourself, non-admins, double removal and the last admin", async () => {
    expect((await setAdminAccess(null, form(ME, true))).ok).toBe(false);
    expect((await setAdminAccess(null, form(S, true))).ok).toBe(false);
    profiles[1]!.is_active = false;
    expect((await setAdminAccess(null, form(B, true))).ok).toBe(false);
    profiles[0]!.is_active = false; profiles[1]!.is_active = true; // B is the only active admin
    expect((await setAdminAccess(null, form(B, true))).ok).toBe(false);
    expect(profiles[1]!.is_active).toBe(true);
    expect(audit).toHaveLength(0);
  });

  it("does not fall back on other database errors", async () => {
    rpcCode = "42501";
    expect((await setAdminAccess(null, form(B, true))).ok).toBe(false);
    expect(profiles[1]!.is_active).toBe(true);
  });
});

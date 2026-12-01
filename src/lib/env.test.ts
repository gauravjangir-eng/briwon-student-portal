import { describe, expect, it } from "vitest";
import { resolveSiteUrl } from "./env";

describe("resolveSiteUrl", () => {
  it("uses NEXT_PUBLIC_SITE_URL when set, without a trailing slash", () => {
    expect(resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: "https://portal.example.com/" })).toBe("https://portal.example.com");
  });

  it("keeps localhost for local development", () => {
    expect(resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: "http://localhost:3000" })).toBe("http://localhost:3000");
    expect(resolveSiteUrl({})).toBe("http://localhost:3000");
  });

  it("ignores a localhost value on Vercel and uses the branch address for previews", () => {
    expect(resolveSiteUrl({
      VERCEL: "1", VERCEL_ENV: "preview", NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:3000",
      VERCEL_BRANCH_URL: "app-git-feature-team.vercel.app", VERCEL_URL: "app-abc123-team.vercel.app",
    })).toBe("https://app-git-feature-team.vercel.app");
  });

  it("uses the production address on a Production build with no value set", () => {
    expect(resolveSiteUrl({
      VERCEL: "1", VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "portal.example.com", VERCEL_URL: "app-abc123-team.vercel.app",
    })).toBe("https://portal.example.com");
  });

  it("keeps a real hosted value on Vercel", () => {
    expect(resolveSiteUrl({ VERCEL: "1", VERCEL_ENV: "preview", NEXT_PUBLIC_SITE_URL: "https://staging.example.com" })).toBe("https://staging.example.com");
  });
});

describe("Supabase configuration check", () => {
  const load = async (vars: Record<string, string | undefined>) => {
    const { vi } = await import("vitest");
    vi.resetModules();
    vi.unstubAllEnvs();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", undefined);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", undefined);
    for (const [k, v] of Object.entries(vars)) vi.stubEnv(k, v);
    const mod = await import("./env");
    vi.unstubAllEnvs();
    return mod;
  };

  it("accepts the publishable key name and trims pasted spaces", async () => {
    const m = await load({ NEXT_PUBLIC_SUPABASE_URL: " https://abc.supabase.co/\n", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: " sb_publishable_x\n" });
    expect(m.isSupabaseConfigured).toBe(true);
    expect(m.env.supabaseUrl).toBe("https://abc.supabase.co");
    expect(m.env.supabaseAnonKey).toBe("sb_publishable_x");
  });

  it("accepts the legacy anon key name", async () => {
    const m = await load({ NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "eyJx" });
    expect(m.isSupabaseConfigured).toBe(true);
  });

  it("is not configured without a key, or with the example URL", async () => {
    expect((await load({ NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co" })).isSupabaseConfigured).toBe(false);
    expect((await load({ NEXT_PUBLIC_SUPABASE_URL: "https://YOUR-PROJECT.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "k" })).isSupabaseConfigured).toBe(false);
  });
});

describe("supabaseConfigProblems", () => {
  const jwt = (claims: Record<string, unknown>) => `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.sig`;
  it("is empty for a matching URL and anon key, or a publishable key", async () => {
    const { supabaseConfigProblems } = await import("./env");
    expect(supabaseConfigProblems("https://abcd.supabase.co", jwt({ ref: "abcd", role: "anon" }))).toEqual([]);
    expect(supabaseConfigProblems("https://abcd.supabase.co", "sb_publishable_x")).toEqual([]);
    expect(supabaseConfigProblems("http://127.0.0.1:54321", jwt({ role: "anon" }))).toEqual([]);
  });

  it("names the missing variable without printing any value", async () => {
    const { supabaseConfigProblems } = await import("./env");
    const p = supabaseConfigProblems("", "sb_publishable_secretvalue");
    expect(p).toHaveLength(1);
    expect(p[0]).toMatch(/NEXT_PUBLIC_SUPABASE_URL is missing/);
    expect(p.join(" ")).not.toContain("secretvalue");
    expect(supabaseConfigProblems("https://abcd.supabase.co", "")[0]).toMatch(/ANON_KEY .*is missing/);
  });

  it("refuses a secret or service-role key in the public variable", async () => {
    const { supabaseConfigProblems } = await import("./env");
    expect(supabaseConfigProblems("https://abcd.supabase.co", "sb_secret_x")[0]).toMatch(/secret/);
    expect(supabaseConfigProblems("https://abcd.supabase.co", jwt({ ref: "abcd", role: "service_role" }))[0]).toMatch(/secret/);
  });

  it("detects a key from a different project, a dashboard address and a bad URL", async () => {
    const { supabaseConfigProblems } = await import("./env");
    expect(supabaseConfigProblems("https://abcd.supabase.co", jwt({ ref: "zzzz", role: "anon" }))[0]).toMatch(/different Supabase project/);
    expect(supabaseConfigProblems("https://supabase.com/dashboard/project/abcd", "sb_publishable_x")[0]).toMatch(/dashboard/);
    expect(supabaseConfigProblems("abcd.supabase.co", "sb_publishable_x")[0]).toMatch(/not a valid URL/);
  });

  it("does not hand a secret key to the Supabase clients", async () => {
    const { vi } = await import("vitest");
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abcd.supabase.co/rest/v1/");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", undefined);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "sb_secret_x");
    const m = await import("./env");
    vi.unstubAllEnvs();
    expect(m.env.supabaseUrl).toBe("https://abcd.supabase.co");
    expect(m.isSupabaseConfigured).toBe(false);
    expect(m.env.supabaseAnonKey).toBe("");
  });
});

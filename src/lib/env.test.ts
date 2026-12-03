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

  it("ignores a localhost value on Vercel and sends preview links to the production address", () => {
    expect(resolveSiteUrl({
      VERCEL: "1", VERCEL_ENV: "preview", NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:3000", VERCEL_PROJECT_PRODUCTION_URL: "portal.example.com",
      VERCEL_BRANCH_URL: "app-git-feature-team.vercel.app", VERCEL_URL: "app-abc123-team.vercel.app",
    })).toBe("https://portal.example.com");
  });

  it("falls back to the branch address when Vercel gives no production address", () => {
    expect(resolveSiteUrl({
      VERCEL: "1", VERCEL_ENV: "preview", VERCEL_BRANCH_URL: "app-git-feature-team.vercel.app", VERCEL_URL: "app-abc123-team.vercel.app",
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

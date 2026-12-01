import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("createEmailLinkClient", () => {
  it("asks for a reset link without PKCE, so the link works on any device and after 5 minutes", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key-for-test");
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), body: JSON.parse(String(init?.body ?? "{}")) });
      return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
    }));
    const { createEmailLinkClient } = await import("./email-links");
    const { error } = await createEmailLinkClient().auth.resetPasswordForEmail("someone@example.com", {
      redirectTo: "https://portal.example/auth/confirm?next=/set-password",
    });
    expect(error).toBeNull();
    expect(calls).toHaveLength(1);
    const url = new URL(calls[0].url);
    expect(url.pathname).toBe("/auth/v1/recover");
    expect(url.searchParams.get("redirect_to")).toBe("https://portal.example/auth/confirm?next=/set-password");
    expect(calls[0].body.code_challenge ?? null).toBeNull();
    expect(calls[0].body.email).toBe("someone@example.com");
  });
});

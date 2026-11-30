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

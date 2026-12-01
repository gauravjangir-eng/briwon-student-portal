import { afterEach, describe, expect, it } from "vitest";
import Anthropic from "@anthropic-ai/sdk";
import { aiConfig, cleanKey, keyShape } from "./config";
import { assistantStatus, classifyProviderError } from "./status";

const apiError = (status: number, type: string, message: string) =>
  Anthropic.APIError.generate(status, { type: "error", error: { type, message } }, message, new Headers());

describe("Briwon AI key handling", () => {
  const saved = process.env.ANTHROPIC_API_KEY;
  afterEach(() => { if (saved === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = saved; });

  it("reads ANTHROPIC_API_KEY and strips spaces and wrapping quotes", () => {
    expect(cleanKey('  "sk-ant-abc"\n')).toBe("sk-ant-abc");
    process.env.ANTHROPIC_API_KEY = " sk-ant-test-value ";
    expect(aiConfig()).toMatchObject({ configured: true, apiKey: "sk-ant-test-value" });
    expect(keyShape()).toEqual({ present: true, looksLikeAnthropicKey: true, hadExtraSpacesOrQuotes: true, publicCopyFound: false });
  });

  it("reports a missing key without calling Anthropic", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    const s = await assistantStatus();
    expect(s.status).toBe("missing_key");
    expect(s.configured).toBe(false);
  });

  it("never puts the key in the status response", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-secret-should-not-leak";
    const s = await assistantStatus({ refresh: true }); // network is blocked or key is fake: any failure code
    expect(JSON.stringify(s)).not.toContain("secret-should-not-leak");
  });
});

describe("classifyProviderError", () => {
  it("maps each provider failure to a distinct safe code", () => {
    expect(classifyProviderError(apiError(401, "authentication_error", "invalid x-api-key")).code).toBe("invalid_key");
    expect(classifyProviderError(apiError(403, "permission_error", "nope")).code).toBe("invalid_key");
    expect(classifyProviderError(apiError(400, "invalid_request_error", "Your credit balance is too low to access the Anthropic API.")).code).toBe("no_credit");
    expect(classifyProviderError(apiError(402, "billing_error", "billing")).code).toBe("no_credit");
    expect(classifyProviderError(apiError(404, "not_found_error", "model: x")).code).toBe("model_unavailable");
    expect(classifyProviderError(apiError(429, "rate_limit_error", "slow down")).code).toBe("rate_limited");
    expect(classifyProviderError(apiError(500, "api_error", "boom")).code).toBe("provider_error");
    expect(classifyProviderError(new Error("x")).code).toBe("provider_error");
  });

  it("doesn't echo the provider's raw message", () => {
    const f = classifyProviderError(apiError(401, "authentication_error", "invalid x-api-key sk-ant-zzz"));
    expect(f.message).not.toContain("sk-ant");
  });
});

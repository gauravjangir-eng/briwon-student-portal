import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { aiConfig, keyShape } from "@/lib/ai/config";

/**
 * Safe diagnostics for Briwon AI. Everything here is a yes/no or a short code: the key value,
 * its length and any part of it are never returned, logged or sent to the browser.
 */
export type AssistantStatusCode =
  | "ok"
  | "missing_key"
  | "invalid_key"
  | "no_credit"
  | "model_unavailable"
  | "rate_limited"
  | "unreachable"
  | "provider_error";

export type ProviderFailure = { code: Exclude<AssistantStatusCode, "ok" | "missing_key">; message: string; httpStatus: number };

const MESSAGES: Record<AssistantStatusCode, string> = {
  ok: "Briwon AI is set up and the Anthropic API accepted the key.",
  missing_key: "This deployment has no ANTHROPIC_API_KEY. Add it for the Production environment in Vercel, then redeploy.",
  invalid_key: "The server has ANTHROPIC_API_KEY, but Anthropic rejected it. Create a new key in the Claude Console and replace the value in Vercel.",
  no_credit: "The key works, but the Anthropic account has no API credit. Add credit in the Claude Console (Billing).",
  model_unavailable: "The key works, but the configured Claude model is not available to it. Check ANTHROPIC_MODEL or remove it to use the default.",
  rate_limited: "The Anthropic API is rate limiting this key right now. Try again in a minute.",
  unreachable: "The server couldn't reach the Anthropic API. Try again shortly.",
  provider_error: "The Anthropic API returned an unexpected error. Try again shortly.",
};

export const statusMessage = (code: AssistantStatusCode) => MESSAGES[code];

/** Maps an Anthropic SDK error to a safe code. Never includes the provider's raw message. */
export function classifyProviderError(e: unknown): ProviderFailure {
  const make = (code: ProviderFailure["code"], httpStatus: number): ProviderFailure => ({ code, message: MESSAGES[code], httpStatus });
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return make("invalid_key", 502);
  if (e instanceof Anthropic.NotFoundError) return make("model_unavailable", 502);
  if (e instanceof Anthropic.RateLimitError) return make("rate_limited", 503);
  if (e instanceof Anthropic.APIConnectionError) return make("unreachable", 503);
  if (e instanceof Anthropic.APIError) {
    const type = (e.error as { error?: { type?: string } } | undefined)?.error?.type ?? "";
    if (e.status === 402 || type === "billing_error" || (e.status === 400 && /credit|billing/i.test(e.message))) return make("no_credit", 502);
  }
  return make("provider_error", 502);
}

/** Short, secret-free description of an error for server logs. */
export function logSafe(e: unknown) {
  if (e instanceof Anthropic.APIError) return { name: e.constructor.name, status: e.status, requestId: e.requestID ?? null };
  return { name: e instanceof Error ? e.name : typeof e };
}

export type AssistantStatus = {
  configured: boolean;
  status: AssistantStatusCode;
  message: string;
  checkedAt: string;
  model: string;
  key: ReturnType<typeof keyShape>;
  deployment: { environment: string; commit: string | null };
};

// Cache per server instance so opening the chat panel doesn't call Anthropic every time.
const OK_TTL = 10 * 60 * 1000;
const FAIL_TTL = 30 * 1000;
let cached: { at: number; value: AssistantStatus } | null = null;

/**
 * Checks the key the way a real question would: one tiny request (1 output token) to the Messages API.
 * This catches a missing key, a rejected key, an account without credit and an unavailable model.
 */
export async function assistantStatus({ refresh = false } = {}): Promise<AssistantStatus> {
  const config = aiConfig();
  const deployment = {
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "unknown",
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
  };
  const base = { model: config.model, key: keyShape(), deployment };
  const done = (status: AssistantStatusCode): AssistantStatus => ({
    ...base, configured: config.configured, status, message: MESSAGES[status], checkedAt: new Date().toISOString(),
  });

  if (!config.configured) { cached = null; return done("missing_key"); }
  if (!refresh && cached && Date.now() - cached.at < (cached.value.status === "ok" ? OK_TTL : FAIL_TTL)) return cached.value;

  let value: AssistantStatus;
  try {
    const client = new Anthropic({ apiKey: config.apiKey, maxRetries: 0, timeout: 15_000 });
    await client.messages.create({ model: config.model, max_tokens: 1, messages: [{ role: "user", content: "ping" }] });
    value = done("ok");
  } catch (e) {
    console.error("[assistant] status check failed", logSafe(e));
    value = done(classifyProviderError(e).code);
  }
  cached = { at: Date.now(), value };
  return value;
}

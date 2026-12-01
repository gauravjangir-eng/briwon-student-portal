import "server-only";

/**
 * Server-only AI settings. The key is read from ANTHROPIC_API_KEY (never a NEXT_PUBLIC_ variable)
 * and never sent to the browser. A Claude Pro/Max subscription does not include API access:
 * the key comes from an Anthropic API account (platform.claude.com) with API credit.
 */
export function aiConfig() {
  const apiKey = (process.env.ANTHROPIC_API_KEY ?? "").trim();
  const model = (process.env.ANTHROPIC_MODEL ?? "").trim() || "claude-opus-5-5";
  return { configured: apiKey.length > 20, apiKey, model };
}

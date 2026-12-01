import "server-only";

/** Removes whitespace and one pair of wrapping quotes, which are easy to paste into Vercel by mistake. */
export function cleanKey(raw: string | undefined) {
  let v = (raw ?? "").trim();
  if (v.length >= 2 && ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))) v = v.slice(1, -1).trim();
  return v;
}

/**
 * Server-only AI settings. The key is read from ANTHROPIC_API_KEY (never a NEXT_PUBLIC_ variable)
 * at request time and never sent to the browser. A Claude Pro/Max subscription does not include
 * API access: the key comes from an Anthropic API account (platform.claude.com) with API credit.
 */
export function aiConfig() {
  const apiKey = cleanKey(process.env.ANTHROPIC_API_KEY);
  const model = (process.env.ANTHROPIC_MODEL ?? "").trim() || "claude-opus-5-5";
  return { configured: apiKey.length > 0, apiKey, model };
}

/** Yes/no facts about the key's format, safe to show an admin. Never the value or its length. */
export function keyShape() {
  const raw = process.env.ANTHROPIC_API_KEY;
  const key = cleanKey(raw);
  return {
    present: key.length > 0,
    looksLikeAnthropicKey: key.startsWith("sk-ant-"),
    hadExtraSpacesOrQuotes: raw !== undefined && raw !== key,
    // A NEXT_PUBLIC_ copy would be bundled into browser code: it must not exist.
    publicCopyFound: Object.keys(process.env).some((k) => k.startsWith("NEXT_PUBLIC_") && /ANTHROPIC/i.test(k)),
  };
}

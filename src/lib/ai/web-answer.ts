import "server-only";

/**
 * When the knowledge base has no answer, Briwon AI looks it up itself, for free and without any key:
 *  1. questions about Briwon Academy → the academy's own website (briwonacademy.com), read and cached;
 *  2. everything else (digital marketing terms, tools, careers…) → Wikipedia's public API.
 * Only the question's keywords are sent, never the person's name or any portal data.
 * Every answer names its source so nobody mistakes it for academy policy.
 */

const UA = "BriwonPortalAssistant/1.0 (+https://briwonacademy.com)";
const SITE = "https://briwonacademy.com";
const TIMEOUT_MS = 4500;

const STOP = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "to", "of", "in", "on", "for", "and", "or", "me", "my", "i", "you", "your", "it", "this", "that", "do", "does", "did",
  "can", "could", "would", "should", "will", "please", "pls", "tell", "about", "with", "at", "by", "from", "what", "how", "why", "where", "when", "which", "who", "whom",
  "explain", "define", "meaning", "mean", "means", "definition", "know", "want", "need", "give", "some", "any", "there", "here", "also", "just", "much", "many", "use", "used",
  "hai", "hain", "ka", "ki", "ke", "ko", "se", "me", "mein", "kya", "kaise", "kab", "aur", "ya", "bhi", "toh", "ho", "hota", "hoti", "hote", "batao", "bataiye", "bata",
  "samjhao", "samjhaiye", "chahiye", "karna", "karo", "kar", "karte", "hum", "aap", "mujhe", "matlab", "kaun", "kon", "kaunsa", "konsa", "kitna", "kitne", "sir", "mam", "ji", "yaar", "bhai",
  "हैं", "है", "क्या", "कैसे", "का", "की", "के", "को", "में", "और", "बताओ", "मतलब",
]);

/** Short forms spelled out, so the search finds the right article ("CTR" → click-through rate). */
const ABBR: Record<string, string> = {
  ctr: "click-through rate", roas: "return on ad spend", cpc: "cost per click", cpm: "cost per mille", roi: "return on investment",
  seo: "search engine optimization", sem: "search engine marketing", smm: "social media marketing", ppc: "pay-per-click",
  cro: "conversion rate optimization", kpi: "performance indicator", cta: "call to action", serp: "search engine results page",
  ga4: "google analytics", gtm: "google tag manager", ugc: "user-generated content", crm: "customer relationship management",
  b2b: "business-to-business", b2c: "business-to-consumer", usp: "unique selling proposition", aeo: "answer engine optimization",
  geo: "generative engine optimization",
};
/** Words too general to decide which article fits. */
const GENERIC = new Set(["digital", "marketing", "work", "works", "working", "online", "best", "types", "type", "example", "examples", "benefits", "benefit", "job", "jobs", "difference", "between", "important", "importance", "process", "strategy", "strategies"]);

export function keywords(text: string): string[] {
  let t = text.toLowerCase().replace(/[’']/g, "").replace(/[^\p{L}\p{M}\p{N}+#.-]+/gu, " ");
  for (const [k, v] of Object.entries(ABBR)) t = t.replace(new RegExp(`\\b${k}\\b`, "g"), v);
  return t.split(/\s+/).map((w) => w.replace(/^[.-]+|[.-]+$/g, "")).filter((w) => w.length > 1 && !STOP.has(w)).slice(0, 10);
}

export function isAboutBriwon(text: string) {
  return /\bbriwon\b|ब्रिवॉन|\b(your|aapke|aapki|aapka|apke|apki|this) (academy|institute|course|courses|program|classes|batch|mentors?|trainers?|centre|center|office)\b|\b(you|aap) (offer|provide|teach|padhate|sikhate|dete)\b/i.test(text);
}

const DM = /\b(marketing|seo|sem|smm|ads?|advertis|google|meta|facebook|instagram|youtube|linkedin|social|content|email|newsletter|analytics|ga4|gtm|tag manager|brand|branding|campaign|website|wordpress|shopify|ecommerce|e-commerce|keyword|backlink|cpc|cpm|ctr|roi|roas|funnel|lead|leads|conversion|landing|copywriting|influencer|affiliate|canva|figma|design|video|editing|reels?|ai|chatgpt|gemini|prompt|freelanc|blog|traffic|serp|ranking|pixel|retarget|remarket|crm|hubspot|automation|whatsapp|geo|aeo|local seo|gmb|business profile)\b/i;
export const isDigitalMarketing = (text: string) => DM.test(text);

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS), next: { revalidate: 86400 } });
    return r.ok ? ((await r.json()) as T) : null;
  } catch { return null; }
}
async function getText(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(TIMEOUT_MS), next: { revalidate: 43200 } });
    return r.ok ? await r.text() : null;
  } catch { return null; }
}

// ---------------------------------------------------------------- Wikipedia

type WikiPage = { title: string; index: number; extract?: string };

/** Picks the result whose title holds the question's specific words (two of them when there are two or more); null when none fits. */
export function pickWikiPage(pages: WikiPage[], words: string[]): WikiPage | null {
  const specific = words.filter((w) => !GENERIC.has(w));
  const use = specific.length ? specific : words;
  const need = Math.min(2, use.length);
  const scored = pages
    .filter((p) => p.extract && p.extract.length > 60 && !/may refer to|refers to:/i.test(p.extract))
    .map((p) => { const title = p.title.toLowerCase(); const hits = use.filter((w) => title.includes(w)).length; return { p, hits, score: hits * 10 - p.index }; })
    .filter((x) => x.hits >= need)
    .sort((a, b) => b.score - a.score);
  return scored[0]?.p ?? null;
}

export function shortExtract(extract: string, sentences = 3) {
  const parts = extract.replace(/\s+/g, " ").replace(/\s*\([^)]*listen[^)]*\)/gi, "").match(/[^.!?।]+[.!?।]+/g) ?? [extract];
  return parts.slice(0, sentences).join(" ").trim().slice(0, 700);
}

async function wikipedia(text: string): Promise<{ text: string; source: string } | null> {
  const words = keywords(text);
  if (!words.length) return null;
  const hindi = /[ऀ-ॿ]/.test(text);
  const host = hindi ? "hi.wikipedia.org" : "en.wikipedia.org";
  const specific = words.filter((w) => !GENERIC.has(w)).join(" ");
  const tries = [...new Set([specific, words.join(" "), ...(isDigitalMarketing(text) && specific ? [`${specific} marketing`, `${specific} advertising`] : [])])].filter(Boolean);
  for (const q of tries) {
    const url = `https://${host}/w/api.php?action=query&format=json&formatversion=2&redirects=1&generator=search&gsrlimit=4&gsrsearch=${encodeURIComponent(q)}&prop=extracts&exintro=1&explaintext=1&exsentences=4`;
    const data = await getJson<{ query?: { pages?: WikiPage[] } }>(url);
    const page = pickWikiPage(data?.query?.pages ?? [], words);
    if (page?.extract) return { text: shortExtract(page.extract), source: `Wikipedia — ${page.title} (${host}/wiki/${encodeURIComponent(page.title.replace(/ /g, "_"))})` };
  }
  return null;
}

// ---------------------------------------------------------------- briwonacademy.com

export type FaqPair = { q: string; a: string };
type SitePage = { url: string; sentences: string[]; faqs: FaqPair[] };
let siteCache: { at: number; pages: SitePage[] } | null = null;

const decode = (t: string) =>
  t.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();

/** Question and answer pairs from FAQPage JSON-LD blocks. */
export function faqPairs(html: string): FaqPair[] {
  const out: FaqPair[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(walk);
    const o = n as Record<string, unknown>;
    const ans = o.acceptedAnswer as { text?: unknown } | undefined;
    if (o["@type"] === "Question" && typeof o.name === "string" && typeof ans?.text === "string") {
      out.push({ q: decode(o.name), a: decode(ans.text) });
    }
    Object.values(o).forEach(walk);
  };
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      walk(JSON.parse(m[1]!));
    } catch {
      /* ignore broken blocks */
    }
  }
  return out;
}

/** The FAQ answer whose question best matches the user's keywords. */
export function bestFaq(pages: { url: string; faqs: FaqPair[] }[], words: string[]) {
  const ws = words.filter((w) => !["briwon", "academy", "institute"].includes(w));
  if (!ws.length) return null;
  let best: { url: string; text: string; score: number } | null = null;
  pages.forEach((p, pi) => {
    for (const f of p.faqs) {
      const q = f.q.toLowerCase();
      const hits = ws.filter((w) => q.includes(w)).length;
      const ansHits = ws.filter((w) => f.a.toLowerCase().includes(w)).length;
      if (!hits) continue;
      const score = hits * 10 + ansHits * 2 + (hits === ws.length ? 10 : 0) - pi * 0.01;
      if (!best || score > best.score) best = { url: p.url, text: f.a, score };
    }
  });
  const need = ws.length === 1 ? 10 : 18;
  return best && (best as { score: number }).score >= need ? (best as { url: string; text: string }) : null;
}

/** Core pages first, the many city landing pages last. */
export function pageRank(url: string) {
  if (/\/faq\/?$/.test(url)) return 0;
  if (/digital-marketing-course-in-/.test(url)) return 3;
  if (/\/blog\/./.test(url)) return 2;
  return 1;
}

export function htmlToSentences(html: string): string[] {
  const text = html
    .replace(/<(script|style|noscript|svg|nav|footer|head)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d|section|article|td|tr)>/gi, ". ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&[a-z]+;/g, " ")
    .replace(/\s+/g, " ");
  return (text.match(/[^.!?]+[.!?]+/g) ?? [])
    .map((s) => s.trim())
    .filter((s) => s.length >= 25 && s.length <= 400 && /[a-z]/i.test(s) && !s.endsWith("?"));
}

async function sitePages() {
  if (siteCache && Date.now() - siteCache.at < 12 * 3600 * 1000) return siteCache.pages;
  const urls = new Set<string>([`${SITE}/`]);
  for (const map of ["/sitemap.xml", "/sitemap_index.xml", "/wp-sitemap.xml", "/page-sitemap.xml"]) {
    const xml = await getText(`${SITE}${map}`);
    for (const m of xml?.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g) ?? []) {
      const u = m[1]!;
      if (u.startsWith(SITE) && !/\.xml$|\/wp-content\/|\/tag\/|\/author\//.test(u)) urls.add(u);
    }
    if (urls.size > 1) break;
  }
  const list = [...urls].sort((a, b) => pageRank(a) - pageRank(b)).slice(0, 20);
  const pages = (await Promise.all(list.map(async (url) => ({ url, html: await getText(url) }))))
    .filter((p): p is { url: string; html: string } => Boolean(p.html))
    .map((p) => ({ url: p.url, sentences: [...new Set(htmlToSentences(p.html))], faqs: faqPairs(p.html) }));
  if (pages.length) siteCache = { at: Date.now(), pages };
  return pages;
}

/** Best few sentences from the academy's pages for the question's keywords. */
export function bestSentences(pages: { url: string; sentences: string[] }[], words: string[]) {
  const ws = words.filter((w) => !["briwon", "academy", "institute"].includes(w));
  if (!ws.length) return null;
  let best: { url: string; text: string; score: number } | null = null;
  for (const p of pages) {
    p.sentences.forEach((s, i) => {
      const low = s.toLowerCase();
      const hits = ws.filter((w) => low.includes(w)).length;
      if (!hits) return;
      const window = p.sentences.slice(i, i + 3).join(" ");
      const score = hits * 10 + (hits === ws.length ? 15 : 0) - i * 0.01;
      if (!best || score > best.score) best = { url: p.url, text: window, score };
    });
  }
  const need = ws.length === 1 ? 10 : 20;
  return best && (best as { score: number }).score >= need ? (best as { url: string; text: string }) : null;
}

async function briwonSite(text: string): Promise<{ text: string; source: string } | null> {
  const pages = await sitePages();
  const words = keywords(text);
  const hit = bestFaq(pages, words) ?? bestSentences(pages, words);
  return hit ? { text: hit.text.slice(0, 700), source: hit.url.replace(/^https?:\/\//, "") } : null;
}

// ---------------------------------------------------------------- what never goes to the web

/** Questions about portal records (someone's phone, fees, attendance…): Wikipedia can't answer them. */
const PORTAL_RECORD = /\b(phone|mobile|number|contact|email|address|fees?|paid|due|baaki|pending|attendance|present|absent|marks?|result|certificate|leave|holiday|chutti|punch|login|password|username|points?|salary|kal|aaj|parso|today|tomorrow|yesterday|student|students|mentor|trainer|admission)\b/i;
export const asksPortalRecord = (text: string) => PORTAL_RECORD.test(text);

/** True when two words in a row match a person's first and last name (e.g. "Aarav Sharma ki fees"). */
export function namesPerson(text: string, fullNames: string[]): boolean {
  const words = text.toLowerCase().replace(/[^\p{L}\s]/gu, " ").split(/\s+/).filter(Boolean);
  const pairs = new Set(words.slice(0, -1).map((w, i) => `${w} ${words[i + 1]}`));
  return fullNames.some((n) => {
    const t = n.toLowerCase().split(/\s+/).filter(Boolean);
    return t.length >= 2 && t.slice(0, -1).some((w, i) => pairs.has(`${w} ${t[i + 1]}`));
  });
}

/** Lowercase letters-only words worth matching against names (safe inside a PostgREST filter). */
export function nameCandidates(text: string): string[] {
  return [...new Set(text.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 3 && !STOP.has(w)))].slice(0, 8);
}

// ---------------------------------------------------------------- entry point

const memo = new Map<string, { text: string; source: string } | null>();

/** A sourced answer from the web, or null. Briwon questions only use the academy's own website. */
export async function webAnswer(question: string): Promise<string | null> {
  const key = question.trim().toLowerCase();
  if (key.length < 3) return null;
  let found = memo.get(key);
  if (found === undefined) {
    found = isAboutBriwon(question) ? await briwonSite(question) : (await wikipedia(question)) ?? (isDigitalMarketing(question) ? null : await briwonSite(question));
    if (memo.size > 300) memo.clear();
    memo.set(key, found);
  }
  if (!found) return null;
  return `I looked this up for you:\n\n${found.text}\n\nSource: ${found.source}`;
}

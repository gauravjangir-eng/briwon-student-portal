/**
 * The free inbuilt matcher behind Briwon AI: no external AI, no API key, no billing.
 * It normalises the question (English, Hinglish and common Hindi words), scores every knowledge
 * base entry by keyword and phrase overlap, and returns the best entry only when it clearly fits.
 * Otherwise the assistant says the information is not available, instead of guessing.
 */
import { SYNONYMS, type KbAudience, type KbEntry } from "./academy-kb";

export type Role = "admin" | "trainer" | "student";

const STOPWORDS = new Set([
  "a", "an", "the", "is", "are", "was", "be", "to", "of", "in", "on", "for", "and", "or", "me", "my", "i", "you", "your", "it", "this", "that",
  "do", "does", "can", "could", "would", "should", "will", "please", "pls", "plz", "tell", "about", "with", "at", "by", "from", "we", "our", "us",
  "hai", "hain", "ka", "ki", "ke", "ko", "se", "me", "mein", "mai", "kya", "kaise", "kab", "aur", "ya", "bhi", "toh", "to", "ho", "hota", "hoti",
  "batao", "bataiye", "bataye", "bata", "samjhao", "chahiye", "karna", "karo", "kar", "karu", "karun", "kare", "hum", "ham", "aap", "ap", "main", "mujhe",
  "what", "how", "why", "where", "when", "which", "who", "explain", "know", "want", "need", "get", "give", "some", "any", "there", "here", "also", "just", "much", "many",
  "sir", "mam", "maam", "hello", "hi", "hey", "ji", "yaar", "bhai",
]);

/** Lower case, punctuation removed, synonyms mapped to one form, simple plural stripping. */
export function normalize(text: string): string {
  const words = text
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{M}\p{N}%+]+/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map(canonical);
  return words.join(" ");
}

function canonical(w: string): string {
  if (SYNONYMS[w]) return SYNONYMS[w]!;
  // "courses" -> "course", but leave short words and words like "ads", "class", "fees", "process" alone.
  if (/^[a-z]{5,}s$/.test(w) && !/(ss|us|is|ees)$/.test(w)) {
    const s = w.slice(0, -1);
    return SYNONYMS[s] ?? s;
  }
  return w;
}

export function tokens(text: string): string[] {
  return normalize(text).split(" ").filter((t) => t && !STOPWORDS.has(t));
}

type Prepared = { entry: KbEntry; phrases: string[][]; titleTokens: Set<string> };
const prepCache = new WeakMap<KbEntry, Prepared>();
function prepare(entry: KbEntry): Prepared {
  let p = prepCache.get(entry);
  if (!p) {
    p = {
      entry,
      // Duplicates (e.g. "course" and "courses" after normalising) would count twice, so keep each once.
      phrases: [...new Set(entry.keywords.map((k) => normalize(k)).filter(Boolean))].map((k) => k.split(" ")),
      titleTokens: new Set(tokens(entry.title)),
    };
    prepCache.set(entry, p);
  }
  return p;
}

function containsPhrase(words: string[], phrase: string[]) {
  outer: for (let i = 0; i + phrase.length <= words.length; i++) {
    for (let j = 0; j < phrase.length; j++) if (words[i + j] !== phrase[j]) continue outer;
    return true;
  }
  return false;
}

export function scoreEntry(question: string, entry: KbEntry): number {
  const words = normalize(question).split(" ").filter(Boolean);
  const content = new Set(words.filter((w) => !STOPWORDS.has(w)));
  const p = prepare(entry);
  let score = 0;
  for (const phrase of p.phrases) {
    if (phrase.length > 1) {
      if (containsPhrase(words, phrase)) score += 3 * phrase.length;
      else {
        // Partial credit for multi-word keywords when the meaningful words are present in any order.
        const meaningful = phrase.filter((w) => !STOPWORDS.has(w));
        if (meaningful.length > 1 && meaningful.every((w) => content.has(w))) score += 2 * meaningful.length;
      }
    } else if (!STOPWORDS.has(phrase[0]!) && content.has(phrase[0]!)) {
      score += 3;
    }
  }
  for (const t of p.titleTokens) if (content.has(t)) score += 1;
  return score;
}

export function visibleTo(audience: KbAudience, role: Role) {
  return audience === "all" || (audience === "student" ? role === "student" : role !== "student");
}

export type Match = { entry: KbEntry; score: number };

/** Minimum score for a confident answer: one strong keyword (3) plus some support, or one phrase. */
export const MIN_SCORE = 4;

/** Best entries for a question, highest score first. Only entries visible to the role are searched. */
export function rankEntries(question: string, entries: KbEntry[], role: Role, limit = 4): Match[] {
  return entries
    .filter((e) => visibleTo(e.audience, role))
    .map((entry) => ({ entry, score: scoreEntry(question, entry) }))
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function bestMatch(question: string, entries: KbEntry[], role: Role): { best: Match | null; others: Match[] } {
  const ranked = rankEntries(question, entries, role);
  const top = ranked[0];
  if (!top || top.score < MIN_SCORE) return { best: null, others: ranked.filter((m) => m.score >= 3).slice(0, 3) };
  return { best: top, others: ranked.slice(1).filter((m) => m.score >= Math.max(MIN_SCORE, top.score * 0.6)).slice(0, 2) };
}

/** Merges admin-saved entries over the built-in ones (same slug replaces). Inactive saved entries hide the built-in one. */
export function mergeEntries(builtin: KbEntry[], saved: (KbEntry & { isActive?: boolean })[]): KbEntry[] {
  const bySlug = new Map(builtin.map((e) => [e.slug, e] as const));
  for (const s of saved) {
    if (s.isActive === false) bySlug.delete(s.slug);
    else bySlug.set(s.slug, { slug: s.slug, title: s.title, keywords: s.keywords, answer: s.answer, audience: s.audience, related: bySlug.get(s.slug)?.related });
  }
  return [...bySlug.values()];
}

/**
 * Splits the admin portal guide (Markdown with ## / ### headings) into entries for staff, so
 * "how do I…" questions from admins and trainers are answered from the same guide.
 */
export function guideEntries(guide: string): KbEntry[] {
  const out: KbEntry[] = [];
  let title = "";
  let body: string[] = [];
  const flush = () => {
    const text = body.join("\n").trim();
    if (title && text && !/^#?\s*Briwon Academy Student Portal/i.test(title)) {
      const clean = title.replace(/\s*\(\/[^)]*\)\s*/g, " ").trim();
      out.push({
        slug: `guide-${clean.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`,
        title: clean,
        keywords: [clean, ...clean.split(/[,&/]| and /i).map((s) => s.trim()).filter((s) => s.length > 2), ...tokens(clean).filter((t) => t.length > 2)],
        answer: linkifyPaths(text),
        audience: "staff",
      });
    }
    body = [];
  };
  for (const line of guide.split("\n")) {
    const h = line.match(/^#{2,3}\s+(.*)$/);
    if (h) { flush(); title = h[1]!.trim(); } else body.push(line);
  }
  flush();
  return out;
}

/** "Fees (/admin/fees)" → "[Fees](/admin/fees)", so guide answers link to the page. */
function linkifyPaths(text: string) {
  return text.replace(/([A-Z][A-Za-z&' ]{1,40}?) \((\/[a-z0-9/?=&-]+)\)/g, "[$1]($2)");
}

/** True when the message asks how to do something (a how-to), rather than asking for data or an action. */
export function isHowTo(text: string) {
  return /\b(how|kaise|kese|kaisey|steps?|process|procedure|explain|samjhao|guide|tarika|kya hai|what is|what are|meaning|matlab)\b|कैसे|क्या है/i.test(text);
}

/** Admin asks for live numbers ("how many students", "pending fees kitni hai"), not how a page works. */
export function asksForNumbers(text: string) {
  const t = text.toLowerCase();
  if (/\b(course|program|programme)\b/.test(t)) return false;
  if (/\b(how many|kitne|kitni|kitna|total|count|number of)\b|कितने|कितनी/.test(t)) return true;
  return /\b(pending|outstanding|overdue|due|baaki|baki|collected|collection)\b/.test(t) && /\b(fees?|payments?)\b|फीस/.test(t) && !/\b(how (do|to|can)|kaise)\b/.test(t);
}

/** True when the message is about the person's own records ("my attendance", "meri fees"). */
export function isPersonal(text: string) {
  return /\b(my|mine|meri|mera|mere|mujhe|mujhko|i have|have i|am i|do i have|apni|apna|apne)\b|मेरी|मेरा|मेरे|मुझे/i.test(text);
}

export function isGreeting(text: string) {
  const t = normalize(text).trim();
  return /^(hi|hello|hey|hii+|namaste|namaskar|good (morning|afternoon|evening)|hola|नमस्ते|हेलो)( (there|ji|sir|mam|briwon|assistant))?$/.test(t);
}

export function isThanks(text: string) {
  return /^(thanks?|thank you|thx|ty|dhanyavad|dhanyawad|shukriya|ok(ay)?( thanks?)?|great|nice|good|धन्यवाद|शुक्रिया)[\s!.]*$/i.test(text.trim());
}

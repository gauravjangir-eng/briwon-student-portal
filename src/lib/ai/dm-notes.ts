/**
 * Turns the Digital Marketing A to Z notes (dm-notes-text.ts) and the academy's institutional
 * knowledge base (briwon-kb-text.ts) into knowledge base entries that Briwon AI searches for every
 * role (admin, mentor, student). One entry per "##" answer.
 */
import type { KbEntry } from "./academy-kb";
import { BRIWON_KB } from "./briwon-kb-text";
import { DM_NOTES } from "./dm-notes-text";
import { tokens } from "./matcher";

const splitKeywords = (s: string | undefined) => (s ?? "").split(",").map((k) => k.trim()).filter(Boolean);

export function notesEntries(text: string, prefix = "dm-notes", withContents = true): KbEntry[] {
  const out: KbEntry[] = [];
  const chapters: string[] = [];
  let chapterKeywords: string[] = [];
  let current: { num: string; title: string; keywords: string[]; body: string[] } | null = null;
  const flush = () => {
    if (!current) return;
    const answer = current.body.join("\n").trim();
    if (answer) {
      out.push({
        slug: `${prefix}-${current.num.replace(/\./g, "-")}`,
        title: current.title,
        keywords: [...new Set([tokens(current.title).join(" "), ...current.keywords])].filter(Boolean),
        answer,
        audience: "all",
      });
    }
    current = null;
  };
  for (const line of text.split("\n")) {
    const chapter = line.match(/^#\s+([^|]+?)\s*(?:\|\s*(.*))?$/);
    const section = line.match(/^##\s+(\d+(?:\.\d+)?)\s+([^|]+?)\s*(?:\|\s*(.*))?$/);
    if (section) {
      flush();
      current = { num: section[1]!, title: section[2]!, keywords: [...splitKeywords(section[3]), ...chapterKeywords], body: [] };
      chapterKeywords = [];
    } else if (chapter) {
      flush();
      chapters.push(chapter[1]!);
      chapterKeywords = [chapter[1]!, ...splitKeywords(chapter[2])];
    } else if (current) {
      current.body.push(line);
    }
  }
  flush();
  if (!withContents) return out;
  out.unshift({
    slug: "dm-notes-contents",
    title: "Digital Marketing A to Z notes: what do they cover?",
    keywords: ["notes", "dm notes", "digital marketing notes", "study material", "a to z", "a to z notes", "chapters", "chapter list", "padhne ke liye", "notes chahiye", "syllabus notes"],
    answer: `Briwon AI has the **Digital Marketing – Complete A to Z Notes** (Beginner to Advanced), ${chapters.length} chapters:\n\n${chapters
      .map((c, i) => `${i + 1}. ${c}`)
      .join("\n")}\n\nAsk about any topic, for example "What is On-Page SEO?", "CTR formula", "Meta Pixel kya hai" or "SWOT analysis".`,
    audience: "all",
  });
  return out;
}

export const DM_NOTES_KB: KbEntry[] = notesEntries(DM_NOTES);

/** The academy's institutional knowledge base (design, video, AI, courses, career, Briwon AI). */
export const BRIWON_NOTES_KB: KbEntry[] = notesEntries(BRIWON_KB, "briwon-kb", false);

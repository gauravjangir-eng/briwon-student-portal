import { describe, expect, it } from "vitest";
import { BUILTIN_KB } from "./academy-kb";
import { BRIWON_NOTES_KB, DM_NOTES_KB } from "./dm-notes";
import { PORTAL_KNOWLEDGE } from "./knowledge";
import { bestMatch, guideEntries } from "./matcher";

const ALL = [...BUILTIN_KB, ...guideEntries(PORTAL_KNOWLEDGE), ...BRIWON_NOTES_KB, ...DM_NOTES_KB];
const slugFor = (q: string, role: "student" | "trainer" | "admin" = "student") => bestMatch(q, ALL, role).best?.entry.slug ?? null;

describe("Digital Marketing A to Z notes", () => {
  it("loads every chapter with unique slugs", () => {
    expect(DM_NOTES_KB.length).toBeGreaterThan(60);
    expect(new Set(ALL.map((e) => e.slug)).size).toBe(ALL.length);
    expect(DM_NOTES_KB[0]!.answer).toContain("30 chapters");
    for (const e of DM_NOTES_KB) expect(e.audience).toBe("all");
  });

  it.each([
    ["Digital marketing notes do", "dm-notes-contents"],
    ["What are the objectives of digital marketing?", "dm-notes-1-2"],
    ["traditional marketing vs digital marketing", "dm-notes-1-3"],
    ["advantages of digital marketing", "dm-notes-1-4"],
    ["disadvantages of digital marketing", "dm-notes-1-5"],
    ["What is SEM?", "dm-notes-2-2"],
    ["PPC kya hai", "dm-notes-2-4"],
    ["How do search engines work?", "dm-notes-3-2"],
    ["What is on page SEO?", "dm-notes-3-3"],
    ["off page seo kya hai", "dm-notes-3-4"],
    ["What is technical SEO?", "dm-notes-3-5"],
    ["types of keywords", "dm-notes-3-7"],
    ["What is LLMO?", "dm-notes-4-1"],
    ["difference between SEO GEO and AEO", "dm-notes-4-5"],
    ["reach vs impressions", "dm-notes-5-5"],
    ["Google Ads campaign types", "dm-notes-6-1"],
    ["keyword match types in google ads", "dm-notes-6-4"],
    ["bidding strategies", "dm-notes-6-5"],
    ["What is lookalike audience?", "dm-notes-7-4"],
    ["ABO vs CBO", "dm-notes-7-6"],
    ["Meta Pixel kya hai", "dm-notes-7-8"],
    ["What is Conversions API?", "dm-notes-7-9"],
    ["GA4 events types", "dm-notes-8-3"],
    ["What is DataLayer?", "dm-notes-9-4"],
    ["GTM triggers", "dm-notes-9-3"],
    ["content strategy", "dm-notes-10-4"],
    ["email marketing open rate", "dm-notes-11-3"],
    ["affiliate marketing kya hai", "dm-notes-12-1"],
    ["types of influencers", "dm-notes-13-1"],
    ["What is a landing page?", "dm-notes-14-4"],
    ["What is CRO?", "dm-notes-16-1"],
    ["What is A/B testing?", "dm-notes-16-3"],
    ["TOFU MOFU BOFU", "dm-notes-17-1"],
    ["What is CRM?", "dm-notes-19-1"],
    ["What is SWOT analysis?", "dm-notes-23-4"],
    ["customer persona kya hota hai", "dm-notes-24-3"],
    ["STP marketing", "dm-notes-24-4"],
    ["SMART goals", "dm-notes-25-3"],
    ["What is USP?", "dm-notes-22-3"],
    ["DPDP act", "dm-notes-26-1"],
    ["CTR formula", "dm-notes-29-1"],
    ["CPL kya hai", "dm-notes-15-1"],
    ["What is ROI?", "dm-notes-15-1"],
    ["What is Google Ads?", "dm-notes-6-1"],
    ["Meta Ads kya hai", "dm-notes-7-1"],
    ["What is GTM?", "dm-notes-9-1"],
    ["career options in digital marketing", "dm-notes-28-1"],
    ["ecommerce marketing kya hai", "dm-notes-20-1"],
    ["ROAS kaise calculate kare", "dm-notes-29-1"],
    ["complete digital marketing workflow", "dm-notes-30-1"],
  ])("%s → %s", (q, slug) => {
    expect(slugFor(q)).toBe(slug);
  });

  it("keeps the academy's own answers first for course questions", () => {
    expect(slugFor("What is Digital Marketing?")).toBe("digital-marketing");
    expect(slugFor("What is SEO?")).toBe("seo");
    expect(slugFor("What courses are available?")).toBe("courses");
  });

  it.each(["admin", "trainer", "student"] as const)("%s gets the notes", (role) => {
    expect(slugFor("Meta Pixel kya hai", role)).toBe("dm-notes-7-8");
  });
});

import { describe, expect, it } from "vitest";
import { BUILTIN_KB } from "./academy-kb";
import { BRIWON_NOTES_KB, DM_NOTES_KB } from "./dm-notes";
import { PORTAL_KNOWLEDGE } from "./knowledge";
import { bestMatch, guideEntries } from "./matcher";

const ALL = [...BUILTIN_KB, ...guideEntries(PORTAL_KNOWLEDGE), ...BRIWON_NOTES_KB, ...DM_NOTES_KB];
const slugFor = (q: string, role: "student" | "trainer" | "admin" = "student") => bestMatch(q, ALL, role).best?.entry.slug ?? null;

describe("Briwon Academy institutional knowledge base", () => {
  it("is for every role, with unique slugs", () => {
    expect(BRIWON_NOTES_KB.length).toBeGreaterThan(30);
    expect(new Set(ALL.map((e) => e.slug)).size).toBe(ALL.length);
    for (const e of BRIWON_NOTES_KB) expect(e.audience).toBe("all");
  });

  it.each([
    ["What are Briwon's core learning areas?", "briwon-kb-1-1"],
    ["learning philosophy of briwon", "briwon-kb-1-2"],
    ["What is ADM-3M?", "briwon-kb-2-1"],
    ["DCM-6M me kitne modules hai", "briwon-kb-2-1"],
    ["Which course should I choose?", "briwon-kb-2-2"],
    ["kaunsa course lu", "briwon-kb-2-2"],
    ["What are UTM parameters?", "briwon-kb-3-2"],
    ["keyword clustering", "briwon-kb-3-3"],
    ["Can SEO guarantee ranking?", "briwon-kb-3-4"],
    ["What is color theory?", "briwon-kb-4-2"],
    ["kerning and leading", "briwon-kb-4-3"],
    ["visual hierarchy and white space", "briwon-kb-4-4"],
    ["brand identity design", "briwon-kb-4-5"],
    ["Photoshop vs Illustrator", "briwon-kb-4-7"],
    ["graphic design workflow", "briwon-kb-4-8"],
    ["frame rate and aspect ratio", "briwon-kb-5-1"],
    ["color correction vs color grading", "briwon-kb-5-2"],
    ["After Effects kya hai", "briwon-kb-5-4"],
    ["video editing workflow", "briwon-kb-5-5"],
    ["What is AI?", "briwon-kb-6-1"],
    ["What is prompt engineering?", "briwon-kb-6-2"],
    ["prompt kaise likhe", "briwon-kb-6-2"],
    ["What are webhooks?", "briwon-kb-6-3"],
    ["How do I write a resume?", "briwon-kb-14-1"],
    ["How to start freelancing?", "briwon-kb-14-3"],
    ["interview preparation tips", "briwon-kb-14-4"],
    ["What can Briwon AI do?", "briwon-kb-15-1"],
  ])("%s → %s", (q, slug) => {
    expect(slugFor(q)).toBe(slug);
  });

  it("keeps the portal's own answers for portal questions", () => {
    expect(slugFor("How do I mark attendance?")).toBe("mark-attendance");
    expect(slugFor("What are the certificate eligibility rules?")).toBe("certificate-rules");
    expect(slugFor("Forgot password")).toBe("login");
    expect(slugFor("What courses are available?")).toBe("courses");
  });

  it.each(["admin", "trainer", "student"] as const)("%s can ask", (role) => {
    expect(slugFor("What is color theory?", role)).toBe("briwon-kb-4-2");
  });
});

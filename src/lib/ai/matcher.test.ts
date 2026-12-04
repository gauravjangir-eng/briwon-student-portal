import { describe, expect, it } from "vitest";
import { BUILTIN_KB } from "./academy-kb";
import { PORTAL_KNOWLEDGE } from "./knowledge";
import { asksForNumbers, bestMatch, guideEntries, isGreeting, isHowTo, isPersonal, mergeEntries, normalize } from "./matcher";

const ALL = [...BUILTIN_KB, ...guideEntries(PORTAL_KNOWLEDGE)];
const slugFor = (q: string, role: "admin" | "trainer" | "student" = "student") => bestMatch(q, ALL, role).best?.entry.slug ?? null;

describe("Briwon Academy knowledge base", () => {
  it("has unique slugs and no invented fees or guarantees", () => {
    const slugs = BUILTIN_KB.map((e) => e.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const e of BUILTIN_KB) {
      expect(e.answer).not.toMatch(/₹\s?\d|rs\.?\s?\d|\d+\s?(lakh|lpa)|100% placement|placement guaranteed|guaranteed placement/i);
    }
    expect(BUILTIN_KB.find((e) => e.slug === "placement")!.answer).toMatch(/not a job guarantee/i);
    expect(BUILTIN_KB.find((e) => e.slug === "fees")!.needsInfo).toBe(true);
  });

  it.each([
    ["What is Briwon Academy?", "about"],
    ["What courses are available?", "courses"],
    ["What is Digital Marketing?", "digital-marketing"],
    ["What is Performance Marketing?", "performance-marketing"],
    ["What is Graphic Designing?", "graphic-design"],
    ["What is Video Editing?", "video-editing"],
    ["How do I log in to the Student Portal?", "login"],
    ["How do I mark attendance?", "mark-attendance"],
    ["How do I submit an assignment?", "submit-assignment"],
    ["How can I check my progress?", "check-progress"],
    ["How do I contact the Academy?", "contact"],
    ["course ki fees kitni hai", "fees"],
    ["placement guarantee hai kya", "placement"],
    ["kitne mahine ka course hai", "duration"],
    ["attendance kaise lagaye", "mark-attendance"],
    ["अटेंडेंस कैसे लगाएं", "mark-attendance"],
    ["batch timing kya hai", "batch-timings"],
  ])("answers %s", (q, slug) => {
    expect(slugFor(q)).toBe(slug);
  });

  it("answers SEO, GEO and AEO together", () => {
    const r = bestMatch("What is SEO, GEO, and AEO?", ALL, "student");
    expect([r.best!.entry.slug, ...r.others.map((o) => o.entry.slug)]).toEqual(expect.arrayContaining(["seo", "geo", "aeo"]));
  });

  it("does not answer questions outside the knowledge base", () => {
    for (const q of ["What is the capital of France?", "who is the prime minister", "what is quantum physics", "write me a poem"]) {
      expect(slugFor(q)).toBeNull();
    }
  });

  it("answers staff how-tos from the admin guide, and hides it from students", () => {
    expect(slugFor("How do I create a batch?", "admin")).toBe("guide-create-a-batch");
    expect(slugFor("How do I manage fees?", "admin")).toBe("guide-manage-fees");
    expect(slugFor("How do I create a batch?", "student")).toBeNull();
  });

  it("lets an admin entry replace or hide a built-in answer", () => {
    const merged = mergeEntries(BUILTIN_KB, [
      { slug: "fees", title: "Course fees", keywords: ["fees"], answer: "Admin fee text", audience: "all" },
      { slug: "awards", title: "x", keywords: [], answer: "x", audience: "all", isActive: false },
    ]);
    expect(merged.find((e) => e.slug === "fees")!.answer).toBe("Admin fee text");
    expect(merged.some((e) => e.slug === "awards")).toBe(false);
  });

  it("normalises Hinglish and Hindi words", () => {
    expect(normalize("Meri HAJRI kitni hai?")).toBe("meri attendance kitni hai");
    expect(normalize("फीस")).toBe("fees");
    expect(isHowTo("attendance kaise lagaye")).toBe(true);
    expect(isPersonal("meri attendance batao")).toBe(true);
    expect(isPersonal("How do I submit an assignment?")).toBe(false);
    expect(isGreeting("Hello")).toBe(true);
    expect(isGreeting("hello what is seo")).toBe(false);
  });
});

describe("asksForNumbers", () => {
  it("treats count and pending-fee questions as live numbers", () => {
    for (const q of ["How many students are there?", "kitne students hai", "Show me pending fees", "outstanding fees", "fees kitni baaki hai", "total batches"]) expect(asksForNumbers(q), q).toBe(true);
  });
  it("leaves how-to and course questions to the knowledge base", () => {
    for (const q of ["How do I record a fee payment?", "What is the course fee?", "How many months is the program?", "attendance kaise lagaye?"]) expect(asksForNumbers(q), q).toBe(false);
  });
});

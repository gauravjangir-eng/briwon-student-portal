import { describe, expect, it } from "vitest";
import { BUILTIN_KB } from "./academy-kb";
import { BRIWON_NOTES_KB, DM_NOTES_KB } from "./dm-notes";
import { PORTAL_KNOWLEDGE } from "./knowledge";
import { bestMatch, guideEntries } from "./matcher";

const ALL = [...BUILTIN_KB, ...guideEntries(PORTAL_KNOWLEDGE), ...BRIWON_NOTES_KB, ...DM_NOTES_KB];
const slugFor = (q: string, role: "student" | "trainer" | "admin" = "student") => bestMatch(q, ALL, role).best?.entry.slug ?? null;

describe("questions about Briwon Academy (English and Hinglish)", () => {
  it.each([
    ["Is the training online or offline?", "mode"],
    ["online class hoti hai kya", "mode"],
    ["Can I get a free demo class?", "demo"],
    ["demo class milegi?", "demo"],
    ["Who is the founder of Briwon?", "founder"],
    ["Aman Gupta kaun hai", "founder"],
    ["Which tools will I learn?", "tools"],
    ["kaunse tools sikhaoge", "tools"],
    ["What is the syllabus?", "curriculum"],
    ["Which companies hire Briwon students?", "hiring-partners"],
    ["Do I need a marketing background?", "no-background"],
    ["mujhe kuch nahi aata, beginner hu, join kar sakta hu?", "no-background"],
    ["Is this useful for my own business?", "business-owners"],
    ["Will I work on real projects?", "real-projects"],
    ["Who are the trainers?", "trainers"],
    ["What is Briwon Certified Digital Marketer?", "briwon-certificate"],
    ["Why should I choose Briwon Academy?", "why-briwon"],
    ["What is the WhatsApp number?", "whatsapp"],
    ["Do I need a laptop?", "laptop"],
    ["Hindi medium me padhate ho?", "teaching-language"],
    ["What is the refund policy?", "refund"],
    ["Where is Briwon Academy?", "location"],
    ["kitni fees hai", "fees"],
    ["What services does Briwon Academy offer?", "services"],
    ["briwon kya services deta hai", "services"],
    ["What is the vision of Briwon Academy?", "vision"],
    ["Learn Create and Grow ka matlab", "vision"],
    ["What are the future plans of Briwon?", "future-plans"],
    ["upcoming courses kaunse hai", "future-plans"],
    ["Do you do corporate training?", "corporate-training"],
    ["Is there personality development training?", "personality-development"],
    ["communication skills sikhate ho?", "personality-development"],
    ["What career support do you give?", "career-support"],
    ["mock interview aur resume me help milegi?", "career-support"],
    ["Can Briwon manage social media for my business as an agency?", "creative-services"],
    ["What is Briwon Academy?", "about"],
    ["Does Briwon offer social media management services for businesses?", "creative-services"],
    ["Do you teach DaVinci Resolve?", "video-editing"],
  ])("%s → %s", (q, slug) => {
    expect(slugFor(q)).toBe(slug);
  });
});

describe("academy overview reaches every role", () => {
  it.each(["admin", "trainer", "student"] as const)("%s can ask about services, vision and future plans", (role) => {
    expect(slugFor("What services does Briwon Academy offer?", role)).toBe("services");
    expect(slugFor("What is the vision of Briwon Academy?", role)).toBe("vision");
    expect(slugFor("What are the future plans of Briwon?", role)).toBe("future-plans");
  });
});

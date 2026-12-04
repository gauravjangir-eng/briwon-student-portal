import { describe, expect, it } from "vitest";
import { BUILTIN_KB } from "./academy-kb";
import { PORTAL_KNOWLEDGE } from "./knowledge";
import { bestMatch, guideEntries } from "./matcher";

const ALL = [...BUILTIN_KB, ...guideEntries(PORTAL_KNOWLEDGE)];
const slugFor = (q: string) => bestMatch(q, ALL, "student").best?.entry.slug ?? null;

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
  ])("%s → %s", (q, slug) => {
    expect(slugFor(q)).toBe(slug);
  });
});

import { describe, expect, it } from "vitest";
import { asksPortalRecord, bestFaq, bestSentences, faqPairs, htmlToSentences, keywords, nameCandidates, namesPerson, pageRank, pickWikiPage } from "./web-answer";
import { speechChunks, toSpeakable } from "@/components/assistant/speech";

const FAQ_HTML = `<html><head><script type="application/ld+json">${JSON.stringify({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    { "@type": "Question", name: "Are there EMI or installment options?", acceptedAnswer: { "@type": "Answer", text: "Yes. We offer flexible payment plans including EMI options." } },
    { "@type": "Question", name: "What are the course fees?", acceptedAnswer: { "@type": "Answer", text: "Fees vary by program and batch. A counsellor will walk you through the fee structure." } },
  ],
})}</script></head><body><p>Are there EMI options?</p><p>We teach SEO, Google Ads and Meta Ads with live projects.</p></body></html>`;

describe("web answer helpers", () => {
  it("reads FAQ answers from JSON-LD", () => {
    const faqs = faqPairs(FAQ_HTML);
    expect(faqs).toHaveLength(2);
    expect(bestFaq([{ url: "https://briwonacademy.com/faq", faqs }], keywords("Briwon me EMI option hai kya"))?.text).toMatch(/EMI options/);
    expect(bestFaq([{ url: "x", faqs }], keywords("course fees kitni hai"))?.text).toMatch(/Fees vary/);
    expect(bestFaq([{ url: "x", faqs }], keywords("placement guarantee"))).toBeNull();
  });

  it("skips echoed questions in page sentences", () => {
    const s = htmlToSentences(FAQ_HTML);
    expect(s.some((x) => x.endsWith("?"))).toBe(false);
    expect(bestSentences([{ url: "x", sentences: s }], keywords("do you teach google ads"))?.text).toMatch(/Google Ads/);
  });

  it("ranks core pages before city pages", () => {
    const urls = ["https://b.com/digital-marketing-course-in-jaipur", "https://b.com/about", "https://b.com/faq"];
    expect(urls.sort((a, b) => pageRank(a) - pageRank(b))[0]).toMatch(/faq$/);
  });

  it("picks the right Wikipedia page for abbreviations", () => {
    const pages = [
      { title: "Marketing communications", index: 1, extract: "Marketing communications are the messages and media a business uses to reach its market." },
      { title: "Click-through rate", index: 2, extract: "Click-through rate is the ratio of users who click a link to the number who see it." },
    ];
    expect(pickWikiPage(pages as never, keywords("what is CTR"))?.title).toBe("Click-through rate");
  });
});

describe("questions that never go to the web", () => {
  it("spots portal records", () => {
    expect(asksPortalRecord("Aarav Sharma ka phone number")).toBe(true);
    expect(asksPortalRecord("kal holiday hai kya")).toBe(true);
    expect(asksPortalRecord("what is SEO")).toBe(false);
    expect(asksPortalRecord("explain google tag manager")).toBe(false);
  });
  it("spots people in the portal", () => {
    const names = ["Aarav Sharma", "Diya Patel", "Ananya Mehta"];
    expect(namesPerson("Aarav Sharma kaun hai", names)).toBe(true);
    expect(namesPerson("diya patel kaisi hai", names)).toBe(true);
    expect(namesPerson("what is search engine optimization", names)).toBe(false);
    expect(namesPerson("sharma aarav", names)).toBe(false);
  });
  it("keeps name candidates filter-safe", () => {
    expect(nameCandidates("Aarav, Sharma's (x),dob!")).toEqual(["aarav", "sharma", "dob"]);
  });
});

describe("speech text", () => {
  it("makes text sound natural", () => {
    const t = toSpeakable("**Briwon** fees: ₹25,000 via UPI — see https://x.com 🎉");
    expect(t).toContain("Bri-won");
    expect(t).toContain("25000 rupees");
    expect(t).not.toMatch(/https|\*|🎉/);
  });
  it("splits long text into short chunks", () => {
    const chunks = speechChunks("This is one sentence. ".repeat(40));
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.length <= 220)).toBe(true);
  });
});

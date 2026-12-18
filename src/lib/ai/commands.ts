/**
 * Reads admin commands ("Rahul ko 10 bonus points do", "aaj sab present, Amit absent",
 * "post an announcement for students: …") without any external AI. These functions only parse
 * text: they never touch the database and never save anything. The route turns their result into
 * a confirmation card, and only the admin's "Confirm & save" makes a change.
 */
import { isHowTo } from "./matcher";
import type { ProposalKind } from "./proposals";

export type AttendanceStatus = "present" | "late" | "absent" | "excused";

/** Which action, if any, the message asks for. How-to questions are never actions. */
export function detectAction(text: string): ProposalKind | null {
  const t = text.toLowerCase();
  if (isHowTo(t) && !/\b(lagao|lagado|laga do|kar do|karo|do)\b\s*$/.test(t)) return null;
  const verb = /\b(give|award|add|grant|de|do|dedo|de do|dena|dijiye|dijie|send|post|publish|bhejo|bhej|daalo|dalo|daal|create|make|mark|lagao|lagado|laga|save|karo|kar do|admit|enroll|enrol|register)\b|दो|लगाओ|भेजो|करो/;
  if (/\b(punch|punch in|punchin|check ?in)\b|पंच/.test(t) && !/\b(rule|rules|kya hai|what is)\b/.test(t)) return "punch_in";
  if (/\b(leave|leaves|chhutti|chutti|chuttee)\b|छुट्टी/.test(t) && /\b(approve|approved|reject|rejected|accept|manzoor|manjoor|decline|refuse|na manzoor)\b/.test(t)) return "review_leave";
  if (/\b(leave|chhutti|chutti|chuttee)\b|छुट्टी/.test(t) && /\b(chahiye|chaiye|apply|lena|leni|lunga|lungi|want|need|request|dedo|de do|grant|chahta|chahti|mangni)\b|चाहिए/.test(t)) return "request_leave";
  if (/\b(fee|fees|payment|paisa|paise|jama|deposit)\b|फीस/.test(t) && /\d{3,}/.test(t.replace(/\bbri-\d{4}-\d{3,5}\b/g, " ")) && /\b(record|jama|add|receive|received|mila|mile|li|liya|le li|paid|pay|save|karo|kar do|kiya|ki|di|diya|de di|submit)\b|जमा/.test(t)) return "record_payment";
  if (/\b(bonus|points?|pts)\b|पॉइंट|बोनस/.test(t) && /\d/.test(t) && verb.test(t)) return "award_points";
  if (/\b(announcement|announce|notice|ghoshna)\b|घोषणा|अनाउंसमेंट/.test(t) && (verb.test(t) || /\b(announcement|notice)\b[^:]{0,40}:\s*\S/.test(t))) return "announcement";
  if (/\b(admit|admission|enroll|enrol|new student|naya student|add (a )?student|register)\b/.test(t) && (/@/.test(t) || /\d{10}/.test(t.replace(/[\s-]/g, "")) || /\b(admit|enroll|enrol)\s+[a-z]/.test(t))) return "admit_student";
  if (/\b(attendance|attendence|hajri|haziri|hazri)\b|अटेंडेंस|हाजिरी/.test(t) && verb.test(t)) return "mark_attendance";
  if (/\b(present|absent|late)\b|प्रेजेंट|एब्सेंट/.test(t) && /\b(mark|everyone|everybody|all|sab|sabhi|baaki|baki|rest|aaj|today)\b/.test(t)) return "mark_attendance";
  return null;
}

// ---------------------------------------------------------------- bonus points

export type PointsCommand = { points: number | null; reason: string | null; studentCode: string | null; nameQuery: string };

const POINT_FILLER = new Set([
  "give", "award", "add", "grant", "de", "do", "dedo", "dena", "dijiye", "dijie", "please", "pls", "plz", "bonus", "points", "point", "pts", "to", "ko", "for", "student",
  "the", "a", "an", "him", "her", "ne", "ke", "ki", "liye", "kyunki", "kyuki", "because", "reason", "aaj", "today", "send", "deni", "hai", "he", "she", "ji",
]);

export function parsePointsCommand(text: string): PointsCommand {
  const raw = text.replace(/\s+/g, " ").trim();
  const code = raw.match(/\bBRI-\d{4}-\d{3,5}\b/i)?.[0]?.toUpperCase() ?? null;
  const num = raw.replace(/\bBRI-\d{4}-\d{3,5}\b/gi, " ").match(/(\d{1,4})\s*(?:bonus\s*)?(?:points?|pts|पॉइंट)/i) ?? raw.match(/\b(\d{1,4})\b/);
  const points = num ? Number(num[1]) : null;

  let reason: string | null = null;
  let rest = raw;
  const en = raw.match(/\b(?:for|because|reason[:\s-]+|kyunki|kyuki)\s+(.{3,}?)\s*[.!]?$/i);
  const hi = raw.match(/(?:points?|pts)\s+(?:do\s+|de\s+|dedo\s+|dena\s+)?(.{3,}?)\s+(?:ke\s+liye|keliye)\b/i) ?? raw.match(/(?:^|\s)([^,]{3,}?)\s+(?:ke\s+liye|keliye)\b/i);
  if (en) { reason = en[1]!.trim(); rest = raw.slice(0, en.index); }
  else if (hi) { reason = hi[1]!.trim(); rest = raw.replace(hi[0], " "); }
  if (reason) reason = reason.replace(/^(?:being|doing)\s+/i, (m) => m).replace(/\s+/g, " ").slice(0, 300);

  const nameQuery = rest
    .replace(/\bBRI-\d{4}-\d{3,5}\b/gi, " ")
    .replace(/\d+/g, " ")
    .split(/[^A-Za-z.ऀ-ॿ]+/)
    .filter((w) => w && !POINT_FILLER.has(w.toLowerCase()))
    .join(" ")
    .trim();
  return { points, reason: reason && reason.length >= 5 ? reason : null, studentCode: code, nameQuery };
}

// ---------------------------------------------------------------- attendance

const STATUS_WORDS: [AttendanceStatus, RegExp][] = [
  ["absent", /\b(absent|absents|nahi aaya|nahi aayi|nahi aaye|nhi aaya|not present|missing|gair ?hazir|gairhajir)\b|एब्सेंट|गैरहाजिर|नहीं आया/i],
  ["late", /\b(late|der se)\b|लेट/i],
  ["excused", /\b(excused|leave|chutti|chhutti|on leave)\b|छुट्टी/i],
  ["present", /\b(present|presnt|hazir|haazir|aaya|aayi|aaye|attended|here)\b|प्रेजेंट|हाजिर/i],
];

export function statusIn(text: string): AttendanceStatus | null {
  for (const [s, re] of STATUS_WORDS) if (re.test(text)) return s;
  return null;
}

export type RosterPerson = { id: string; name: string };
export type AttendancePlan =
  | { ok: true; entries: { student_id: string; status: AttendanceStatus }[]; everyone: boolean }
  | { ok: false; reason: "nothing" | "ambiguous"; ambiguous?: string[] };

const EVERYONE = /\b(everyone|everybody|all|sab|sabhi|sabko|baaki|baki|rest|remaining|others|baaki sab|whole class|poori class|puri class)\b|सब|बाकी/i;
const EXCEPT = /\b(except|siwa|sivay|chhodke|chhod ke|chodke|ke alawa|ke alava|other than|but not)\b/i;

/**
 * Works out each student's status from the admin's words. Clauses are split at commas, "but",
 * "lekin" and "aur baaki"; names without a status take the next status that is mentioned.
 * Only named students are included, unless "everyone / sab / baaki" is said.
 */
export function planAttendance(text: string, roster: RosterPerson[]): AttendancePlan {
  const lower = ` ${text.toLowerCase().replace(/\s+/g, " ")} `;
  // Which roster students are named, and where. Full name first, then a unique first name.
  const firstCount = new Map<string, number>();
  for (const p of roster) { const f = p.name.split(/\s+/)[0]!.toLowerCase(); firstCount.set(f, (firstCount.get(f) ?? 0) + 1); }
  const found: { person: RosterPerson; at: number }[] = [];
  const ambiguous = new Set<string>();
  for (const p of roster) {
    const full = p.name.toLowerCase().replace(/\s+/g, " ").trim();
    let at = findWord(lower, full);
    if (at < 0) {
      const first = full.split(" ")[0]!;
      if (first.length >= 3) {
        const i = findWord(lower, first);
        if (i >= 0) {
          // "Rahul" with two Rahuls in the batch is ambiguous unless a surname follows.
          if ((firstCount.get(first) ?? 0) > 1) { ambiguous.add(first); continue; }
          at = i;
        }
      }
    }
    if (at >= 0) found.push({ person: p, at });
  }
  // A full name (e.g. "Rahul Sharma") resolves the ambiguity for that first name.
  for (const f of [...ambiguous]) if (found.some((x) => x.person.name.toLowerCase().startsWith(f + " "))) ambiguous.delete(f);
  if (ambiguous.size) return { ok: false, reason: "ambiguous", ambiguous: [...ambiguous] };

  // Split into clauses and give each named student a status.
  const bounds: number[] = [0];
  const splitter = /,|;|\.|\bbut\b|\blekin\b|\bpar\b|\baur baaki\b|\band the rest\b|\bbaaki\b|\brest\b|\bexcept\b/gi;
  let m: RegExpExecArray | null;
  while ((m = splitter.exec(lower))) bounds.push(m.index);
  bounds.push(lower.length);
  const clauses = bounds.slice(0, -1).map((start, i) => ({ start, end: bounds[i + 1]!, text: lower.slice(start, bounds[i + 1]) }));

  const status = new Map<string, AttendanceStatus>();
  let pending: RosterPerson[] = [];
  let everyoneStatus: AttendanceStatus | null = null;
  const exceptNamed: RosterPerson[] = [];
  for (const c of clauses) {
    const names = found.filter((f) => f.at >= c.start && f.at < c.end).map((f) => f.person);
    const s = statusIn(c.text);
    const isExcept = EXCEPT.test(c.text);
    if (EVERYONE.test(c.text) && s && (!names.length || isExcept)) { everyoneStatus = s; exceptNamed.push(...names); continue; }
    if (isExcept && !s) { exceptNamed.push(...names); continue; }
    if (s) {
      for (const p of [...pending, ...names]) status.set(p.id, s);
      pending = [];
      if (EVERYONE.test(c.text) && names.length) everyoneStatus ??= s; // "sab present" written after names
    } else pending.push(...names);
  }
  // "Everyone present except Amit": Amit gets the opposite status.
  const opposite = (st: AttendanceStatus): AttendanceStatus => (st === "absent" ? "present" : "absent");
  for (const p of exceptNamed) if (!status.has(p.id)) status.set(p.id, everyoneStatus ? opposite(everyoneStatus) : "absent");
  for (const p of pending) if (!status.has(p.id)) status.set(p.id, everyoneStatus ? opposite(everyoneStatus) : "present");

  const entries: { student_id: string; status: AttendanceStatus }[] = [];
  if (everyoneStatus) {
    for (const p of roster) entries.push({ student_id: p.id, status: status.get(p.id) ?? everyoneStatus });
  } else {
    for (const p of roster) { const s = status.get(p.id); if (s) entries.push({ student_id: p.id, status: s }); }
  }
  if (!entries.length) return { ok: false, reason: "nothing" };
  return { ok: true, entries, everyone: Boolean(everyoneStatus) };
}

function findWord(haystack: string, needle: string) {
  const re = new RegExp(`(^|[^\\p{L}])${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[^\\p{L}])`, "u");
  const m = re.exec(haystack);
  return m ? m.index + m[1]!.length : -1;
}

/** "yesterday" / "kal" → yesterday, otherwise today (YYYY-MM-DD in academy time). */
export function attendanceDate(text: string, today: string): string {
  if (/\b(yesterday|kal|kal ki|beeta)\b|कल/i.test(text)) {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }
  return today;
}

// ---------------------------------------------------------------- announcements

export type AnnouncementCommand = { audience: "all" | "students" | "trainers" | "batch"; batchHint: string | null; title: string; body: string; pinned: boolean } | null;

export function parseAnnouncement(text: string): AnnouncementCommand {
  const raw = text.replace(/\r/g, "").trim();
  const lower = raw.toLowerCase();
  let content = "";
  const quoted = raw.match(/["“”']([^"“”']{3,})["“”']/);
  const colon = raw.indexOf(":");
  if (quoted) content = quoted[1]!;
  else if (colon >= 0 && colon < raw.length - 3) content = raw.slice(colon + 1);
  else {
    const after = raw.match(/\b(?:that|saying|message|kehna hai ki|likho ki|bolo ki|ki)\s+(.{3,})$/i);
    content = after?.[1] ?? "";
  }
  content = content.trim();
  if (content.length < 3) return null;

  const head = (colon >= 0 ? lower.slice(0, colon) : lower);
  // "for batch FSWD-2026-A" or "FSWD-2026-A batch ke liye".
  const batchHint = (head.match(/\b([a-z0-9]+(?:-[a-z0-9]+)+)\s+batch\b/i)?.[1] ?? head.match(/\bbatch\s+([a-z0-9][a-z0-9-]{1,30})\b/i)?.[1])?.toUpperCase() ?? null;
  const audience = batchHint ? "batch"
    : /\b(trainers?|mentors?|staff|teachers?)\b/.test(head) && !/\bstudents?\b/.test(head) ? "trainers"
      : /\b(students?|bachon|bacchon|chhatron|learners?)\b/.test(head) && !/\b(everyone|all users|sabko|sab log)\b/.test(head) ? "students"
        : "all";
  const pinned = /\b(pin|pinned|important|zaroori|urgent)\b/.test(head);

  const lines = content.split("\n").map((l) => l.trim()).filter(Boolean);
  let title: string;
  let body: string;
  if (lines.length > 1) { title = lines[0]!; body = lines.slice(1).join("\n"); }
  else {
    const sentence = content.match(/^([^\n]{3,80}?[.!?])\s+([\s\S]+)$/);
    if (sentence) { title = sentence[1]!.replace(/[.!?]$/, ""); body = content; }
    else { title = content.length > 80 ? `${content.slice(0, 77).trim()}…` : content.replace(/[.!]+$/, ""); body = content; }
  }
  return { audience, batchHint, title: title.slice(0, 150), body: body.slice(0, 5000), pinned };
}

// ---------------------------------------------------------------- admission

export type AdmissionCommand = {
  fullName: string | null; email: string | null; phone: string | null;
  emergencyName: string | null; emergencyPhone: string | null; batchHint: string | null;
  dateOfBirth: string | null; address: string | null; fee: number | null;
};

export function parseAdmission(text: string): AdmissionCommand {
  const raw = text.replace(/\s+/g, " ").trim();
  const email = raw.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/)?.[0]?.toLowerCase() ?? null;
  const emIdx = raw.search(/\b(emergency|guardian|parent|father|mother|papa|mummy|pita|mata)\b/i);
  const phoneRe = /(\+?\d[\d -]{8,16}\d)/g;
  const phones = [...raw.matchAll(phoneRe)].map((m) => ({ v: m[1]!.replace(/[ -]/g, ""), at: m.index ?? 0 })).filter((p) => p.v.replace(/^\+/, "").length >= 10 && p.v.replace(/^\+/, "").length <= 13);
  const phone = phones.find((p) => emIdx < 0 || p.at < emIdx)?.v ?? null;
  const emergencyPhone = emIdx >= 0 ? phones.find((p) => p.at > emIdx)?.v ?? null : null;

  const nameMatch = raw.match(/\b(?:admit|enroll|enrol|register|add(?: a)?(?: new)? student|new student|naya student|admission(?: of| for)?)\s*(?:named|name|:)?\s*([A-Za-z][A-Za-z.]*(?: [A-Za-z][A-Za-z.]*){0,3})/i);
  let fullName = nameMatch?.[1] ?? null;
  if (fullName) fullName = fullName.split(/ (?:in|to|into|for|with|email|phone|mobile|batch|course|ko|ka|ki)\b/i)[0]!.trim();
  if (fullName && fullName.length < 2) fullName = null;

  let emergencyName: string | null = null;
  if (emIdx >= 0) {
    const m = raw.slice(emIdx).match(/^(?:emergency(?: contact)?|guardian|parent|father|mother|papa|mummy|pita|mata)\s*(?:name|contact|is|:|-)*\s*([A-Za-z][A-Za-z.]*(?: [A-Za-z][A-Za-z.]*){0,3})/i);
    emergencyName = m?.[1]?.split(/ (?:phone|mobile|number|contact)\b/i)[0]?.trim() || null;
    if (emergencyName && /^(phone|mobile|number|contact)$/i.test(emergencyName)) emergencyName = null;
  }
  const batchHint = raw.match(/\bbatch\s*(?:code)?\s*[:-]?\s*([A-Za-z0-9][A-Za-z0-9-]{1,30})\b/i)?.[1]?.toUpperCase() ?? null;
  const dob = raw.match(/\b(?:dob|date of birth|born)\s*[:-]?\s*(\d{4}-\d{2}-\d{2})\b/i)?.[1] ?? null;
  const address = raw.match(/\baddress\s*[:-]\s*([^,;]{3,200})/i)?.[1]?.trim() ?? null;
  const feeM = raw.match(/\b(?:fee|fees)\s*(?:amount)?\s*[:-]?\s*(?:rs\.?|₹|inr)?\s*([\d,]{3,9})\b/i);
  const fee = feeM ? Number(feeM[1]!.replace(/,/g, "")) : null;
  return { fullName, email, phone, emergencyName, emergencyPhone, batchHint, dateOfBirth: dob, address, fee: Number.isFinite(fee) ? fee : null };
}

/** "draft a question about GA4 events" → a ready-to-send message for the trainer. */
export function draftTrainerQuestion(text: string, who: { name: string; code?: string | null; batch?: string | null }): string | null {
  const m = text.match(/\b(?:about|on|regarding|for|topic)\s+(.{2,120})$/i) ?? text.match(/^(.{2,120}?)\s+(?:ke baare me|ke bare me|par|pe)\b/i);
  const topic = m?.[1]?.replace(/[?.!]+$/, "").trim();
  if (!topic || /^(my )?trainer$/i.test(topic)) return null;
  const id = [who.code, who.batch ? `batch ${who.batch}` : null].filter(Boolean).join(", ");
  return `Hello Sir/Ma'am,\n\nI am ${who.name}${id ? ` (${id})` : ""}. I have a doubt about **${topic}**. I tried [what you tried], but [what is not clear]. Could you please explain [your exact question]?\n\nThank you.`;
}

// ---------------------------------------------------------------- fee payments

export type PaymentMethod = "cash" | "upi" | "bank_transfer" | "card_pos" | "cheque" | "other";
export type PaymentCommand = { amount: number | null; method: PaymentMethod; studentCode: string | null; nameQuery: string; reference: string | null; yesterday: boolean };

const PAY_FILLER = new Set([
  "record", "jama", "add", "receive", "received", "mila", "mile", "li", "liya", "le", "paid", "pay", "save", "karo", "kar", "do", "kiya", "ki", "ka", "ke", "di", "diya", "de", "submit",
  "fee", "fees", "payment", "paisa", "paise", "deposit", "rs", "rupees", "rupaye", "rupay", "inr", "from", "for", "of", "by", "via", "through", "se", "me", "mein", "ne", "ko", "aaj", "today", "kal", "yesterday",
  "cash", "nakad", "upi", "gpay", "phonepe", "paytm", "bank", "transfer", "neft", "imps", "rtgs", "card", "pos", "cheque", "check", "online", "student", "a", "an", "the", "please", "pls", "hai", "ji", "the", "mode", "reference", "ref", "utr", "txn", "rupee",
]);

export function parsePayment(text: string): PaymentCommand {
  const raw = text.replace(/\s+/g, " ").trim();
  const code = raw.match(/\bBRI-\d{4}-\d{3,5}\b/i)?.[0]?.toUpperCase() ?? null;
  const reference = raw.match(/\b(?:ref(?:erence)?|utr|txn|transaction(?: id)?)\s*(?:no\.?|number|id)?\s*[:#-]?\s*([A-Za-z0-9][A-Za-z0-9\-/]{3,40})/i)?.[1] ?? null;
  const noCode = raw.replace(/\bBRI-\d{4}-\d{3,5}\b/gi, " ").replace(reference ?? "\u0000", " ");
  const money = noCode.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i) ?? noCode.match(/([\d,]{3,}(?:\.\d{1,2})?)\s*(?:rs|rupees|rupaye|rupay|₹|\/-)?/i);
  const amount = money ? Number(money[1]!.replace(/,/g, "")) : null;
  const t = raw.toLowerCase();
  const method: PaymentMethod = /\b(upi|gpay|google pay|phonepe|phone pe|paytm|bhim)\b/.test(t) ? "upi"
    : /\b(bank|neft|imps|rtgs|transfer|account)\b/.test(t) ? "bank_transfer"
      : /\b(card|pos|swipe)\b/.test(t) ? "card_pos"
        : /\b(cheque|check)\b/.test(t) ? "cheque"
          : /\b(cash|nakad|naqad)\b/.test(t) ? "cash" : "cash";
  const nameQuery = noCode.replace(/[\d,.₹/-]+/g, " ").split(/[^A-Za-zऀ-ॿ]+/).filter((w) => w && !PAY_FILLER.has(w.toLowerCase())).join(" ").trim();
  return { amount: amount && Number.isFinite(amount) ? amount : null, method, studentCode: code, nameQuery, reference, yesterday: /\b(yesterday|kal)\b/i.test(raw) };
}

// ---------------------------------------------------------------- leave

const LEAVE_FILLER = new Set([
  "leave", "leaves", "chhutti", "chutti", "chuttee", "request", "requests", "approve", "approved", "reject", "rejected", "accept", "manzoor", "manjoor", "decline", "refuse", "na",
  "karo", "kar", "do", "de", "dedo", "ki", "ka", "ke", "ko", "the", "a", "an", "all", "sab", "sabhi", "saari", "sari", "saare", "every", "pending", "please", "pls", "of", "for", "hai", "ji", "student", "students", "wali", "wale",
]);

export function parseLeaveReview(text: string): { status: "approved" | "rejected"; all: boolean; nameQuery: string } {
  const t = text.toLowerCase();
  const status = /\b(reject|rejected|decline|refuse|na manzoor|namanzoor|mana)\b/.test(t) ? "rejected" : "approved";
  const all = /\b(all|sab|sabhi|saari|sari|saare|every|pending wali|pending wale)\b|सब/.test(t);
  const nameQuery = text.split(/[^A-Za-zऀ-ॿ]+/).filter((w) => w && !LEAVE_FILLER.has(w.toLowerCase())).join(" ").trim();
  return { status, all, nameQuery };
}

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const addDays = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** Every date written in the text, in order (YYYY-MM-DD, DD/MM[/YYYY], "5 dec", "dec 5"), plus aaj / kal / parso. */
export function datesIn(text: string, today: string): string[] {
  const out: { at: number; day: string }[] = [];
  const year = Number(today.slice(0, 4));
  const pad = (n: number) => String(n).padStart(2, "0");
  const push = (at: number, y: number, m: number, d: number) => {
    if (m < 1 || m > 12 || d < 1 || d > 31) return;
    let day = `${y}-${pad(m)}-${pad(d)}`;
    // "5 jan" said in December means next January.
    if (!Number.isNaN(Date.parse(day)) && day < addDays(today, -31) && y === year) day = `${y + 1}-${pad(m)}-${pad(d)}`;
    out.push({ at, day });
  };
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) push(m.index!, Number(m[1]), Number(m[2]), Number(m[3]));
  for (const m of text.matchAll(/\b(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?\b/g)) push(m.index!, m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : year, Number(m[2]), Number(m[1]));
  for (const m of text.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\b/gi)) push(m.index!, year, MONTHS[m[2]!.toLowerCase()]!, Number(m[1]));
  for (const m of text.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\s+(\d{1,2})\b/gi)) push(m.index!, year, MONTHS[m[1]!.toLowerCase()]!, Number(m[2]));
  for (const m of text.matchAll(/\b(aaj|today|kal|tomorrow|parso|parson|day after tomorrow)\b|आज|कल|परसों/gi)) {
    const w = m[0].toLowerCase();
    out.push({ at: m.index!, day: /aaj|today|आज/.test(w) ? today : /parso|parson|day after|परसों/.test(w) ? addDays(today, 2) : addDays(today, 1) });
  }
  return out.sort((a, b) => a.at - b.at).map((x) => x.day);
}

/** "Kal ki chhutti chahiye, bimar hu" → tomorrow, reason "bimar hu". Missing parts come back null. */
export function parseLeaveRequest(text: string, today: string): { start: string | null; end: string | null; reason: string | null } {
  const days = datesIn(text, today);
  const start = days[0] ?? null;
  let end = days.length > 1 ? days[days.length - 1]! : start;
  const count = text.match(/\b(\d{1,2})\s*(?:din|days?|दिन)\b/i);
  if (start && count && days.length <= 1) end = addDays(start, Math.max(0, Math.min(30, Number(count[1])) - 1));
  if (start && end && end < start) end = start;
  const reasonM = text.match(/\b(?:because|kyunki|kyuki|kyoki|reason[:\s-]+|wajah|due to|as i am|as i have)\s+(.{3,})$/i)
    ?? text.match(/[,.;-]\s*([^,.;]{5,})\s*$/)
    ?? text.match(/\b(?:for|ke liye)\s+(.{5,})$/i);
  let reason = reasonM?.[1]?.trim().replace(/[.!]+$/, "") ?? null;
  if (reason && /^(leave|chhutti|chutti)\b/i.test(reason)) reason = null;
  return { start, end, reason: reason && reason.length >= 5 ? reason.slice(0, 1000) : null };
}

/** "Aaj ki report", "daily report", "today's summary", "din bhar ka hisaab". */
export function asksDailyReport(text: string) {
  return /\b(daily|today'?s?|aaj|aaj ki|aaj ka|kal ki|yesterday'?s?|din)\b.*\b(report|summary|hisaab|hisab|update|status)\b|\b(report|summary)\b.*\b(today|aaj|daily|kal|yesterday)\b|रिपोर्ट/i.test(text)
    && !/\b(how|kaise|kese|export|csv|download)\b/i.test(text);
}

/** "Aaj kaun absent hai", "kon nahi aaya", "who is on leave", "absent students list" (a question, not a command). */
export function asksAbsentToday(text: string) {
  const t = text.toLowerCase();
  const who = /\b(kaun|kon|koun|who|kis|kisne|kitne|which|list|naam|names?)\b/.test(t);
  const what = /\b(absent|nahi aay[ae]|nahi aai|nhi aay[ae]|nahin aay[ae]|missing|leave par|on leave|chhutti par|chutti par)\b/.test(t);
  return who && what && !/\b(mark|lagao|laga do|karo|kar do)\b/.test(t);
}

// ---------------------------------------------------------------- half-heard voice commands

/** Commands people say most, by role. Used to guess what a cut-off voice command meant. */
export const COMMAND_HINTS: Record<"admin" | "trainer" | "student", string[]> = {
  admin: ["Aaj ki report", "Kal ki report", "Aaj ki class me attendance lagao", "Sab pending leave approve karo", "Fees page kholo", "Daily report kholo", "Give 2 bonus points to Rahul for helping", "Post an announcement for all students: …", "Rahul ki 5000 fees jama karo UPI se", "What should I do next?"],
  trainer: ["Aaj ki report", "Aaj ki class me attendance lagao", "Sab pending leave approve karo", "Sessions page kholo", "Give 2 bonus points to Rahul for helping"],
  student: ["Punch in", "Aaj ki class", "What is my attendance?", "Kal ki chhutti chahiye kyunki …", "My fees", "My progress", "Assignments page kholo"],
};

const clean = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();

/**
 * A voice command that was cut short ("aaj ki", "report", "attendance laga") → the command it most
 * likely was, or a short list to pick from. Only for 1–3 word messages that nothing else understood.
 */
export function guessCommand(text: string, role: "admin" | "trainer" | "student"): { exact: string } | { options: string[] } | null {
  const t = clean(text);
  const words = t.split(" ").filter(Boolean);
  if (!words.length || words.length > 3) return null;
  if (role !== "student" && /^(aaj|aaj ki|aaj ka|aaj ke|today|todays|today s|daily|report|reports|aaj ki repo|aaj ki rep|din ki|din ka)$/.test(t)) return { exact: "Aaj ki report" };
  if (role !== "student" && /^(kal ki|kal ka|yesterday|yesterdays)$/.test(t)) return { exact: "Kal ki report" };
  if (role === "student" && /^(aaj|aaj ki|aaj ka|today|todays|aaj ki class)$/.test(t)) return { exact: "Aaj ki class" };
  if (role === "student" && /^(punch|punch karo|punch kar|punch in karo)$/.test(t)) return { exact: "Punch in" };
  const hints = COMMAND_HINTS[role];
  const options = hints.filter((h) => { const c = clean(h); return c.startsWith(t) || words.every((w) => w.length >= 3 && c.includes(w)); });
  return options.length ? { options: options.slice(0, 4) } : null;
}

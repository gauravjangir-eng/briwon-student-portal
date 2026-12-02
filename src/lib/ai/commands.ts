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
  if (/\b(bonus|points?|pts)\b|पॉइंट|बोनस/.test(t) && /\d/.test(t) && verb.test(t)) return "award_points";
  if (/\b(announcement|announce|notice|ghoshna)\b|घोषणा|अनाउंसमेंट/.test(t) && verb.test(t)) return "announcement";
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
  const batchHint = head.match(/\bbatch\s+([a-z0-9][a-z0-9-]{1,30})\b/i)?.[1]?.toUpperCase() ?? null;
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

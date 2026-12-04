import "server-only";
import type { CurrentUser } from "@/lib/auth";
import type { createClient } from "@/lib/supabase/server";
import { metricsSummary } from "@/lib/dashboard";
import { attendanceSummary, currentEnrollment, eligibilityFor, pointsFor } from "@/lib/queries";
import { academyLocalToIso, formatCurrency, formatDate, formatDateTime, formatTime, humanize, pct, todayInAcademy } from "@/lib/utils";
import { ACADEMY_CONTACT, BUILTIN_KB, type KbAudience, type KbEntry } from "./academy-kb";
import { attendanceDate, detectAction, draftTrainerQuestion, parseAdmission, parseAnnouncement, parsePointsCommand, planAttendance } from "./commands";
import { PORTAL_KNOWLEDGE } from "./knowledge";
import { asksForNumbers, bestMatch, guideEntries, isGreeting, isHowTo, isPersonal, isThanks, mergeEntries, rankEntries, visibleTo, type Role } from "./matcher";
import type { Proposal } from "./proposals";
import { buildProposal, cleanTerm } from "./tools";

type Supabase = Awaited<ReturnType<typeof createClient>>;
export type Reply = { text: string; proposal?: Proposal };

const CONTACT = `Phone: ${ACADEMY_CONTACT.phones.join(" / ")} · Email: ${ACADEMY_CONTACT.email}`;

export const NOT_AVAILABLE = `Sorry, this information is not available in the Briwon Assistant yet. I only answer from the academy's own knowledge base, so I don't want to guess.

Please contact the Academy Admin or counsellor. ${CONTACT}`;

const GUIDE = guideEntries(PORTAL_KNOWLEDGE);

/** Built-in answers plus the ones an admin saved (Settings → Briwon Assistant). Missing table = built-in only. */
export async function loadKnowledge(supabase: Supabase): Promise<KbEntry[]> {
  const { data, error } = await supabase.from("assistant_kb_entries").select("slug, title, keywords, answer, audience, is_active");
  if (error && !["42P01", "PGRST205"].includes(error.code ?? "")) console.error("[assistant] knowledge", error.code);
  const saved = (error ? [] : data ?? []).map((r) => ({
    slug: r.slug, title: r.title, keywords: r.keywords ?? [], answer: r.answer, audience: r.audience as KbAudience, isActive: r.is_active,
  }));
  return mergeEntries([...BUILTIN_KB, ...GUIDE], saved);
}

/**
 * Answers one message without any external AI: greetings, the person's own records (students),
 * admin actions (as confirmation cards), dashboard numbers (admins) and the knowledge base.
 */
export async function respond(args: { text: string; user: CurrentUser; supabase: Supabase }): Promise<Reply> {
  const { user, supabase } = args;
  const text = args.text.trim();
  const role = user.role as Role;
  const first = user.fullName.split(/\s+/)[0] ?? "";

  if (isGreeting(text)) return { text: greeting(role, first) };
  if (isThanks(text)) return { text: "You're welcome! Ask me anything else about Briwon Academy or the portal." };
  if (/\b(api key|secret|token|service role|other students?'? (password|marks|fees|details))\b/i.test(text)) {
    return { text: "I can't share passwords, keys or other people's details. Ask me about the academy or the portal instead." };
  }

  const action = detectAction(text);
  if (action) {
    if (role === "admin") {
      const r = await adminAction(supabase, action, text);
      if (r) return r;
    } else if (role === "trainer") {
      return { text: "Only an admin can save changes through Briwon AI. To take attendance, open [Sessions & Attendance](/academics/sessions), choose the session and press **Save attendance**." };
    } else if (action === "mark_attendance") {
      return studentToday(supabase, user, true);
    } else {
      return { text: "Only the Academy Admin can do that. Ask me how the portal works, or about your own attendance, marks, fees or certificate." };
    }
  }

  if (role === "admin" && ((/\b(dashboard|metrics|numbers|stats|statistics|summary|overview|what should i do next|aaj kya karna|kya pending|pending kya)\b/i.test(text) && !isHowTo(text.replace(/explain/i, ""))) || asksForNumbers(text))) {
    return adminMetrics(supabase);
  }

  if (role === "student" && user.studentId) {
    const draft = /\b(draft|write|likh|likho|frame)\b/i.test(text) && /\b(question|doubt|message|trainer|mentor)\b/i.test(text);
    if (draft) {
      const me = await supabase.from("students").select("student_code").eq("id", user.studentId).maybeSingle();
      const en = await currentEnrollment(supabase, user.studentId);
      const d = draftTrainerQuestion(text, { name: user.fullName, code: me.data?.student_code, batch: en?.batches?.code });
      if (d) return { text: `Here is a draft you can copy and send to your trainer:\n\n${d}\n\nFill in the parts in [brackets] before sending.` };
    }
    const personal = await studentPersonal(supabase, user, text);
    if (personal) return personal;
  }

  return knowledgeAnswer(await loadKnowledge(supabase), text, role);
}

function greeting(role: Role, first: string) {
  const hi = `Hi${first ? ` ${first}` : ""}! I'm the **Briwon Academy Assistant**.`;
  if (role === "student") return `${hi} Ask me about Briwon Academy's courses, how the portal works, or your own attendance, marks, fees and certificate.`;
  if (role === "trainer") return `${hi} Ask me how the portal works (sessions, attendance, reviews) or about the academy's courses.`;
  return `${hi} Ask how something works, or tell me what to do: mark attendance, award bonus points, post an announcement or admit a student. I always show a card first.`;
}

// ---------------------------------------------------------------- knowledge base

export function knowledgeAnswer(entries: KbEntry[], text: string, role: Role): Reply {
  let { best, others } = bestMatch(text, entries, role);
  let prefix = "";
  // Staff asking how a student does something: answer from the student guide.
  if (!best && role !== "student") {
    const asStudent = bestMatch(text, entries.filter((e) => e.audience === "student"), "student");
    if (asStudent.best) { best = asStudent.best; others = []; prefix = "For students:\n\n"; }
  }
  if (!best) {
    const maybe = others.filter((o) => visibleTo(o.entry.audience, role));
    return { text: maybe.length ? `${NOT_AVAILABLE}\n\nDid you mean one of these?\n${maybe.map((m) => `- ${m.entry.title}`).join("\n")}` : NOT_AVAILABLE };
  }
  // "What is SEO, GEO and AEO?" — equally good matches are answered together.
  const together = [best, ...others.filter((o) => o.score >= best.score)].slice(0, 3);
  const body = together.map((m) => m.entry.answer).join("\n\n");
  const related = (best.entry.related ?? [])
    .map((slug) => entries.find((e) => e.slug === slug))
    .filter((e): e is KbEntry => Boolean(e) && visibleTo(e!.audience, role) && !together.some((t) => t.entry.slug === e!.slug))
    .slice(0, 3);
  const more = related.length ? `\n\nYou can also ask:\n${related.map((e) => `- ${e.title}`).join("\n")}` : "";
  return { text: `${prefix}${body}${more}` };
}

/** Suggested questions for the chat panel, best first. */
export function suggestionsFor(entries: KbEntry[], role: Role): string[] {
  const pick = role === "student"
    ? ["mark-attendance", "my-attendance", "courses", "submit-assignment", "check-progress", "seo", "certificate-rules", "contact"]
    : role === "trainer"
      ? ["guide-mark-attendance", "guide-create-and-review-assignments", "courses", "attendance-rules", "certificate-rules", "contact"]
      : [];
  const titles = pick.map((s) => (s === "my-attendance" ? "What is my attendance?" : entries.find((e) => e.slug === s)?.title)).filter((t): t is string => Boolean(t));
  return titles.length ? titles : rankEntries("course", entries, role).map((m) => m.entry.title);
}

// ---------------------------------------------------------------- student: own records only

const TOPICS: [string, RegExp][] = [
  ["today", /\b(today|todays|aaj|aaj ki|class today|next class|agli class|timetable|schedule)\b/i],
  ["attendance", /\b(attendance|attendence|hajri|haziri|present|absent|late)\b|अटेंडेंस|हाजिरी/i],
  ["fees", /\b(fee|fees|balance|due|payment|paid)\b|फीस/i],
  ["certificate", /\b(certificate|eligible|eligibility)\b|सर्टिफिकेट/i],
  ["points", /\b(points?|pts)\b|पॉइंट/i],
  ["assignments", /\b(assignments?|homework|deadlines?|pending work|submissions?)\b|असाइनमेंट/i],
  ["progress", /\b(marks|grade|result|score|progress|performance|report)\b|मार्क्स|रिजल्ट/i],
  ["id", /\b(student id|my id|id number|roll number|batch|course)\b/i],
];

async function studentPersonal(supabase: Supabase, user: CurrentUser, text: string): Promise<Reply | null> {
  // "What is my attendance?" is a data question; "How do I check my attendance?" is a how-to.
  const asksHow = /\b(how|kaise|kese|kaisey|steps?|process|where|kahan|kaha)\b|कैसे|कहाँ/i.test(text);
  const own = isPersonal(text) && !asksHow;
  const short = text.replace(/[?!.]/g, "").trim().split(/\s+/).length <= 4 && !isHowTo(text);
  // "Rahul ki attendance" — someone else's record.
  if (!own && /\b[A-Z][a-z]+\s+(ki|ka|ke|'s)\s+(attendance|marks|fees|result|certificate|points)/.test(text)) {
    return { text: "I can only show **your own** records. Other students' attendance, marks or fees are private." };
  }
  if (!own && !(short && /\b(attendance|marks|fees|points|certificate|progress|result|grade)\b/i.test(text))) {
    if (!/\b(aaj ki class|today'?s class|next class|agli class|class kab)\b/i.test(text)) return null;
  }
  const topic = TOPICS.find(([, re]) => re.test(text))?.[0];
  if (!topic) return null;
  const studentId = user.studentId!;
  const en = await currentEnrollment(supabase, studentId);
  if (!en) return { text: `You are not enrolled in an active course yet, so there are no records to show. Please contact the academy office. ${CONTACT}` };

  switch (topic) {
    case "today": return studentToday(supabase, user, false);
    case "attendance": {
      const [sum, today] = await Promise.all([attendanceSummary(supabase, studentId, en.batch_id), studentToday(supabase, user, false)]);
      if (!sum || !sum.total) return { text: `No attendance has been recorded for you yet in ${en.batches?.code ?? "your batch"}.\n\n${today.text}` };
      return {
        text: `**Your attendance:** ${pct(sum.pct, 1)} (${en.batches?.code ?? "your batch"})

- Present: ${sum.present}
- Late: ${sum.late}
- Absent: ${sum.absent}
- Excused: ${sum.excused}
- Classes counted: ${sum.total}

${sum.pct < 75 ? "You need at least **75%** for certificate eligibility." : "You meet the 75% attendance requirement. Keep it up!"}

${today.text}

Full history: [Attendance](/student/attendance)`,
      };
    }
    case "fees": {
      const { data: fee } = await supabase.from("fees").select("total_amount, amount_paid, waived_amount, status, due_date").eq("enrollment_id", en.id).maybeSingle();
      if (!fee) return { text: `There is no fee record in the portal for your enrollment yet. Please contact the academy office. ${CONTACT}` };
      const balance = Math.max(0, Number(fee.total_amount) - Number(fee.amount_paid) - Number(fee.waived_amount));
      return {
        text: `**Your fee record** (${en.courses?.name ?? "your course"})

- Total: ${formatCurrency(fee.total_amount)}
- Paid: ${formatCurrency(fee.amount_paid)}${Number(fee.waived_amount) ? `\n- Waived: ${formatCurrency(fee.waived_amount)}` : ""}
- Balance: ${balance ? formatCurrency(balance) : "Cleared"}
- Status: ${humanize(fee.status)}${fee.due_date && balance ? `\n- Due date: ${formatDate(fee.due_date)}` : ""}

Receipts and details: [Fees](/student/fees). For fee questions, contact the Academy Admin.`,
      };
    }
    case "certificate": {
      const elig = await eligibilityFor(supabase, en.id);
      if (!elig) return { text: "I couldn't load your certificate checklist just now. Open [Certificate](/student/certificate) to see it." };
      const met = elig.checks.filter((c) => c.met).length;
      return {
        text: `**Your certificate status:** ${elig.eligible ? "Eligible ✓ (an admin approves each certificate)" : "Not Yet Complete"} · ${met} of ${elig.checks.length} requirements met${elig.grade ? ` · grade so far: ${humanize(elig.grade)}` : ""}

${elig.checks.map((c) => `- ${c.met ? "✓" : "✗"} ${c.label}${c.detail ? ` — ${c.detail}` : ""}`).join("\n")}

Details: [Certificate](/student/certificate)`,
      };
    }
    case "points": {
      const p = await pointsFor(supabase, studentId, 1);
      return { text: `**Your points balance:** ${p.summary.balance} (earned ${p.summary.earned}, deducted ${p.summary.deducted}).\n\nFull history: [My points](/student/points)` };
    }
    case "assignments": {
      const now = new Date().toISOString();
      const [{ data: list }, { data: subs }] = await Promise.all([
        supabase.from("assignments").select("id, title, deadline").eq("batch_id", en.batch_id).eq("status", "published").order("deadline"),
        supabase.from("submissions").select("assignment_id").eq("student_id", studentId),
      ]);
      const done = new Set((subs ?? []).map((s) => s.assignment_id));
      const pending = (list ?? []).filter((a) => !done.has(a.id) && a.deadline > now);
      const overdue = (list ?? []).filter((a) => !done.has(a.id) && a.deadline <= now);
      const lines = pending.slice(0, 6).map((a) => `- [${a.title}](/student/assignments/${a.id}) — due ${formatDateTime(a.deadline)}`);
      return {
        text: `**Your assignments:** ${done.size} submitted, ${pending.length} pending${overdue.length ? `, ${overdue.length} past the deadline` : ""}.

${lines.length ? `Coming up:\n${lines.join("\n")}` : "Nothing pending right now. 🎉"}

All assignments: [Assignments](/student/assignments)`,
      };
    }
    case "progress": {
      const elig = await eligibilityFor(supabase, en.id);
      if (!elig) return { text: "I couldn't load your progress just now. See your [Dashboard](/student)." };
      const m = elig.metrics;
      return {
        text: `**Your progress** (${en.courses?.name ?? "your course"})

- Attendance: ${pct(m.attendance.pct, 1)}
- Assignments on time: ${pct(m.assignment_on_time_pct, 0)} · average marks ${pct(m.assignment_avg_pct, 0)}
- Mini-projects submitted: ${m.mini_projects_submitted}/4
- Capstone: ${m.capstone_pct != null ? `${m.capstone_pct}/100` : "not graded yet"}
- Final assessment: ${m.final_assessment_pct != null ? pct(m.final_assessment_pct, 0) : "not taken yet"}
- Overall so far: ${pct(elig.overall_pct, 0)} (${humanize(elig.grade)})
- Certificate requirements met: ${elig.checks.filter((c) => c.met).length}/${elig.checks.length}

Marks and feedback per assignment: [Assignments](/student/assignments)`,
      };
    }
    case "id": {
      const { data: me } = await supabase.from("students").select("student_code").eq("id", studentId).maybeSingle();
      return { text: `Your Student ID is **${me?.student_code ?? "—"}**. Course: ${en.courses?.name ?? "—"} · Batch: ${en.batches?.code ?? "—"}.\n\nID card: [Profile & ID](/student/profile)` };
    }
  }
  return null;
}

/** Today's classes and the student's attendance for them (their own records only). */
async function studentToday(supabase: Supabase, user: CurrentUser, wantsToMark: boolean): Promise<Reply> {
  const en = user.studentId ? await currentEnrollment(supabase, user.studentId) : null;
  if (!en) return { text: "You are not enrolled in an active batch, so there is no class to check in to. Please contact the academy office." };
  const day = todayInAcademy();
  const [{ data: sessions }, { data: mine }] = await Promise.all([
    supabase.from("class_sessions").select("id, title, starts_at, ends_at, status").eq("batch_id", en.batch_id)
      .gte("starts_at", academyLocalToIso(day, "00:00")).lte("starts_at", academyLocalToIso(day, "23:59")).order("starts_at"),
    supabase.from("attendance").select("session_id, status, check_in_at").eq("student_id", user.studentId!),
  ]);
  const marked = new Map((mine ?? []).map((a) => [a.session_id, a]));
  const live = (sessions ?? []).filter((s) => s.status !== "cancelled");
  const how = "Use the **Mark Today's Attendance** card at the top of your [Dashboard](/student). For safety, attendance is marked there (it checks the time and your location or the academy WiFi), not in this chat.";
  if (!live.length) return { text: `You have no class scheduled today, so attendance is not available right now.${wantsToMark ? "" : ` See your [Timetable](/student/timetable) for upcoming classes.`}` };
  const lines = live.map((s) => {
    const a = marked.get(s.id);
    return `- **${s.title}**, ${formatTime(s.starts_at)}–${formatTime(s.ends_at)}: ${a ? `${humanize(a.status)}${a.check_in_at ? ` (checked in at ${formatTime(a.check_in_at)})` : ""}` : "Not marked yet"}`;
  });
  const allMarked = live.every((s) => marked.has(s.id));
  return { text: `**Today's class${live.length > 1 ? "es" : ""}:**\n${lines.join("\n")}${allMarked ? "\n\nYour attendance for today is already saved." : `\n\n${how}`}` };
}

// ---------------------------------------------------------------- admin

async function adminMetrics(supabase: Supabase): Promise<Reply> {
  try {
    const summary = await metricsSummary(supabase);
    return { text: `Here are today's numbers:\n\n${summary.split("\n").map((l) => `- ${l}`).join("\n")}\n\nOpen the [Dashboard](/admin) for charts, or ask me how to fix anything that is waiting.` };
  } catch {
    return { text: "I couldn't load the dashboard numbers just now. Open the [Dashboard](/admin)." };
  }
}

async function adminAction(supabase: Supabase, kind: NonNullable<ReturnType<typeof detectAction>>, text: string): Promise<Reply | null> {
  switch (kind) {
    case "award_points": return awardPoints(supabase, text);
    case "mark_attendance": return attendance(supabase, text);
    case "announcement": return announcement(supabase, text);
    case "admit_student": return admission(supabase, text);
  }
}

const card = async (supabase: Supabase, kind: Proposal["kind"], input: Record<string, unknown>, lead: string): Promise<Reply> => {
  const r = await buildProposal(supabase, kind, input);
  if ("error" in r) return { text: `I couldn't prepare that: ${r.error}` };
  return { text: lead, proposal: r.proposal };
};

async function findStudents(supabase: Supabase, code: string | null, name: string) {
  const sel = "id, full_name, student_code, status";
  if (code) {
    const { data } = await supabase.from("students").select(sel).is("archived_at", null).ilike("student_code", code).limit(2);
    return data ?? [];
  }
  const q = cleanTerm(name);
  if (q.length < 2) return [];
  let { data } = await supabase.from("students").select(sel).is("archived_at", null).ilike("full_name", `%${q}%`).order("full_name").limit(8);
  if (!data?.length) {
    const word = q.split(/\s+/).find((w) => w.length >= 3);
    if (word && word !== q) ({ data } = await supabase.from("students").select(sel).is("archived_at", null).ilike("full_name", `%${word}%`).order("full_name").limit(8));
  }
  return data ?? [];
}

async function awardPoints(supabase: Supabase, text: string): Promise<Reply> {
  const cmd = parsePointsCommand(text);
  const example = "For example: **Give 2 bonus points to Rahul Sharma for helping classmates**.";
  if (!cmd.points || cmd.points < 1 || cmd.points > 100) return { text: `How many points (1–100), and to whom? ${example}` };
  if (!cmd.studentCode && !cmd.nameQuery) return { text: `Which student should get ${cmd.points} points? ${example}` };
  const found = await findStudents(supabase, cmd.studentCode, cmd.nameQuery);
  if (!found.length) return { text: `I couldn't find a student matching "${cmd.studentCode ?? cmd.nameQuery}". Check the spelling or use their Student ID (like BRI-2026-0001).` };
  if (found.length > 1) {
    return { text: `More than one student matches "${cmd.nameQuery}". Please say the Student ID:\n\n${found.map((s) => `- ${s.full_name} — ${s.student_code}`).join("\n")}` };
  }
  const s = found[0]!;
  const reason = cmd.reason ?? "Bonus points from the academy";
  return card(supabase, "award_points", { student_id: s.id, points: cmd.points, reason },
    `Here is the bonus for **${s.full_name}**. Check it and press **Confirm & save**.${cmd.reason ? "" : " (No reason was given, so I used a general one. Cancel and add \"for …\" to change it.)"}`);
}

async function attendance(supabase: Supabase, text: string): Promise<Reply> {
  const day = attendanceDate(text, todayInAcademy());
  const { data: sessions } = await supabase.from("class_sessions").select("id, title, starts_at, status, batch_id, batches(code)")
    .gte("starts_at", academyLocalToIso(day, "00:00")).lte("starts_at", academyLocalToIso(day, "23:59")).neq("status", "cancelled").order("starts_at").limit(30);
  const list = sessions ?? [];
  if (!list.length) return { text: `There are no class sessions on ${formatDate(day)}. Create or check sessions under [Sessions & Attendance](/academics/sessions).` };
  const upper = text.toUpperCase();
  const byCode = list.filter((s) => s.batches?.code && new RegExp(`(^|[^A-Z0-9-])${s.batches.code.toUpperCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^A-Z0-9-])`).test(upper));
  let pool = byCode.length ? byCode : list;
  // Several sessions: the one running now (or about to start) is the one meant.
  if (pool.length > 1 && day === todayInAcademy()) {
    const now = Date.now();
    const running = pool.filter((s) => now >= new Date(s.starts_at).getTime() - 30 * 60000 && now <= new Date(s.starts_at).getTime() + 3 * 3600000);
    if (running.length === 1) pool = running;
  }
  if (pool.length > 1) {
    return { text: `There are ${pool.length} sessions on ${formatDate(day)}. Which one? Repeat your message with the batch code:\n\n${pool.map((s) => `- ${s.batches?.code ?? "?"} — ${s.title}, ${formatTime(s.starts_at)}`).join("\n")}` };
  }
  const session = pool[0]!;
  const [{ data: roster }, { data: att }] = await Promise.all([
    supabase.from("enrollments").select("students(id, full_name)").eq("batch_id", session.batch_id).eq("status", "active"),
    supabase.from("attendance").select("student_id, status").eq("session_id", session.id),
  ]);
  const people = (roster ?? []).map((r) => r.students).filter((s): s is { id: string; full_name: string } => Boolean(s)).map((s) => ({ id: s.id, name: s.full_name }));
  if (!people.length) return { text: `Batch ${session.batches?.code ?? ""} has no active students.` };
  const plan = planAttendance(text, people);
  const where = `**${session.title}** (${session.batches?.code ?? ""}, ${formatDateTime(session.starts_at)})`;
  if (!plan.ok) {
    if (plan.reason === "ambiguous") return { text: `More than one student in this batch is called ${plan.ambiguous!.map((a) => `"${a[0]!.toUpperCase()}${a.slice(1)}"`).join(", ")}. Please use their full names.` };
    const current = new Map((att ?? []).map((a) => [a.student_id, a.status]));
    return {
      text: `Session: ${where}

Tell me who is present, late or absent, for example:
- **Sab present, Amit absent**
- **Rahul aur Priya late, baaki sab present**
- **Everyone present except Neha**

Students (${people.length}): ${people.map((p) => `${p.name}${current.get(p.id) ? ` (${current.get(p.id)})` : ""}`).join(", ")}`,
    };
  }
  const changed = (att ?? []).filter((a) => plan.entries.some((e) => e.student_id === a.student_id && e.status !== a.status)).length;
  return card(supabase, "mark_attendance", { session_id: session.id, entries: plan.entries, ...(changed ? { reason: "Updated from Briwon AI by admin" } : {}) },
    `Attendance for ${where}. Check the names and press **Confirm & save**.${changed ? ` ${changed} already-saved mark(s) will change.` : ""}`);
}

async function announcement(supabase: Supabase, text: string): Promise<Reply> {
  const a = parseAnnouncement(text);
  if (!a) return { text: "What should the announcement say? Put the message after a colon, for example:\n\n**Post an announcement for all students: Tomorrow's class starts at 11 AM.**\n\nYou can say *for students*, *for trainers*, *for batch DM-01* or leave it for everyone." };
  let batchId: string | undefined;
  if (a.audience === "batch") {
    const { data: b } = await supabase.from("batches").select("id, code").ilike("code", cleanTerm(a.batchHint)).limit(1).maybeSingle();
    if (!b) return { text: `I couldn't find batch "${a.batchHint}". Check the batch code under [Batches](/admin/batches).` };
    batchId = b.id;
  }
  return card(supabase, "announcement", { title: a.title, body: a.body, audience: a.audience, ...(batchId ? { batch_id: batchId } : {}), is_pinned: a.pinned },
    "Here is the announcement. Check the title, message and audience, then press **Confirm & save** to publish it.");
}

async function admission(supabase: Supabase, text: string): Promise<Reply> {
  const a = parseAdmission(text);
  let batch: { id: string; code: string; course_id: string } | null = null;
  if (a.batchHint) {
    const { data } = await supabase.from("batches").select("id, code, course_id").ilike("code", cleanTerm(a.batchHint)).limit(1).maybeSingle();
    batch = data;
  }
  const missing = [
    !a.fullName && "full name", !a.email && "email", !a.phone && "phone number", !batch && (a.batchHint ? `a valid batch code ("${a.batchHint}" was not found)` : "batch code"),
    !a.emergencyName && "emergency contact name", !a.emergencyPhone && "emergency contact phone",
  ].filter(Boolean) as string[];
  if (missing.length) {
    return {
      text: `To admit a student I need: **${missing.join(", ")}**. Send everything in one message, for example:

**Admit Riya Sharma, riya@example.com, 9876543210, batch DM-01, emergency contact Mohan Sharma 9876500000**

Or use the full [Add Student](/admin/students/new) form (it also takes documents).`,
    };
  }
  return card(supabase, "admit_student", {
    full_name: a.fullName, email: a.email, phone: a.phone, course_id: batch!.course_id, batch_id: batch!.id,
    admission_date: todayInAcademy(), emergency_contact_name: a.emergencyName, emergency_contact_phone: a.emergencyPhone,
    ...(a.fee != null ? { fee_amount: a.fee } : {}), ...(a.dateOfBirth ? { date_of_birth: a.dateOfBirth } : {}), ...(a.address ? { address: a.address } : {}),
    send_invite: true,
  }, `Here is the admission for **${a.fullName}**. Check every detail, then press **Confirm & save** to create the student.`);
}

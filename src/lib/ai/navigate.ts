/**
 * "Fees page kholo", "open batches", "mere assignments dikhao", "daily report pe le chalo":
 * works out which portal page the person wants to open. Pure text matching, no database.
 * Only pages in that role's own menu (plus a few shared pages) can be chosen, so a student can
 * never be sent to an admin page (and the page itself checks the role again anyway).
 */
import { EXTRA_PAGES, NAV } from "@/components/layout/nav";
import type { Role } from "./matcher";

/** Words that ask to open or go somewhere (English, Hinglish, Hindi). */
const OPEN = /\b(open|kholo|khol\s*do|kholiye|khol|go\s+to|goto|take\s+me|le\s+chalo|le\s+jao|le\s+chal|chalo|jao|navigate|show\s+me\s+the|show\s+(?:the\s+)?\w+\s+page|dikhao|dikha\s*do|page\s+par|page\s+pe|page\s+pr)\b|खोलो|खोल\s*दो|दिखाओ|ले\s*चलो/i;

/** Extra words people use for a page. Keys are hrefs. */
const ALIASES: Record<string, string[]> = {
  "/admin": ["dashboard", "home", "main page", "ghar"],
  "/trainer": ["dashboard", "home"],
  "/student": ["dashboard", "home", "mera dashboard"],
  "/admin/points": ["points overview", "points", "point"],
  "/academics/points": ["student points", "students points"],
  "/admin/points/rules": ["points rules", "point rules", "rules"],
  "/admin/users/admins": ["admins", "admin list"],
  "/admin/users/mentors": ["mentors", "mentor", "trainers", "trainer", "teachers"],
  "/admin/users/students": ["users", "user management", "students list", "student accounts"],
  "/admin/users/bulk": ["bulk", "bulk add", "excel upload", "import students"],
  "/admin/users/invites": ["invites", "invitation", "activation"],
  "/admin/users/devices": ["device", "devices", "device requests", "mobile request"],
  "/admin/panels": ["student view", "mentor view", "preview", "panel"],
  "/students": ["student records", "students", "bacche", "bachhe", "my students", "mere students"],
  "/admin/students/new": ["admission", "admission form", "new student", "add student", "naya student", "dakhila"],
  "/admin/trainers": ["mentor records", "trainer records"],
  "/admin/referrals": ["referrals", "referral", "refer"],
  "/admin/courses": ["courses", "course", "modules"],
  "/admin/batches": ["batches", "batch"],
  "/academics/sessions": ["sessions", "session", "classes", "class", "attendance", "hajri", "haziri", "timetable"],
  "/admin/attendance": ["corrections", "correction", "leave", "leaves", "chhutti", "chutti", "leave requests"],
  "/academics/leave": ["leave", "leaves", "chhutti", "chutti", "corrections"],
  "/academics/assignments": ["assignments", "assignment", "homework", "tasks"],
  "/academics/projects": ["projects", "project"],
  "/academics/assessments": ["assessments", "assessment", "exam", "exams", "test", "tests"],
  "/admin/fees": ["fees", "fee", "payment", "payments", "paise", "फीस"],
  "/admin/certificates": ["certificates", "certificate"],
  "/trainer/certificates": ["certificates", "certificate"],
  "/academics/internships": ["internships", "internship"],
  "/admin/placements": ["placements", "placement", "jobs", "job"],
  "/trainer/placements": ["placements", "placement", "jobs"],
  "/announcements": ["announcements", "announcement", "notice", "notices", "ghoshna"],
  "/admin/student-report": ["student report", "students report", "student ki report", "absent list", "absent students", "follow up", "follow-ups"],
  "/admin/reports/daily": ["daily report", "today report", "aaj ki report", "din ki report", "daily"],
  "/admin/reports": ["reports", "report", "export", "exports", "csv", "excel"],
  "/admin/audit": ["audit", "audit log", "logs", "history"],
  "/admin/settings": ["settings", "setting"],
  "/notifications": ["notifications", "notification", "alerts"],
  "/account": ["account", "password", "security", "two step"],
  "/student/attendance": ["attendance", "my attendance", "hajri", "haziri", "punch", "punch in"],
  "/student/timetable": ["timetable", "schedule", "check in", "classes", "class"],
  "/student/points": ["points", "my points"],
  "/student/course": ["course", "my course", "syllabus", "modules"],
  "/student/assignments": ["assignments", "assignment", "homework"],
  "/student/projects": ["projects", "project"],
  "/student/assessments": ["assessments", "exam", "exams", "test", "tests", "result", "results"],
  "/student/certificate": ["certificate"],
  "/student/fees": ["fees", "fee", "payment", "receipt", "receipts", "फीस"],
  "/student/internship": ["internship"],
  "/student/placement": ["placement", "job", "jobs"],
  "/student/documents": ["documents", "document", "files"],
  "/student/profile": ["profile", "id card", "my id", "id"],
  "/student/referrals": ["refer", "referral", "referrals", "refer a friend"],
};

const SHARED = ["/notifications", "/account", "/announcements"];

/** Pages a role may be sent to, with their label. Admins also get the daily report. */
export function pagesFor(role: Role): { href: string; label: string }[] {
  const out = NAV[role].flatMap((s) => s.items.map((i) => ({ href: i.href, label: i.label })));
  for (const href of SHARED) if (!out.some((p) => p.href === href)) out.push({ href, label: EXTRA_PAGES[href] ?? href });
  if (role === "trainer" && !out.some((p) => p.href === "/academics/leave")) out.push({ href: "/academics/leave", label: "Leave & corrections" });
  // Points are not in the admin menu, but Briwon AI can still open them ("points kholo").
  if (role === "admin") for (const href of ["/admin/points", "/academics/points", "/admin/points/rules"]) {
    if (!out.some((p) => p.href === href)) out.push({ href, label: EXTRA_PAGES[href] ?? href });
  }
  return out;
}

export function wantsToOpen(text: string) {
  return OPEN.test(text);
}

const words = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/** The page the person asked to open, or null when it is not a navigation request or nothing fits. */
export function findPage(text: string, role: Role): { href: string; label: string } | null {
  if (!wantsToOpen(text)) return null;
  const t = words(text);
  let best: { href: string; label: string; score: number } | null = null;
  for (const p of pagesFor(role)) {
    const names = [p.label, ...(ALIASES[p.href] ?? [])];
    let score = 0;
    for (const n of names) {
      const w = words(n);
      if (w.trim() && t.includes(w)) score = Math.max(score, w.trim().length + (n === p.label ? 2 : 0));
    }
    if (score && (!best || score > best.score)) best = { ...p, score };
  }
  return best ? { href: best.href, label: best.label } : null;
}

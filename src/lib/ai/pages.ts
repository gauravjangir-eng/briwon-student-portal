/** Portal pages the assistant may link to (safe to use in browser code). */

/** Pages the assistant may link to. Links to anything else are shown as plain text. */
export const ASSISTANT_PAGES: { href: string; label: string }[] = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/users/students", label: "User Management" },
  { href: "/students", label: "Students" },
  { href: "/admin/students/new", label: "Add Student" },
  { href: "/admin/trainers", label: "Trainers & Mentors" },
  { href: "/admin/referrals", label: "Student referrals" },
  { href: "/admin/courses", label: "Courses & Modules" },
  { href: "/admin/batches", label: "Batches" },
  { href: "/admin/batches?new=1", label: "New batch form" },
  { href: "/academics/sessions", label: "Sessions & Attendance" },
  { href: "/admin/attendance", label: "Corrections & Leave" },
  { href: "/academics/assignments", label: "Assignments" },
  { href: "/academics/assignments?new=1", label: "New assignment form" },
  { href: "/academics/projects", label: "Projects" },
  { href: "/academics/assessments", label: "Assessments" },
  { href: "/admin/fees", label: "Fees" },
  { href: "/admin/fees?status=overdue", label: "Overdue fees" },
  { href: "/admin/certificates", label: "Certificates" },
  { href: "/academics/internships", label: "Internships" },
  { href: "/admin/placements", label: "Placements" },
  { href: "/announcements", label: "Notice board" },
  { href: "/events", label: "Workshops & events" },
  { href: "/support", label: "Support helpdesk" },
  { href: "/calendar", label: "Calendar" },
  { href: "/academics/exams", label: "Online exams" },
  { href: "/academics/exams/bank", label: "Question bank" },
  { href: "/student/exams", label: "My exams" },
  { href: "/admin/security", label: "Security monitoring" },
  { href: "/admin/workflows", label: "Workflow automation" },
  { href: "/library", label: "Library" },
  { href: "/student/portfolio", label: "My portfolio" },
  { href: "/admin/portfolios", label: "Student portfolios" },
  { href: "/admin/staff", label: "Staff & leave" },
  { href: "/trainer/staff", label: "My leave & profile" },
  { href: "/admin/assets", label: "Assets & inventory" },
  { href: "/reports", label: "Reports and my records" },
  { href: "/admin/holidays", label: "Holidays" },
  { href: "/academics/availability", label: "Mentor availability" },
  { href: "/admin/points", label: "Points Overview" },
  { href: "/admin/points/rules", label: "Points Rules" },
  { href: "/admin/points/badges", label: "Badges" },
  { href: "/academics/points", label: "Student points" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/reports/daily", label: "Daily report" },
  { href: "/admin/audit", label: "Audit Log" },
  { href: "/admin/settings", label: "Settings" },
  { href: "/notifications", label: "Notifications" },
  { href: "/account", label: "Account & security" },
  { href: "/verify", label: "Public certificate verification" },
  { href: "/admin/settings/assistant", label: "Briwon Assistant knowledge base" },
  { href: "/trainer", label: "Trainer dashboard" },
  { href: "/student", label: "My dashboard" },
  { href: "/student/timetable", label: "Timetable & check-in" },
  { href: "/student/attendance", label: "My attendance" },
  { href: "/student/assignments", label: "My assignments" },
  { href: "/student/projects", label: "My projects" },
  { href: "/student/assessments", label: "My assessments" },
  { href: "/student/certificate", label: "My certificate" },
  { href: "/student/course", label: "My course" },
  { href: "/student/fees", label: "My fees" },
  { href: "/student/internship", label: "My internship" },
  { href: "/student/placement", label: "My placement" },
  { href: "/student/points", label: "My points" },
  { href: "/student/referrals", label: "Refer a friend" },
  { href: "/student/profile", label: "Profile & ID" },
  { href: "/student/documents", label: "My documents" },
];

const allowed = new Set(ASSISTANT_PAGES.map((p) => p.href));
/** True for links the chat panel may render as clickable. Detail pages of known sections are allowed too. */
export function isSafePortalLink(href: string) {
  if (!href.startsWith("/") || href.startsWith("//")) return false;
  if (allowed.has(href)) return true;
  const path = href.split(/[?#]/)[0]!;
  return /^\/(admin\/(batches|courses|fees|leads)|academics\/(sessions|assignments|projects|assessments|internships)|students|student\/assignments)\/[A-Za-z0-9-]+$/.test(path) || allowed.has(path);
}

export function pageLabel(path: string) {
  const match = ASSISTANT_PAGES.filter((p) => !p.href.includes("?") && (path === p.href || path.startsWith(p.href + "/"))).sort((a, b) => b.href.length - a.href.length)[0];
  if (!match) return "a portal page";
  return path === match.href ? match.label : `a detail page under ${match.label}`;
}

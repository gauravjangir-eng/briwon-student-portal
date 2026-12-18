import {
  Award, BarChart3, Coins, BookOpen, Briefcase, CalendarDays, CalendarCheck, ClipboardCheck, ClipboardList, FileText, FolderKanban,
  GraduationCap, History, LayoutDashboard, Megaphone, Settings, ShieldCheck, UserPlus, Users, UserSquare2, UserCog, Wallet, Layers, Plane, IdCard, Building2, Gift, MailCheck, Smartphone, UsersRound, Eye, Inbox, CalendarRange, CalendarOff, Clock, LifeBuoy, CalendarHeart, FileQuestion, ShieldAlert, UserSearch, Workflow, Library, UserSquare, Boxes, BriefcaseBusiness,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/lib/auth";

/** Counts shown as a small badge next to a menu entry (e.g. pending points requests). */
export type NavBadges = Partial<Record<"pointsRequests" | "joinRequests", number>>;
export type NavItem = { href: string; label: string; icon: LucideIcon; badgeKey?: keyof NavBadges };
/** `highlight` gives the group an accent colour so it stands out in the menu. */
export type NavSection = { title?: string; highlight?: boolean; items: NavItem[] };

export const NAV: Record<Role, NavSection[]> = {
  admin: [
    { items: [{ href: "/admin", label: "Dashboard", icon: LayoutDashboard }] },
    { title: "Users & Access", items: [
      { href: "/admin/users/requests", label: "Join Requests", icon: Inbox, badgeKey: "joinRequests" },
      { href: "/admin/users/admins", label: "Admins", icon: ShieldCheck },
      { href: "/admin/users/mentors", label: "Mentors", icon: UserSquare2 },
      { href: "/admin/users/students", label: "Students", icon: Users },
      { href: "/admin/users/bulk", label: "Bulk Add Students", icon: UsersRound },
      { href: "/admin/users/invites", label: "Invites & Activation", icon: MailCheck },
      { href: "/admin/users/devices", label: "Device Requests", icon: Smartphone },
      { href: "/admin/panels", label: "Student & Mentor View", icon: Eye },
    ] },
    { title: "Records", items: [
      { href: "/admin/student-report", label: "Student Report", icon: UserSearch },
      { href: "/students", label: "Student Records", icon: UserCog },
      { href: "/admin/students/new", label: "Admission Form", icon: UserPlus },
      { href: "/admin/trainers", label: "Mentor Records", icon: IdCard },
      { href: "/admin/staff", label: "Staff & Leave", icon: BriefcaseBusiness },
      { href: "/admin/referrals", label: "Referrals", icon: Gift },
    ] },
    { title: "Academics", items: [
      { href: "/admin/courses", label: "Courses & Modules", icon: BookOpen },
      { href: "/admin/batches", label: "Batches", icon: Layers },
      { href: "/academics/sessions", label: "Sessions & Attendance", icon: CalendarCheck },
      { href: "/calendar", label: "Calendar", icon: CalendarRange },
      { href: "/admin/holidays", label: "Holidays", icon: CalendarOff },
      { href: "/academics/availability", label: "Mentor Availability", icon: Clock },
      { href: "/admin/attendance", label: "Corrections & Leave", icon: ClipboardCheck },
      { href: "/academics/assignments", label: "Assignments", icon: ClipboardList },
      { href: "/academics/projects", label: "Projects", icon: FolderKanban },
      { href: "/academics/assessments", label: "Assessments", icon: FileText },
      { href: "/academics/exams", label: "Online Exams", icon: FileQuestion },
      { href: "/library", label: "Library", icon: Library },
    ] },
    { title: "Fees & Outcomes", items: [
      { href: "/admin/fees", label: "Fees", icon: Wallet },
      { href: "/admin/certificates", label: "Certificates", icon: Award },
      { href: "/academics/internships", label: "Internships", icon: Plane },
      { href: "/admin/placements", label: "Placements", icon: Briefcase },
      { href: "/admin/portfolios", label: "Portfolios", icon: UserSquare },
    ] },
    { title: "Academy", items: [
      { href: "/announcements", label: "Notice Board", icon: Megaphone },
      { href: "/events", label: "Events", icon: CalendarHeart },
      { href: "/support", label: "Support Helpdesk", icon: LifeBuoy },
      { href: "/admin/assets", label: "Assets", icon: Boxes },
      { href: "/admin/reports/daily", label: "Daily Report", icon: CalendarDays },
      { href: "/admin/reports", label: "Reports", icon: BarChart3 },
      { href: "/admin/audit", label: "Audit Log", icon: History },
      { href: "/admin/security", label: "Security", icon: ShieldAlert },
      { href: "/admin/workflows", label: "Workflows", icon: Workflow },
      { href: "/admin/settings", label: "Settings", icon: Settings },
    ] },
  ],
  trainer: [
    { items: [{ href: "/trainer", label: "Dashboard", icon: LayoutDashboard }] },
    { title: "Teaching", items: [
      { href: "/students", label: "My students", icon: Users },
      { href: "/academics/sessions", label: "Sessions & attendance", icon: CalendarCheck },
      { href: "/calendar", label: "Calendar", icon: CalendarRange },
      { href: "/academics/availability", label: "My availability", icon: Clock },
      { href: "/trainer/staff", label: "My leave & profile", icon: BriefcaseBusiness },
      { href: "/reports", label: "Reports", icon: BarChart3 },
      { href: "/academics/leave", label: "Leave & corrections", icon: ClipboardCheck },
      { href: "/academics/assignments", label: "Assignments", icon: ClipboardList },
      { href: "/academics/projects", label: "Projects", icon: FolderKanban },
      { href: "/academics/assessments", label: "Assessments", icon: FileText },
      { href: "/academics/exams", label: "Online exams", icon: FileQuestion },
      { href: "/library", label: "Library", icon: Library },
      { href: "/trainer/certificates", label: "Certificate progress", icon: Award },
      { href: "/academics/points", label: "Student points", icon: Coins },
    ] },
    { title: "Careers", items: [
      { href: "/academics/internships", label: "Internships", icon: Plane },
      { href: "/trainer/placements", label: "Placements", icon: Briefcase },
    ] },
    { items: [
      { href: "/announcements", label: "Notice board", icon: Megaphone },
      { href: "/events", label: "Events", icon: CalendarHeart },
      { href: "/support", label: "Support tickets", icon: LifeBuoy },
    ] },
  ],
  student: [
    { items: [{ href: "/student", label: "Dashboard", icon: LayoutDashboard }] },
    { title: "Attendance", highlight: true, items: [
      { href: "/student/attendance", label: "Mark attendance", icon: CalendarCheck },
      { href: "/student/timetable", label: "Timetable & check-in", icon: CalendarDays },
      { href: "/calendar", label: "Calendar", icon: CalendarRange },
    ] },
    { title: "Points", highlight: true, items: [{ href: "/student/points", label: "My points", icon: Coins }] },
    { title: "Learning", items: [
      { href: "/student/course", label: "My course", icon: BookOpen },
      { href: "/student/assignments", label: "Assignments", icon: ClipboardList },
      { href: "/student/projects", label: "Projects", icon: FolderKanban },
      { href: "/student/assessments", label: "Assessments", icon: FileText },
      { href: "/student/exams", label: "Online exams", icon: FileQuestion },
      { href: "/library", label: "Library", icon: Library },
      { href: "/student/certificate", label: "Certificate", icon: GraduationCap },
    ] },
    { title: "My records", items: [
      { href: "/student/fees", label: "Fees", icon: Wallet },
      { href: "/student/internship", label: "Internship", icon: Plane },
      { href: "/student/placement", label: "Placement", icon: Building2 },
      { href: "/student/portfolio", label: "Portfolio", icon: UserSquare },
      { href: "/reports", label: "Download my records", icon: BarChart3 },
      { href: "/student/documents", label: "Documents", icon: ShieldCheck },
      { href: "/student/profile", label: "Profile & ID", icon: IdCard },
      { href: "/student/referrals", label: "Refer a friend", icon: Gift },
    ] },
    { items: [
      { href: "/announcements", label: "Notice board", icon: Megaphone },
      { href: "/events", label: "Events", icon: CalendarHeart },
      { href: "/support", label: "Help & support", icon: LifeBuoy },
    ] },
  ],
};

/** Extra pages that are not in the menu, for breadcrumbs and search. */
export const EXTRA_PAGES: Record<string, string> = {
  "/notifications": "Notifications",
  "/account": "Account & security",
  "/academics/leave": "Leave & corrections",
  "/academics/points": "Student points",
  // Admin: points are not in the menu any more (students see their own points). These pages still
  // open from Settings, the dashboard's "waiting for you" list and Briwon AI.
  "/admin/points": "Points",
  "/admin/points/rules": "Points rules",
  "/admin/points/badges": "Badges",
  "/reports": "Reports",
};

/** Label of the most specific menu entry that matches a path. */
export function findNavItem(role: Role, path: string): NavItem | undefined {
  const home = NAV[role][0]!.items[0]!.href;
  return NAV[role].flatMap((s) => s.items)
    // The dashboard matches only itself, so a page that is not in the menu does not light it up.
    .filter((i) => path === i.href || (i.href !== home && path.startsWith(i.href + "/")))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

/** Cookie that remembers whether the desktop sidebar is collapsed. */
export const SIDEBAR_COOKIE = "briwon_sidebar";

/**
 * Phone bottom bar: the 4 pages each role opens most, one tap away. Everything else stays in the
 * full menu ("More" opens it). `badgeKey` shows the same counts as the side menu.
 */
export const BOTTOM_NAV: Record<Role, NavItem[]> = {
  admin: [
    { href: "/admin", label: "Home", icon: LayoutDashboard },
    { href: "/students", label: "Students", icon: Users },
    { href: "/academics/sessions", label: "Attendance", icon: CalendarCheck },
    { href: "/admin/users/requests", label: "Requests", icon: Inbox, badgeKey: "joinRequests" },
  ],
  trainer: [
    { href: "/trainer", label: "Home", icon: LayoutDashboard },
    { href: "/academics/sessions", label: "Attendance", icon: CalendarCheck },
    { href: "/academics/assignments", label: "Reviews", icon: ClipboardList },
    { href: "/students", label: "Students", icon: Users },
  ],
  student: [
    { href: "/student", label: "Home", icon: LayoutDashboard },
    { href: "/student/attendance", label: "Attendance", icon: CalendarCheck },
    { href: "/student/course", label: "Course", icon: BookOpen },
    { href: "/student/points", label: "Points", icon: Coins },
  ],
};

/** The bottom-bar entry that matches a path (the dashboard matches only itself). */
export function findBottomItem(role: Role, path: string): NavItem | undefined {
  const home = BOTTOM_NAV[role][0]!.href;
  return BOTTOM_NAV[role]
    .filter((i) => path === i.href || (i.href !== home && path.startsWith(i.href + "/")))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

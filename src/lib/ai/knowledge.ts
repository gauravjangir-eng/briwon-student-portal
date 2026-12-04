/**
 * The portal guide used by "Ask Briwon AI". It describes only features that exist in this
 * codebase (pages, buttons, rules). Keep it in step with the app when features change.
 * Contains no personal data and no secrets.
 */

export { ASSISTANT_PAGES, isSafePortalLink, pageLabel } from "./pages";

// The text below is split into sections by heading and searched for staff "how do I…" questions.
export const PORTAL_KNOWLEDGE = `
# Briwon Academy Student Portal — admin guide

The portal is used by three roles: Admin, Trainer (shown as "Mentor" in User Management) and Student.
Admins see every page below. The academy runs on India time (IST, UTC+05:30); dates and times are shown in IST.
Accounts are created only by an admin through invitations; there is no public sign-up. Nobody, including admins, can see a user's password.

## Navigation (left sidebar)
- Dashboard (/admin): key numbers, charts, upcoming sessions, recent activity and pending approvals.
- Points (highlighted, near the top): Points Overview (/admin/points: top students, totals, deduction requests, reminders), Student Points (/academics/points: balances per student), Points Rules (/admin/points/rules).
- People: User Management (/admin/users), Students (/students), Add Student (/admin/students/new), Trainers & Mentors (/admin/trainers), Referrals (/admin/referrals).
- Academics: Courses & Modules (/admin/courses), Batches (/admin/batches), Sessions & Attendance (/academics/sessions), Corrections & Leave (/admin/attendance), Assignments (/academics/assignments), Projects (/academics/projects), Assessments (/academics/assessments).
- Fees & Outcomes: Fees (/admin/fees), Certificates (/admin/certificates), Internships (/academics/internships), Placements (/admin/placements).
- Academy: Announcements (/announcements), Reports (/admin/reports), Audit Log (/admin/audit), Settings (/admin/settings).
- Top bar: search (students by name, Student ID, email or phone, or jump to a page; Ctrl+K), notifications bell, profile menu (Account & security for password and two-step sign-in, Academy settings, Sign out).
- The sidebar can be collapsed with the "Collapse" button at its bottom; on phones it opens from the menu button.

## Ask Briwon AI (this assistant)
- Bottom-right button on every portal page. It is the free inbuilt Briwon Academy Assistant: it answers from the academy's own knowledge base and never uses a paid AI service. Type, or tap the mic and speak in Hindi or English (the हिं/EN button switches the voice language). Answers to spoken questions are read aloud; the speaker button in the chat header turns that off.
- Admins can ask it to prepare changes, for example: mark attendance for a session ("sab present, Amit absent"), award bonus points ("give 2 bonus points to Rahul Sharma for helping"; a bonus can be at most the limit in Points rules), publish an announcement ("post an announcement for students: …") and admit a new student (name, email, phone, batch code, emergency contact in one message). Each one appears as a card; nothing is saved until the admin presses Confirm & save, and Cancel discards it.
- Students can ask about courses, the portal and their own attendance, marks, fees and certificate.
- Edit or add answers (fees, batch timings, offers and so on) under Settings → Briwon Assistant (/admin/settings/assistant).
- Voice commands (Hindi or English, typed or spoken) that do the work: admins can mark attendance, award points, record a fee payment ("Rahul ki 5000 fees jama karo UPI se"), approve or reject leave ("sab pending leave approve karo"), post announcements, admit a student and ask "aaj ki report". Mentors can do the same for their own batches except fees and admissions. Students can say "punch in" or "kal ki chhutti chahiye kyunki …". Anyone can say "<page> kholo" to open a page.
- Every change shows a card first; confirm with the button or by saying "haan" (or "nahi" to cancel). The headphones button turns on hands-free mode: answers are read aloud and the mic opens again by itself.
- The Daily report (Admin → Academy → Daily Report, /admin/reports/daily) shows each day's classes and absentees, fees collected, admissions, submissions, leave, blocked check-ins and points, with previous days and Print / Save PDF.
- The microphone needs Chrome, Edge or Safari and the browser's microphone permission for this site. For student names by voice, the English (EN) voice mode works best.

## Recommended setup order for a new academy
1. Settings: check academy name, campus location (for GPS check-in), attendance timings and certificate rules.
2. Courses & Modules: create a course (code, name, duration), then add modules in teaching order.
3. Trainers & Mentors (or User Management → Mentors tab → New mentor): add trainers and invite them.
4. Batches: create a batch for the course and assign a trainer.
5. Add Student: admit students into the batch (this also creates the fee record).
6. Sessions: generate the timetable from the batch page, then take attendance.
7. Assignments, Projects and Assessments for the batch.

## Workflows

### Add a new student (/admin/students/new)
1. Open Add Student from the sidebar (or the "Add Student" quick action on the dashboard).
2. Student details: Full name, Email, Phone number, Date of birth, Address, Emergency contact name and phone, Admission date, Student status.
3. Course, batch & fees: choose the Course and Batch; enter the Fee amount (₹) agreed with the student; set the Fee due date. Courses do not carry a fee.
4. Admission documents (optional uploads, up to 10 MB each).
5. Leave "send invitation" ticked to email the student a link to set their password (only when email sending is configured).
6. Save. In one step this creates the student record, a unique Student ID (format BRI-2026-0001), the enrollment and the fee record.

### Create a batch (/admin/batches)
1. Go to Batches and press "New batch".
2. Fill in Course, Batch code, Name, Start date, End date, Class days, Class starts / Class ends times, Capacity, Location, Status and (optionally) Trainer.
3. Save. Open the batch to enroll students, assign trainers and generate the timetable ("Generate sessions" creates class sessions on the batch's class days and skips days that already have one).

### Assign a trainer to a batch
- Open the batch under Batches and press "Assign" in the Trainers card, pick the trainer and save. Trainers only see students and sessions of batches they are assigned to.
- Or, in User Management → Mentors, a new mentor can be assigned to batches with "Assign to batches".
- Removing a trainer from a batch is done from the same Trainers card (they lose access to that batch's students).

### Mark attendance
- Students mark their own attendance: right after they sign in, a **PUNCH IN** popup opens (also the "Mark Today's Attendance" card on their Dashboard and "Check in now" on Timetable). The server checks the time and the academy WiFi and/or GPS rules. Check-in opens 15 minutes before class (setting). Arriving 0–14 min after start = Present, 15–30 min = Late, later = Absent (all editable in Settings). They must be within the campus radius (default 150 m). Admins can also require the academy WiFi (Settings → Attendance WiFi): then a check-in counts only when the phone is on a Briwon Airtel/Jio WiFi listed there, checked by the public IP address on the server. Modes: off (GPS only), WiFi only, WiFi + GPS. If the academy IP changes, open that page on the academy WiFi and tap "Add this WiFi".
- Staff: Sessions & Attendance → open the session → Attendance register. Students who checked in appear automatically; mark the rest and press "Save attendance".
- Changing attendance that is already recorded needs a reason and an admin's approval ("Correct" → "Send for approval"). Admins approve correction requests and student leave requests under Corrections & Leave (/admin/attendance). Approved leave counts as Excused.
- A session can be rescheduled, marked completed or cancelled from its page. Cancelled sessions do not count towards attendance.

### Create and review assignments (/academics/assignments)
1. "New assignment": choose Batch and optional Module, Title, Description, Instructions, Maximum marks, Assigned on, Deadline (IST), Late submissions policy, Allowed submission types (text, file, link, GitHub/portfolio link), optional attachment, Status. Students are notified when it is published.
2. Open an assignment to see Submissions. Press "Review" on a submission, choose a Decision, add marks and Feedback, then "Save review". Every submission, resubmission and review is kept in Submission history.
- Late work: the default grace period is 7 days (Settings).

### Projects and assessments
- Projects (/academics/projects): each batch has four mini-projects and one capstone. Create teams, review submissions and record presentations.
- Assessments (/academics/assessments): schedule an assessment, then open it to record each student's score and feedback. Every grading change is kept.

### Certificate eligibility (/admin/certificates)
A student is eligible only when all 8 rules are met (defaults, editable in Settings):
1. Attendance at least 75% (a Late mark counts as 1.0 of a present mark by default).
2. At least 80% of required assignments submitted on time.
3. Each required assignment scores at least 50%.
4. All 4 mini-projects submitted.
5. Capstone submitted and presented.
6. Capstone score at least 50/100.
7. Final assessment at least 60%.
8. Fees cleared or officially waived.
The overall grade = weighted assignments 30 + projects 30 + final assessment 40. Distinction ≥ 85%, Merit 70–84%, Pass 50–69%.
The Certificates page calculates this for every student. Nothing is issued automatically: an admin presses "Approve & issue" for each eligible student. Issued certificates have a number and a QR code; anyone can check them on the public /verify page. A certificate can be revoked with a reason.

### Manage fees (/admin/fees)
- A fee record is created when a student is admitted or enrolled. The Fees page shows Billed, Collected, Outstanding and Overdue accounts, with filters.
- Open a student's fee record to: "Record payment" (Amount, Payment date, Method, Transaction/reference no., Notes) — money already received only; "Waiver" / "Waive remaining balance" with a reason and optional supporting document; "Edit total / due date".
- Payments cannot be edited or deleted. A wrong entry is voided with a reason and recorded again. Receipts can be downloaded as PDF.
- There is no online payment gateway, and the portal never stores card numbers, CVV or bank passwords.
- Fee status (pending, partially paid, paid, overdue, waived) is updated automatically.

### Users and access (/admin/users)
- Tabs for Students and Mentors. Account status: Not invited → Invited → Active; Inactive means an admin switched access off (records are kept).
- "Share access" copies the login URL, ID and email. For people who have not accepted: Resend invitation or a one-time setup link (for WhatsApp/SMS). For active people: Email a password reset link.
- Mentor IDs look like BRI-M-2026-0001. Admin accounts cannot be created from the portal, and an admin cannot deactivate their own account.

### Student referrals (/admin/referrals)
Every student has a personal referral link under "Refer a friend" (/student/referrals) that they can copy or share on WhatsApp. A friend who opens it fills a short form (name, phone, optional email, city, course and message). Each referral shows who referred them; admins set the status New → Contacted → Joined / Not interested and can keep a private note. The student sees their referrals' names and statuses, and is notified when one is contacted or joins. Rewards for students are handled offline; the portal stores no reward amounts.

### Internships and placements
- Internships (/academics/internships): create an internship (student, organization, mentor, dates); students submit weekly reports, mentors review them, track tasks and approve completion.
- Placements (/admin/placements): applications, interview rounds and outcomes per student. Offer details are confidential.

### Points (/admin/points)
Students earn points for attendance and work by rules. Trainers can award bonuses; deductions requested by trainers wait for admin approval.
- Points Overview (/admin/points): totals, top students, students with low balances, pending deduction requests, recent transactions and "Send points reminder" (notifies every active student of their balance; also sent automatically every Monday morning).
- Points Rules (/admin/points/rules): change how many points each activity gives or takes. Rule changes create a new version; past transactions keep their value.

### Reports (/admin/reports)
Download CSV exports (open in Excel or Google Sheets), filtered by batch and date range.

### Announcements, notifications, audit log
- Announcements reach the chosen audience. Notifications are listed under the bell.
- Audit Log shows who changed what and when; entries cannot be edited or deleted.
- "Send alerts & reminders" (bottom of the dashboard) sends attendance warnings, deadline reminders and low-performance alerts now; they also run automatically every day at 7:00 AM IST.

## Dashboard metrics — what they mean
- Total Students: student records that are not archived. Active Students: those with status Active.
- Active Trainers: trainer records with status Active. Active Courses: courses with status Active. Running Batches: batches with status Active.
- Pending Reviews: assignment submissions (submitted, late or under review) plus project submissions (submitted or under review) waiting for a review.
- Student admissions: students per month by admission date, last 12 months.
- Attendance trend: per week, (present + late) ÷ all attendance marks for sessions in that week. A week with no marked attendance shows no point.
- Fee collection: totals over all fee records; payments received per month exclude voided payments.
- Assignment completion: submissions received ÷ (active students in the batch × published assignments whose deadline has passed).
- Student progress: enrollments by status (Studying = active, Completed, Transferred, Withdrawn).
- Certificates issued: approved certificates per month by approval date.
- Pending approvals & alerts: overdue fees, attendance corrections, leave requests, certificates awaiting approval, points deduction requests, submissions to review.
Why a number can be zero: there are no records of that kind yet (for example no students admitted, no sessions marked), the records have a different status (for example batches still "planned" are not "running"), or the item has not reached its trigger (assignments count only after their deadline).
`.trim();

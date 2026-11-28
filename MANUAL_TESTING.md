# Manual testing by role (local)

**URL:** http://localhost:3000 (start one dev server with `npm run dev`; local Supabase must be running).
**Emails sent locally** (invites, password resets) arrive in Mailpit: http://127.0.0.1:54324.

## Test logins

These come from `supabase/seed.sql` and exist **only in the local database**. All use the password **`Briwon@2026`**. They are not production accounts.

| Role | Email | What they can see |
| --- | --- | --- |
| Admin | admin@example.com | Everything |
| Trainer | trainer@example.com (Ananya Mehta) | Batches FSWD-2026-A, DA-2026-A, TEST-B1, TEST-B2 |
| Trainer | trainer2@example.com (Rohan Verma) | Batch UIUX-2026-A only |
| Student | student@example.com (Aarav Sharma) | Own records, Full Stack batch, has an issued certificate |
| Student | student2@ … student5@example.com | Own records |
| Student | test.student1@example.com (TEST Student One) | Test student created during testing (same password) |

Tip: to be signed in as two roles at once, use http://localhost:3000 in one window and http://127.0.0.1:3000 in another (they keep separate sessions), or use a private window.

## 1. Login, refresh, logout (each role)

1. Open http://localhost:3000/admin while signed out. You land on the sign-in page (the address keeps `?next=/admin`).
2. Sign in. You go back to the page you asked for, or to your own dashboard:
   - Admin → `/admin`, Trainer → `/trainer`, Student → `/student`.
3. Press **F5**. You stay signed in on the same page.
4. Close the tab, open http://localhost:3000 again and go to your dashboard. You are still signed in.
5. Top right → your name → **Sign out**. You land on the sign-in page.
6. Press the browser **Back** button, or open your dashboard address. You are sent to sign-in again, not shown the old page.
7. Wrong password: an error message appears and you stay on sign-in.

## 2. Admin (admin@example.com)

Open each item in the left menu. Each should load without errors:
Dashboard · Students · Enquiries · New admission · Trainers & mentors · Courses & modules · Batches · Sessions & attendance · Corrections & leave · Assignments · Projects · Assessments · Fees · Certificates · Internships · Placements · Announcements · Points & rules · Reports & exports · Audit log · Settings.

Spot checks:
- Students → open **TEST Student One** → profile shows enrollments, documents, fees, points card.
- Certificates → status filters work; clicking a name shows the full checklist.
- Points & rules → the rule list shows values and versions.

Wrong-role pages (should redirect to `/admin`): http://localhost:3000/trainer, http://localhost:3000/student/points

## 3. Trainer (trainer@example.com)

Menu: Dashboard · My students · Sessions & attendance · Leave & corrections · Assignments · Projects · Assessments · Certificate progress · Student points · Internships · Placements · Announcements.

Check that the trainer only sees their own batches:
- **My students** lists FSWD, DA and TEST students, but **not** Meera Iyer or Ishaan Gupta (UI/UX batch).
- http://localhost:3000/students/50000000-0000-0000-0000-000000000004 (Meera, UI/UX) shows **404 / not found**.
- Sessions, Assignments, Projects and Assessments only show FSWD / DA / TEST batches.
- Placements: no offer details or staff notes are shown.

Wrong-role pages (should redirect to `/trainer`): http://localhost:3000/admin, http://localhost:3000/admin/fees, http://localhost:3000/student

Repeat the batch check with **trainer2@example.com**: they should see only UI/UX students (Meera, Ishaan) and none of the FSWD students.

## 4. Student (student@example.com)

Menu: Dashboard · My course · Timetable & check-in · Attendance · Assignments · Projects · Assessments · Certificate · My points · Fees · Internship · Placement · Documents · Profile & ID · Announcements.

Check that only Aarav's own data appears:
- Profile & ID shows **BRI-2026-0001**, Aarav Sharma.
- Certificate shows the issued certificate **BRI-CERT-2026-0001** and **Download PDF** works.
- My points shows only Aarav's rows.
- Fees shows only Aarav's fee and payments.

Wrong-role pages (should redirect to `/student`): http://localhost:3000/admin, http://localhost:3000/students, http://localhost:3000/academics/sessions, http://localhost:3000/trainer

## 5. Public page (signed out)

- http://localhost:3000/verify → enter **BRI-CERT-2026-0001** and **Aarav Sharma** → "authentic and valid". A wrong name → "No certificate matches". Only name, course, number, date and grade are shown.

## Automated check (already run)

A script signed in as admin, trainer and student and opened all 53 portal pages, including another batch's records, plus every page while signed out: **218 of 218 behaved correctly** (allowed pages load; wrong-role pages redirect with HTTP 307; other batches' records return 404; signed-out visits go to sign-in).

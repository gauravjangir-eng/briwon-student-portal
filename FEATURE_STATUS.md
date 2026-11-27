# Feature status checklist

Checked against Parth's full requirements on 27 Nov 2026 by reading the code, the five migrations and the docs, and by running the checks below. "Tested" means tested live in the browser or by a script against the local database tonight; "built" means the code and database rules exist and the automated tests cover them, but nobody has clicked through it yet.

Baseline checks (before any change): ESLint clean, TypeScript clean, unit tests 26/26, database integration tests 30/30 (RLS isolation, role escalation, attendance timing, late policies, fees, certificates, storage).

Legend: ✅ done and tested · 🟡 built, not yet tested live · 🔶 partly built, gap listed · ❌ missing

## 3. Roles and permissions
| Item | Status | Notes |
| --- | --- | --- |
| Admin / Trainer / Student roles, separate navigation | ✅ | |
| Server-side checks + RLS on every table | ✅ | integration tests cover isolation and role escalation |
| Trainer limited to assigned batches | ✅ | |
| Mentor = trainer role | ✅ | labelled "Trainer / mentor" |

## 4. Admission and students
| Item | Status | Notes |
| --- | --- | --- |
| Admission form with all fields, fee amount/status | ✅ | |
| Student ID from the database (BRI-2026-0001) | ✅ | |
| Duplicate email blocked | ✅ | |
| Invitation flow, student sets own password | ✅ | fixed in Stage 2: inviting an admitted student always failed |
| Document upload on admission and on the profile | ✅ | fixed in Stage 2: files over 1 MB crashed the page |
| Edit details, lifecycle statuses (active, inactive, suspended, graduated, withdrawn) | ✅ | |
| Archive instead of delete, history kept | ✅ | restore now sets the student back to active |
| Search, filters, pagination, CSV export | ✅ | |
| Admit from enquiry | ✅ | |

## 5. Courses, modules, batches, enrollment
| Item | Status | Notes |
| --- | --- | --- |
| Course name, description, duration, status, modules | ✅ | |
| Course learning objectives | ✅ | added in Stage 3, shown to students on "My course" |
| Module title, description, order | ✅ | |
| Module learning resources | ✅ | added in Stage 3 (links: video, reading, slides, repository, tool) |
| Batch code, course, dates, schedule, trainer, capacity, status | ✅ | |
| Enroll, duplicate / full / inactive batch blocked | ✅ | |
| Transfer and withdraw, enrollment history | ✅ | withdrawal now asks for a reason |
| Fee record on withdraw / re-enroll | ✅ | Stage 5: balance stays outstanding, one-click waiver with reason, waiver history |

## 6. Sessions and attendance
| Item | Status | Notes |
| --- | --- | --- |
| Session fields, classroom location | ✅ | |
| Online meeting link | ✅ | added in Stage 3, "Join online" on the student timetable and dashboard |
| Present / Late / Absent / Excused, 0–14 / 15–30 / >30 rule, configurable | ✅ | |
| GPS only at check-in, radius, accuracy, duplicates, enrollment check | ✅ | real-phone GPS prompt not tested |
| Corrections, leave, audit history | ✅ | |
| Late counts toward % (configurable weight) | ✅ | default 1.0, Parth not yet asked |

## 7. Assignments and submissions
| Item | Status | Notes |
| --- | --- | --- |
| Create with instructions, batch, deadline, marks, attachment, late policy | ✅ | |
| Text, file, project link, GitHub/portfolio link submissions | ✅ | |
| All six submission statuses, history, timestamps | ✅ | DB rules covered by integration tests |
| Review, marks, feedback, revisions, approval | ✅ | |
| File type/size checks, private storage, isolation | ✅ | integration tests |

## 8. Projects and assessments
| Item | Status | Notes |
| --- | --- | --- |
| 4 mini-projects + capstone + presentation, review, marks, history | ✅ | Stage 5: description, start date, Not started / In progress, full history |
| Team projects | ✅ | Stage 5: one member submits for the team, review applies to all |
| Named mentor per project | ✅ | Stage 5: must be a trainer of the batch |
| Assessment title, batch, date, max marks, marks, feedback, status, history | ✅ | Stage 5: description, instructions, grading history, upcoming vs results |
| Assessment type | ✅ | Stage 5: Quiz, Practical, Theory, Capstone presentation, Final |

## 9. Certificates
| Item | Status | Notes |
| --- | --- | --- |
| 8-rule eligibility checklist, configurable, grades | ✅ | Stage 6: Passed / Pending / Not met per rule, admin dashboard, trainer progress page |
| Admin approval, number, PDF, QR, public verify page, revocation | ✅ | Stage 6: verify by number or QR, revoke with reason and history; PDF downloads but not checked visually on paper |

## 10. Fees
| Item | Status | Notes |
| --- | --- | --- |
| Total, paid, balance, due date, status, partial payments, history | 🟡 | integration tests |
| Discounts / waivers, receipts, append-only payments, overdue report | 🟡 | Stage 2: payments and waivers can no longer exceed the fee |
| No card data stored | ✅ | |

## 11–12. Internships and placements
| Item | Status | Notes |
| --- | --- | --- |
| Internship dates, mentor, status, tasks, weekly reports, feedback, approval | ✅ | Stage 7: progress history, notifications |
| Internship final evaluation (score) | ✅ | Stage 7: required before completion approval |
| Placements: company, role, rounds, application and offer status, notes | ✅ | Stage 7: separate offer status; staff notes admin-only |
| Resume and portfolio links | ✅ | Stage 7: resume file or link, portfolio link |
| Mock interview records | ✅ | Stage 7: trainers for own students, admins for all; students see their own |
| Status names "Interviewed" and "Placed" | ✅ | Stage 7 |
| No placement guarantee wording | ✅ | |

## 13–14. Dashboards, reports, extras
| Item | Status | Notes |
| --- | --- | --- |
| Admin, trainer, student dashboards from real data | 🟡 | |
| Announcements, timetable, leave, notifications, audit log, CSV exports | 🟡 | |
| Low-attendance / overdue-fee / deadline alerts | 🟡 | run by the "Run daily alerts" button |
| Trainer workload, student scorecard, 360 profile | 🟡 | |
| Email reminders | ❌ | needs a real email provider (Parth's approval) |

## 16. Authentication
| Item | Status | Notes |
| --- | --- | --- |
| Sign in, sign out, role redirects, protected routes | ✅ | |
| Password reset | 🟡 | worked earlier through Mailpit |

## Stage plan from here
- **Stage 2 (fix incomplete existing functionality):** live-test the 🟡 items in sections 4–5 (invite, documents, archive, status changes, transfer/withdraw, admit from enquiry) and fix what breaks.
- **Stages 3–5:** add the ❌/🔶 items for courses (learning objectives, module resources) and sessions (meeting link).
- **Stages 6–10:** live-test assignments, projects, assessments, fees, certificates, internships, placements; add team projects, project mentor, assessment types, internship final evaluation, mock interviews, placement status names.
- **Stages 11–14:** dashboards and alerts check, security and permission pass, responsive pass, deployment prep (needs Parth's approval for any hosted service).

## Student points and behaviour score (added 28 Nov 2026)
| Item | Status | Notes |
| --- | --- | --- |
| Ledger, balance from transactions, append-only with reversals | ✅ | `points_transactions`; balance = sum of rows |
| Automatic rules: attendance, late streak, assignments (on time / late / missed / approved), mini-project, assessment | ✅ | database triggers on the real events; 47-check live script |
| Duplicate protection | ✅ | one active row per rule + source; idempotency keys for manual awards |
| Corrections, extensions, cancelled classes, withdrawn approvals | ✅ | reversal rows, never edits |
| Behaviour bonus (trainer), deduction requests (admin approves), adjustments and reversals (admin) | ✅ | reasons required, audit log |
| Configurable rules with versions, negative-balance switch | ✅ | Admin → Points & rules |
| Student, trainer and admin screens | ✅ | My points, Student points, Points & rules, points card on the student profile |

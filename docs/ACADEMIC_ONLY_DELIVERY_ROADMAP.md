# Academic-only delivery roadmap

Status: implementation roadmap; not a claim of completed functionality.

## Release gate
- Typecheck, unit tests, Firestore rules tests, build, and smoke tests must pass before merging.
- Do not merge exam-resource upload until Firebase Storage rules restrict write/read by authenticated branch and staff roles.
- Do not expose exam papers or answer keys to student/parent clients before authorized release.
- All approvals and result publication must use audited server-side transitions.

## Phase A: Exam Maker
- PDF upload with secure private storage; extract every text page with progress, OCR fallback for scans.
- Teacher-reviewed question suggestions; chapter/page citations, syllabus outcome references.
- Question bank: type, difficulty, marks, options, answer key, source and version history.
- Blueprint: section marks, target marks, duration, no duplicate questions, answer key completeness.
- Draft -> submitted -> moderated -> approved -> locked; independent approvers.
- Date sheet: date/time conflicts, approvals, versioned publication, class/branch PDF.

## Phase B: Curriculum and resources
- One branch/academic-year/class/subject/chapter/outcome identity model.
- Map teacher resources and uploaded books to chapters and learning outcomes.
- Track revisions, resource access, copyright/permission, review status.

## Phase C: Teaching
- Lesson plan -> timetable period -> teaching log -> homework -> student submission.
- Teacher review and principal oversight; avoid duplicate academic records.

## Phase D: Assessment and support
- Exam paper -> assessment -> marks -> result -> report card.
- Learning-outcome mastery and remedial plans; teacher-approved recommendations.
- Controlled result corrections and immutable publication snapshots.

## Phase E: Cross-branch monitoring
- Consistent denominator definitions for completion, outcomes and attendance.
- Role- and branch-scoped reporting, auditable exports and pagination.

## Acceptance checks
- Teacher cannot access another branch's papers or resources.
- Student cannot fetch unpublished questions or answer keys.
- Author cannot approve own exam paper.
- Submitted/approved papers cannot be silently changed.
- Date sheet conflicts are blocked, including room/invigilator overlap.
- Marks totals, duration and missing answer keys fail validation.
- Academic data remains usable independent of fee/payment status.

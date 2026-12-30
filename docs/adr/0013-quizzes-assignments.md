# ADR 0013: Quizzes, assignments and submissions

Status: accepted (Step 13, 2026-12-03)

## Context

Requirements §5 ask for quizzes (multiple choice, matching, ordering, image questions, short answers) and for assignments that children hand in and trainers review. Children are 4 to 16: feedback must be clear and every attempt should teach something. Trainers arrive in Step 14, but they already exist as users with `cohorts.teach`.

## Decision

- **A quiz is a lesson** of type `QUIZ` (`Quiz` 1:1 with `Lesson`, `QuizQuestion`, `QuizAttempt`). Question kinds: `SINGLE`, `MULTIPLE`, `MATCHING`, `ORDERING`, `SHORT`. Any question can show a picture (a lesson image file): that is the "image question".
- **The answer key never reaches the child.** Staff author correct answers by position; the service turns them into random 8-hex ids (an id never hints at the answer). The child receives the questions without the key, with choices, right-hand matches and ordering items shuffled. Grading runs on the server only (`gradeQuiz` in `@masaqy/contracts`, a pure function with unit tests).
- **Grading is all-or-nothing per question**, which keeps feedback clear for children. Short answers are compared after normalising: case, spaces, punctuation, Arabic diacritics and tatweel, alef forms, taa marbuta / haa, alef maqsura / yaa, and Arabic-Indic digits.
- **After each attempt the child sees which answers were right, and the right answers.** An attempt is a snapshot (answers, results, score), so editing a quiz later never changes past scores. `maxAttempts` (optional) is enforced in a transaction, and two simultaneous attempts collide on a unique index (409).
- **Passing completes the lesson.** The "I finished" button is refused for quiz lessons (409). A quiz lesson can only be published once it has questions, and a published quiz cannot be emptied.
- **Assignments belong to a group** (`Assignment` → `Cohort`). Staff = an admin (`lessons.manage`) or **the trainer assigned to that group** (`cohorts.teach` + `cohort.trainerId`), checked in the service. Another trainer gets 403.
- **Submissions** (one per child and assignment): text plus up to 3 files (PNG, JPEG, WebP, PDF; 10 MB; checked by their first bytes) in the private `submissions` bucket. They are streamed only to the child who owns them and to the group's staff. A child can update a submission until it is reviewed. A submission after the due date is accepted but marked late. At most 30 unattached files per child, so storage cannot be filled.
- **Nothing is lost:** an assignment with submissions cannot be deleted (unpublish it), and its maximum score cannot drop below a score already given.

## Consequences

- Step 14 (trainer dashboard) reuses the same endpoints: trainers already pass the group check.
- Step 15 can use passed quizzes and reviewed scores for certificates.
- Partial credit (for example, matching pairs) could be added later in `gradeQuestion` without a data migration, because attempts keep their own results.

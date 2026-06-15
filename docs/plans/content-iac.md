# Content as code (`schoolctl apply`)

Authoring is declarative. You describe **curricula**, **schools**, and the content
(subjects, lessons, assignments, quizzes) in YAML (JSON also accepted) under `content/`,
then push them with `schoolctl`. It's `kubectl apply` for your classroom: idempotent,
version-controlled, reviewable.

**Students are not in here** — they self-register and enroll with a school's join code.
`schoolctl` owns *content* (incl. schools + their join codes); the app owns *people and
activity*.

## Identity & reconciliation

Every content record carries a stable, human-chosen **`key`** (a slug). `schoolctl`:

1. Reads + validates all files under `content/`.
2. Resolves relations by `key` → PocketBase record id (a school's `curriculum`, a lesson's
   `subject`/`curriculum`, a quiz's `lesson`, etc.).
3. **Upserts** by `key`: create if absent, patch changed fields if present.
4. With `--prune`, deletes records previously managed by `schoolctl` that are no longer
   declared.
5. Uploads referenced attachments from `content/files/` into PocketBase file fields.
   Attachments are reconciled by **filename**: adding, removing, or renaming a file
   re-uploads; editing a file's contents under the same name is treated as unchanged
   (rename it, or `--prune`+re-add, to force a re-upload).

Idempotent (re-run = no-op). `schoolctl diff` shows the plan without applying. Runtime data
(`quiz_attempts`, `submissions`, `lesson_progress`) and `users` are never touched.

## Commands

```
schoolctl apply  [-f content/] [--prune] [--dry-run]   # reconcile content → PocketBase
schoolctl diff   [-f content/]                          # show what apply would change
schoolctl export [-o content/]                          # dump current content back to YAML
```

Auth: `schoolctl` authenticates as the PocketBase superuser via `POCKETBASE_URL`,
`PB_SUPERUSER_EMAIL`, `PB_SUPERUSER_PASSWORD` (env). Locally, point it at a port-forwarded
service; in-cluster it can run as a one-shot Job.

## File format

```yaml
# content/curricula.yaml
curricula:
  - key: science-9
    name: 9th Grade Science
    description: A full year of physical and life science.

# content/schools.yaml
schools:
  - key: homeschool-2026
    name: Mau Homeschool 2026
    curriculum: science-9
    join_code: SCI-9-2026        # students enroll with this
    teacher_code: SCI-9-TEACH    # teachers enroll with this (optional)
    active: true

# content/subjects.yaml
subjects:
  - key: physics
    curriculum: science-9
    name: Physics
    color: "#6366f1"
    icon: "atom"
    sort: 1

# content/lessons/newtons-laws.yaml
lessons:
  - key: newtons-laws
    curriculum: science-9
    subject: physics
    title: Newton's Laws of Motion
    published: true
    body: |
      ## Newton's Three Laws
      1. An object in motion stays in motion...
    attachments:
      - files/newtons-laws.pdf

# content/assignments/forces-lab.yaml
assignments:
  - key: forces-lab
    curriculum: science-9
    lesson: newtons-laws
    subject: physics
    title: Forces Lab Write-up
    due_date: 2026-09-15
    instructions: |
      Run the cart-and-ramp experiment and submit your data + conclusions.

# content/quizzes/newtons-laws.yaml
quizzes:
  - key: newtons-laws-quiz
    curriculum: science-9
    lesson: newtons-laws        # passing completes the lesson (open Q #3)
    title: Newton's Laws Quiz
    pass_threshold: 70
    questions_per_attempt: 5    # show 5 random questions from the pool each attempt (0 = all)
    questions:
      - key: q1
        type: multiple_choice            # multiple_choice | multi_select | true_false | short_answer
        prompt: "Which law explains why you lurch forward when a car brakes?"
        choices: ["First law", "Second law", "Third law"]
        correct: "First law"
        points: 1
        explanation: "Inertia — an object in motion stays in motion."
      - key: q2
        type: true_false
        prompt: "Force equals mass times acceleration."
        correct: true
      - key: q3
        type: short_answer
        prompt: "Name the unit of force."
        correct: ["newton", "newtons", "N"]   # accepted answers (case/space-insensitive)
```

`questions` nest under their quiz for authoring; `schoolctl` flattens them into the
`questions` collection keyed `<quiz-key>:<question-key>`. `correct` lands in the **hidden**
`correct_answer` field, never sent to a student. Author a larger pool than
`questions_per_attempt` so retries show different questions. `short_answer` answers are
**fuzzy-matched** (small typos still count), so list the main accepted forms in `correct`.

## Validation (fail before touching PocketBase)

`schoolctl` rejects a bad plan up front: duplicate keys, dangling relations (school → unknown
curriculum, content → unknown curriculum/subject, quiz → missing lesson), duplicate
`join_code`s, question `type`/`correct` mismatches (e.g. a `multiple_choice` whose `correct`
isn't one of `choices`), missing attachment files, and unknown fields. Validation is
unit-tested and shares grading-relevant shapes with the `pb_hooks` grader.

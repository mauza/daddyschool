# Data model

All collections live in PocketBase, created by `pb_migrations` (baked into the image) so
schema + access rules are versioned and applied on boot. Two roles: **teacher** (you, also
superuser) and **student**.

- **Content collections** — `curricula`, `schools`, `subjects`, `lessons`, `assignments`,
  `quizzes`, `questions` — each carry a unique **`key`** field; `schoolctl apply` upserts
  against it. You own these.
- **Runtime collections** — `quiz_attempts`, `submissions`, `lesson_progress` — written by
  the app, never by `apply`.
- **`users`** — students self-register; not managed by IaC.

## Scoping: school → curriculum → content

A **school** points at one **curriculum**; subjects/lessons/assignments/quizzes belong to a
curriculum. A **student** belongs to a school. So a student's visible content is everything
in `student.school.curriculum`. PocketBase access rules traverse the relations
(`@request.auth.school.curriculum = curriculum`), so scoping needs no per-student lists.

```
curriculum ──< subjects / lessons / assignments / quizzes ──< questions
     ▲
school (join_code) ──< users(student)
```

## Collections

### `curricula`
`key` (unique), `name`, `description`, `sort`.

### `schools`
`key` (unique), `name`, `description`, `curriculum` (relation → curricula),
`join_code` (text, unique — students enter this at signup), `active` (bool).

### `users` (auth collection, extended) — students self-register
| field | type | notes |
|-------|------|-------|
| email / password | auth | student sets their own; email verification on |
| `display_name` | text | |
| `role` | select | `teacher` \| `student`; **forced to `student` on self-signup** by hook |
| `school` | relation → schools | **set by the signup hook from the join code**, not by the client |
| `avatar` | file | optional |

### `subjects`
`key` (unique), `curriculum` (relation), `name`, `color`, `icon`, `sort`.

### `lessons`
`key` (unique), `curriculum` (relation), `subject` (relation), `title`, `body` (editor),
`attachments` (file[]), `sort`, `published` (bool).

### `assignments`
`key` (unique), `curriculum` (relation), `lesson` (relation, optional), `subject`
(relation, optional), `title`, `instructions` (editor), `attachments` (file[]),
`due_date` (date, optional), `published` (bool).

### `quizzes`
`key` (unique), `curriculum` (relation), `lesson` (relation, optional), `title`,
`description`, `pass_threshold` (number, %), `published` (bool).

### `questions`
| field | type | notes |
|-------|------|-------|
| `key` | text, unique | `<quiz-key>:<question-key>` (set by `schoolctl`) |
| `quiz` | relation → quizzes | |
| `prompt` | editor | |
| `type` | select | `multiple_choice` \| `multi_select` \| `true_false` \| `short_answer` |
| `choices` | json | options for choice types |
| `correct_answer` | json | **HIDDEN field** — never returned to students |
| `points` | number | default 1 |
| `explanation` | text | shown after grading |
| `sort` | number | |

### `quiz_attempts` (runtime)
`quiz` (relation), `student` (relation), `answers` (json; the hook annotates per-question
correctness), `score`, `max_score`, `passed` (bool), `started_at`, `completed_at`.
Multiple attempts allowed (open question #4); dashboard surfaces best score.

### `submissions` (runtime)
`assignment` (relation), `student` (relation), `content` (text/editor), `attachments`
(file[]), `status` (`submitted` \| `graded`), `grade`, `feedback`, `submitted_at`.

### `lesson_progress` (runtime)
`student` (relation), `lesson` (relation), `status` (`not_started` \| `in_progress` \|
`completed`), `completed_at`. One row per (student, lesson).

## Self-signup via join code (`pb_hooks/signup.pb.js`)

The `users` create rule is open (anyone may attempt), but a hook
(`onRecordCreateRequest("users")`) enforces enrollment:
1. Read the submitted **join code** (a transient field on the request, not stored).
2. Look up an `active` school with that `join_code`. **No match → reject the signup** —
   this is the access gate (no code, no account).
3. Set `school` to that school and **force `role = "student"`** (ignore any client-supplied
   role/school).
4. PocketBase sends the verification email; access is gated on verification (open Q #1).

Password reset uses PocketBase's built-in flow (needs SMTP — see deployment).

## Hiding the answer key

`questions.correct_answer` uses PocketBase's per-field **Hidden** flag — omitted from API
responses for non-superusers. The grading hook uses direct DB access (bypasses hiding) to
read it. (Fallback: a separate `question_keys` collection only the hook reads.)

## Access rules (sketch)

- **content** (subjects/lessons/assignments/quizzes/questions) — list/view:
  `@request.auth.role = "teacher"` **or** (`published = true` **and**
  `@request.auth.school.curriculum = curriculum`). Create/update/delete: teacher/superuser
  (in practice `schoolctl`/admin).
- **schools / curricula** — students may view their own school (for the join screen, a
  code-lookup is allowed); teacher manages all.
- **lesson_progress / quiz_attempts / submissions** — a student lists/views/creates **only
  their own** (`student = @request.auth.id`); teacher sees all. `score`/`passed`/`grade` set
  by the server, not writable by students.
- **users** — a student may view/update only their own profile (not `role`/`school`);
  teacher manages all.

## Server-side grading (`pb_hooks/grading.pb.js`)

On `quiz_attempts` **create**: load the quiz's questions incl. hidden `correct_answer`
(direct DB), score each by `type` (`multiple_choice`/`true_false` exact; `multi_select` set
equality; `short_answer` normalized match against the accepted list), set
`score`/`max_score`/`passed = score/max >= pass_threshold`, annotate `answers` with
per-question correctness + `explanation`. If passing and the quiz has a `lesson`, upsert
`lesson_progress` → `completed` (open Q #3). Grading shapes stay consistent with
`schoolctl` validation.

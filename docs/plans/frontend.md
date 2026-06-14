# Frontend (student app)

React 19 + Vite + TypeScript + Tailwind v4 + react-router-dom + the PocketBase JS SDK —
same stack as `informed-citizenry/web`. The built app is baked into the PocketBase image's
`pb_public/` and served at `/` from the same origin as the API. Web-first, installable as a
PWA. No Capacitor in v1.

Audience is **teenagers**, so the look is clean and modern — closer to a real LMS than a
kids' app: readable typography, subtle color, optional dark mode, dense-enough layouts,
keyboard-friendly. Not childish.

**v1 is the student-facing app only** — there is no authoring UI (authoring is YAML +
`schoolctl apply`). Your oversight (viewing all students' progress, grading free-text
submissions, one-off edits) uses the **PocketBase admin at `/_/`**.

## Key libraries

- `pocketbase` — JS SDK for auth + collection reads/writes + file URLs + realtime.
- `react-router-dom` — routing + auth gating.
- Content rendering: `react-markdown` + `remark-gfm` if lesson bodies are markdown, or
  render the PocketBase rich-text (`editor`) HTML directly. (No editor needed — read-only.)
- Tailwind v4 via `@tailwindcss/vite`.

## Auth & enrollment

- `lib/pb.ts` exports a singleton PocketBase client; token persisted via `authStore`.
- `/signup` — **self-registration**: email, password, display name, and a **school join
  code**. The signup hook validates the code, sets the student's school, and forces the
  student role. After signup the student verifies their email (open Q #1).
- `/login`, `/verify`, `/reset-password` — standard PocketBase auth flows.
- `<RequireAuth>` wraps app routes; a logged-in teacher is nudged to the admin (`/_/`).

## Student routes

| Route | Screen |
|-------|--------|
| `/signup` `/login` | **Auth** — register with a join code, or sign in. |
| `/` | **Dashboard** — "Keep going" (in-progress lessons), assignments due, latest quiz results, a progress summary for their school's curriculum. |
| `/lessons` | Lessons grouped by subject; completed ones get a check. |
| `/lessons/:key` | **Lesson view** — rendered content + attachments; "Mark as done" (writes `lesson_progress`); "Take the quiz" CTA if one is linked. |
| `/assignments` | Assigned work with due dates + status. |
| `/assignments/:key` | **Assignment view** — instructions + submit (text and/or file upload → `submissions`); shows teacher feedback once graded. |
| `/quizzes/:key` | **Quiz player** — question at a time (or list); submit creates `quiz_attempts`; results screen shows score, pass/fail, and per-question explanations. |
| `/me` | **My progress** — lessons covered, assignments submitted, quiz scores over time. |

All reads are scoped by access rules to what's assigned to the signed-in kid.

## Design notes

- Teen-appropriate: clean modern UI, readable typography, optional dark mode, sensible
  density, keyboard-friendly. Works well on phone, tablet, and laptop.
- Realtime "graded"/"new feedback" updates via the PB SDK are a nice later touch, not v1.
- PWA shell for installability; content still needs the network.

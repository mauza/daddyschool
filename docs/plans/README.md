# DaddySchool — Plan

A private "Canvas-lite" learning platform for teens: **you** define **schools** and their
**curricula** as declarative content (YAML/JSON); **students sign themselves up** with their
email, join a school via a code, and work through that school's curriculum — seeing what
they've covered and proving understanding with quizzes.

Backend is **just PocketBase**. Deployed at **`school.mau.guru`** on the home Kubernetes
cluster via the `home-k8s` GitOps repo, in its own namespace with its own PVC.

> Status: **proposed** — nothing built yet. Review, then we start.

## Core concepts

- **School** — a program you define (e.g. "9th Grade", "Homeschool Science"). It has a
  **join code** students use to enroll, and points at one **curriculum**.
- **Curriculum** — the body of educational content: subjects, lessons, assignments, and
  quizzes. Defined as code; reusable across schools.
- **Student** — a teen who self-registers (email + their own password), enters a school's
  join code, and then sees that school's curriculum.

## Goals

- **Students self-enroll**: sign up with email, set their own password, verify, and join a
  school with a code — then see their dashboard of lessons, assignments, and quiz results.
- **You author as code**: schools, curricula, subjects, lessons, assignments, and quizzes
  live in YAML/JSON in this repo and are pushed with an idempotent **`schoolctl apply`** —
  no UI, fully version-controlled.
- **Quizzes prove understanding**: multiple choice / true-false / short answer, graded
  **server-side inside PocketBase** so students never see the answer key.
- **Progress is visible**: per-student history of lessons covered, assignments submitted,
  and quiz scores (students see their own; you see everyone via the PocketBase admin).

## Non-goals (for v1)

- **An authoring UI** — authoring is the YAML + `apply` flow, by design.
- **Open/anonymous access** — signup requires a valid school join code, so only people you
  give a code to can create an account.
- Native mobile apps (web-first; installable PWA).
- Payments, gradebook exports, LMS standards (SCORM/LTI), live video.

## Technology decisions

| Layer | Choice | Why |
|-------|--------|-----|
| Backend | **PocketBase, official binary** — own namespace + PVC | Auth (self-signup, email verify, password reset), collections, file storage, admin UI. One process. |
| Schema | **`pb_migrations`** (baked into the image) | Collections + access rules, versioned, applied on boot. |
| Signup + grading | **`pb_hooks`** (runs inside PocketBase) | Join-code enrollment on user-create; server-side quiz scoring against a hidden key. |
| Content authoring | **`schoolctl` Go CLI + YAML/JSON** | Declarative `apply` (upsert-by-`key`) of schools/curricula/content. |
| Frontend | **React 19 + Vite + TS + Tailwind v4 + react-router + PB JS SDK**, baked into `pb_public/` | Clean, modern teen-facing app served by PocketBase itself. |
| Email | **Resend/SMTP** | Email verification + password reset for self-signup. |
| Deploy | **home-k8s `app-stack` Helm chart (`pocketbase` slot) + ArgoCD** | Reuses your GitOps pipeline; new PVC; auto-deploys on image push. |

See [`architecture.md`](architecture.md), [`data-model.md`](data-model.md),
[`content-iac.md`](content-iac.md) (YAML format + `apply`), [`frontend.md`](frontend.md),
[`deployment.md`](deployment.md), and [`roadmap.md`](roadmap.md).

## Open questions for you

Defaults in **bold** so we can start without blocking.

1. **Email verification on signup?** Default: **yes — require verify before access**
   (the join code is the real gate, but verification keeps emails real and enables password
   reset). Needs SMTP/Resend creds.
2. **One curriculum per school, or can a student's school change?** Default: **a school has
   exactly one curriculum; you can move a student to another school via the admin UI.**
3. **Quiz → lesson completion**: does passing a quiz auto-complete its linked lesson?
   Default: **yes.**
4. **Can students retake quizzes?** Default: **yes, multiple attempts; the dashboard shows
   their best score.**
5. **Product name shown to students** (repo/host stay `daddyschool` / `school.mau.guru`).
   Default: **"DaddySchool".**

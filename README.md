# DaddySchool

A private, self-hosted learning platform for teens — a lightweight "Canvas". You define
**schools** and their **curricula** as code (YAML/JSON); students sign themselves up with
their email, join a school with a code, and work through that school's lessons,
assignments, and quizzes. Lives at **`school.mau.guru`**.

> **Status: live at https://school.mau.guru.** Deployed on the home cluster via ArgoCD
> (own namespace + PVC, Let's Encrypt TLS), schema auto-applied, content seeded with
> `schoolctl`, and verified end-to-end in production (signup → quiz grading → progress).
> Only remaining optional step: wire Resend SMTP to send signup-verification emails
> (add `RESEND_API_KEY` to the sealed secret and uncomment the SMTP env). See
> [`deploy/README.md`](deploy/README.md) and [`docs/plans/`](docs/plans/).

## Roles

- **Student** — self-registers with a school's **student code** (`join_code`); does lessons,
  assignments, and quizzes.
- **Teacher** — self-registers with the school's **teacher code** (`teacher_code`); sees a
  roster of that school's students and grades their submissions.
- **Admin** — manages schools (and their join/teacher codes) and users (role, school, active
  status, password reset) from an in-app admin UI. The first admin is created via the
  PocketBase superuser. Deactivated users cannot sign in.

## What it is

- **Backend: just PocketBase** (official binary) — auth (self-signup, email verification,
  password reset), collections, file storage, and an admin UI. Runs as a single pod with
  its own PVC.
- **Schema as code** — collections + access rules live in `pocketbase/pb_migrations/`.
- **Logic in `pocketbase/pb_hooks/`** — join-code enrollment on signup, and server-side
  quiz grading against a hidden answer key.
- **Content as code** — `schoolctl`, a Go CLI, applies declarative content from `content/`
  to PocketBase (`schoolctl apply`, idempotent, upsert-by-`key`). No authoring UI.
- **Frontend** — a React + Vite + TypeScript + Tailwind student app, baked into the
  PocketBase image's `pb_public/` and served at `/`.

## Repository layout

```
pocketbase/   PocketBase image: Dockerfile, pb_migrations (schema), pb_hooks (signup + grading)
schoolctl/    Go CLI — apply YAML/JSON content to PocketBase
content/      The IaC: curricula, schools (+ join codes), subjects, lessons, assignments, quizzes
web/          React student app (built into pb_public/)
docs/plans/   Architecture, data model, content format, frontend, deployment, roadmap
```

## Documentation

Start with [`docs/plans/README.md`](docs/plans/README.md), then:
[`architecture.md`](docs/plans/architecture.md) ·
[`data-model.md`](docs/plans/data-model.md) ·
[`content-iac.md`](docs/plans/content-iac.md) ·
[`frontend.md`](docs/plans/frontend.md) ·
[`deployment.md`](docs/plans/deployment.md) ·
[`roadmap.md`](docs/plans/roadmap.md)

## Deployment

Runs on the home Kubernetes cluster via the `home-k8s` GitOps repo (ArgoCD + the
`app-stack` Helm chart's `pocketbase` slot), in its own namespace with its own PVC, behind
a Traefik ingress with a cert-manager TLS cert. See
[`docs/plans/deployment.md`](docs/plans/deployment.md).

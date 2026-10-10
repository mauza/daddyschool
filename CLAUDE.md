# DaddySchool

Private, self-hosted LMS for teens, at `school.mau.guru`. Full design in
[`docs/plans/`](docs/plans/) — read it before making architectural changes.

## Stack (don't assume otherwise)

- **Backend is *just* PocketBase** — the official binary, customized only by baked-in
  assets. There is **no separate Go web server**. Do not introduce one (a PB-framework Go
  binary is a deliberate future option, not the current design).
  - Schema + access rules: `pocketbase/pb_migrations/` (JS migrations).
  - Logic: `pocketbase/pb_hooks/` — `signup.pb.js` (join-code enrollment, force
    `role=student`) and `grading.pb.js` (server-side quiz grading vs. a **hidden**
    `correct_answer` field).
  - Student SPA is served by PocketBase from `pb_public/`; API at `/api`, admin at `/_/`.
- **The Go in this repo is `schoolctl/`** — a CLI that applies declarative content
  (`content/*.yaml`) to PocketBase. Idempotent upsert-by-`key`. This is the only authoring
  path; **there is no authoring UI** (by design).
- **Frontend** (`web/`) is React 19 + Vite + TypeScript + Tailwind v4 + react-router +
  the PocketBase JS SDK. Built output is baked into `pocketbase/pb_public/`.

## Domain model

`school` → `curriculum` → (`subjects`, `lessons`, `assignments`, `quizzes` → `questions`).
`schoolctl` owns *content* (incl. schools + their codes); the app owns *people and activity*
(`users`, `quiz_attempts`, `submissions`, `lesson_progress`) — never reconcile those with `apply`.

**Roles** (`users.role`): `student | teacher | admin`.
- A user self-registers with a code: a school's `join_code` enrolls a **student**, its
  `teacher_code` enrolls a **teacher** (signup hook sets role/school/active server-side).
- **teacher**: reads their school's content; sees/grades only their school's students
  (rules use `student.school = @request.auth.school`).
- **admin**: manages schools (+ codes) and users (role/school/active/password); `manageRule`
  lets admins see emails. Bootstrap the first admin via the superuser (`/_/`).
- `users.active` + `authRule "active = true"` gate login; deactivated users can't sign in.
  New migrations that add an enforced auth field must **backfill existing users**.

## PocketBase migrations (learned the hard way)

When writing JS migrations in `pocketbase/pb_migrations/` (PB 0.40.x JSVM; written against 0.36, verified to boot on 0.40.5):
- **Add fields with `collection.fields.add(new XField({...}))`, not the constructor's
  `fields: [...]` array** — the array silently does **not** persist (collections end up
  with only `id`). Use the typed constructors: `TextField`, `EditorField`, `NumberField`,
  `BoolField`, `DateField`, `SelectField({values,maxSelect})`, `FileField`,
  `JSONField({hidden:true})`, `RelationField({collectionId,maxSelect,cascadeDelete})`.
- **A `createRule` that references the collection's own field can't be validated in the
  same save that creates the field.** Save the collection first (list/view/update/delete
  rules are fine inline), then re-fetch via `findCollectionByNameOrId` and set `createRule`
  in a second `app.save`. (list/view validation is lenient and won't catch missing fields —
  don't rely on "it applied" to mean fields exist; verify the persisted schema.)
- The default `users` auth collection already exists; **extend** it (it already has `name`
  used as display name, and `avatar`). Schema auto-applies on `serve` (fresh PVC self-inits).

## PocketBase hooks (`pocketbase/pb_hooks/*.pb.js`)

- Each hook handler runs **isolated from the file's top-level scope** — define all helpers
  **inside** the handler, not at file top level (else `X is not defined` at runtime).
- JSON fields surface from `record.get()` as **raw bytes** (an array of char codes), not a
  parsed value — decode (bytes→string→`JSON.parse`) before using. See `grading.pb.js`.
- A thrown hook error returns a generic 400 with no detail; wrap in try/catch + `console.log`
  to debug (PB doesn't log the JS error otherwise).
- Use `e.hasSuperuserAuth()` to let admin/`schoolctl` writes bypass enrollment/guard logic.

## Conventions

- Shell is **zsh**; avoid bash-only syntax in snippets.
- Never commit secrets or `pb_data/` (see `.gitignore`). Prod secrets are sealed-secrets in
  the `home-k8s` repo.
- Answer keys must never reach a student: keep `correct_answer` a hidden field; grade only
  in `pb_hooks`.

## Deployment

GitOps via the `home-k8s` repo (ArgoCD + the `app-stack` Helm chart's `pocketbase` slot),
own namespace + PVC, Traefik ingress + cert-manager TLS, images at
`docker.mau.guru/library/daddyschool`. See [`docs/plans/deployment.md`](docs/plans/deployment.md).

## Verification

Don't stop at "it builds." After PocketBase schema/hook changes, verify the **runtime
effect** with a live query or request (e.g., a student token cannot read `correct_answer`;
a bad join code is rejected) and show the proof.

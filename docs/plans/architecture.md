# Architecture

## Shape: one PocketBase process + a content CLI

DaddySchool's runtime is **just PocketBase** — the official binary, customized only by
baked-in assets:

1. **Auth + data + files + admin** — PocketBase's built-in API (`/api/...`), admin (`/_/`),
   SQLite, and file storage, all on a dedicated PVC.
2. **Schema as code** — `pb_migrations/` (baked into the image) creates/alters the
   collections and access rules on boot. Versioned in git; no manual schema clicking.
3. **Self-signup + server-side grading** — `pb_hooks/` JavaScript runs *inside* the
   PocketBase process. One hook validates a student's **school join code** on user-create
   (sets their `school`, forces `role=student`, rejects bad codes). Another grades
   `quiz_attempts` on create — reading the hidden answer key via direct DB access — and
   writes back the result. No second service.
4. **Student SPA** — the built React app is baked into `pb_public/`, which PocketBase
   serves at `/` (with SPA fallback). Same origin as the API, so the JS SDK "just works".

Authoring is **not** in the running system. It's an out-of-band, declarative flow:

5. **`schoolctl` (Go CLI)** reads YAML/JSON content from this repo and **applies** it to
   PocketBase over the admin API — idempotent upsert keyed by a stable `key` field, with
   optional `--prune`. Run locally (port-forward) or as a one-shot Kubernetes Job.

```
                school.mau.guru (Traefik ingress, TLS)
                             │
                      ┌──────▼─────────┐
   kids' browser ─────▶  PocketBase    │   one pod, one image, own PVC
                      │  ┌───────────┐ │
                      │  │ /  SPA    │ │   baked pb_public (React build)
                      │  │ /api      │ │   auth, collections, files, realtime
                      │  │ /_/ admin │ │   you (parent) — oversight + manual edits
                      │  │ pb_hooks  │ │   server-side quiz grading
                      │  │ pb_migr.  │ │   schema + access rules on boot
                      │  └─────┬─────┘ │
                      └────────┼───────┘
                          ┌────▼────┐
                          │ pb_data │  SQLite + uploaded files (PVC, nfs-client)
                          └─────────┘
                               ▲
        your laptop / CI ──────┘  schoolctl apply -f content/   (declarative, idempotent)
```

Why this fits "just PocketBase": the official binary is the only long-running process.
`pb_migrations` and `pb_hooks` are PocketBase's own extension mechanisms (JS via the
embedded VM), and `pb_public` is its static-file feature. The only custom Go is the
offline `schoolctl` tool, which is just an API client.

> Alternative considered: compiling our own Go binary on the PocketBase **framework** (Go
> hooks instead of JS). Cleaner typing/tests, but it's a custom binary rather than the
> stock image, and grading is the only logic that benefits — not worth it for v1. We can
> switch later without changing the data model or content format.

## Repo layout

```
daddyschool/
├── pocketbase/
│   ├── Dockerfile              # stock PocketBase + COPY pb_migrations / pb_hooks / pb_public
│   ├── pb_migrations/          # schema + access rules (JS migrations) — see data-model.md
│   └── pb_hooks/
│       ├── signup.pb.js        # join-code enrollment on user-create; force role=student
│       └── grading.pb.js       # grade quiz_attempts on create; update lesson_progress
├── schoolctl/                  # Go CLI: apply YAML/JSON content to PocketBase
│   ├── go.mod
│   ├── main.go                 # apply | diff | export
│   └── internal/
│       ├── model/              # typed content structs + validation
│       └── client/             # PocketBase admin API client + upsert/prune
├── content/                    # the IaC: curricula/schools/lessons/quizzes/etc. (YAML)
│   ├── curricula.yaml
│   ├── schools.yaml            # incl. join codes
│   ├── subjects.yaml
│   ├── lessons/*.yaml
│   ├── assignments/*.yaml
│   ├── quizzes/*.yaml
│   └── files/                  # attachments referenced by content (PDFs, images)
├── web/                        # React + Vite + TS + Tailwind SPA (student app)
│   └── src/...
├── Dockerfile -> pocketbase/Dockerfile (or top-level multi-stage incl. web build)
├── Makefile                    # dev stack, build/push image, run schoolctl
├── docs/plans/                 # this plan
├── CLAUDE.md
└── README.md
```

The image build is multi-stage: build `web` → copy `dist` into `pb_public/` → assemble the
PocketBase image with `pb_migrations` + `pb_hooks` baked in. See [`deployment.md`](deployment.md).

## Request / data flow

- **Signup/auth**: a student registers via the PocketBase JS SDK (email + password + a
  school join code); the signup hook enrolls them and email verification gates access.
  Login uses `authWithPassword`; token persisted in `authStore`.
- **Reads/writes** (lessons, assignments, progress, submissions): SPA talks directly to
  PocketBase collections; access rules scope everything to the student's
  `school.curriculum`.
- **Quiz submit**: SPA creates a `quiz_attempts` record with answers → the `pb_hooks`
  grader scores it server-side and writes `score`/`passed`/per-question correctness.
- **Authoring**: edit `content/*.yaml` → `schoolctl apply` reconciles it into PocketBase.
- **Oversight**: you use the PocketBase admin (`/_/`) to view all kids' progress, grade
  free-text submissions, or make one-off edits.

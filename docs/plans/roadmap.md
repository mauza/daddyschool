# Roadmap

Phased so each step is runnable. Phase 0 is destructive (wipes the current throwaway Python
contents) and only runs once you approve this plan.

## Phase 0 — Clean slate
- [ ] Remove the existing Python files (`game.py`, `hello.py`, `main.py`, `pyproject.toml`,
      `uv.lock`, `.python-version`, `.venv`). Keep `.git` and `docs/`.
- [ ] New `.gitignore` (node, go, `pb_data`, build output), `README.md`, `CLAUDE.md`.
- [ ] Commit the clean slate + this plan.

## Phase 1 — PocketBase schema (`pb_migrations`) ✅
- [x] `pocketbase/` Dockerfile (official PB 0.36.7 binary, bakes pb_migrations/pb_hooks/
      pb_public) + `entrypoint.sh` (superuser upsert).
- [x] `pb_migrations` for all 11 collections in [`data-model.md`](data-model.md): `curricula`,
      `schools` (+ unique `join_code`), `users.role`/`school`, content `key` fields, hidden
      `correct_answer`, runtime collections, and relation-traversal access rules.
- [x] SMTP bootstrap hook (`pb_hooks/smtp.pb.js`) — sets app/SMTP settings from env on
      boot; email turns on when `SMTP_HOST` is set, stays off otherwise (join code still
      gates signup). Verified both ways. _Still needs Resend creds in the secret to send._
- [x] **Verified** against a live PB 0.36.7: all 11 collections + fields persisted; a
      fresh data dir auto-applies migrations on `serve`; a student token cannot read
      `correct_answer` (absent on get + list) while a superuser can; curriculum scoping
      works (student sees only their curriculum's lessons); a student can create their own
      `quiz_attempt` but is blocked (400/403) from creating one for another student or
      writing content.

## Phase 2 — Hooks: self-signup + quiz grading (`pb_hooks`)
- [ ] `pb_hooks/signup.pb.js`: `onRecordCreateRequest("users")` → validate join code, set
      `school`, force `role=student`, reject bad codes.
- [ ] `pb_hooks/grading.pb.js`: `onRecordCreateRequest("quiz_attempts")` → score against the
      hidden key, set `score`/`max_score`/`passed`, annotate per-question correctness;
      auto-complete linked lesson on pass (open Q #3).
- [ ] **Verify**: signup with a valid code enrolls in the right school; bad code rejected;
      a student attempt grades correctly with **no answer leak**; lesson_progress updates.

## Phase 3 — `schoolctl` content CLI (the IaC) ✅
- [x] Go module `schoolctl`: typed content model + validation (dup keys, dangling relations,
      duplicate join codes, type/`correct` mismatches).
- [x] PocketBase admin client; `apply` (upsert-by-`key`), `diff` (dry run), `--prune`,
      `export`, and **attachment upload** for lessons/assignments (multipart; idempotent by
      sanitized filename — rename/remove detected, same-name content changes are not).
- [x] A sample `content/` tree (curriculum + school + subject + lesson + assignment + quiz).
- [x] **Verified** live: `apply` creates 10 records then re-runs as a no-op (idempotent);
      a field change applies as 1 update; `--prune` deletes an undeclared record; `diff`
      matches `apply`; `export` round-trips (incl. hidden `correct_answer`); a dangling
      relation is rejected before any API call.

## Phase 4 — Student frontend (`web/` → `pb_public/`)
- [ ] Scaffold `web/` (Vite + React + TS + Tailwind v4 + react-router + PB SDK).
- [ ] Auth: signup with join code, login, email verify, password reset.
- [ ] Dashboard, lessons list/view + mark-done, assignments + submit, quiz player + results,
      my-progress — all scoped to the student's `school.curriculum`. Clean teen UI.
- [ ] **Verify**: a student self-registers with a code, reads a lesson, submits work, takes
      a quiz, sees results and history.

## Phase 5 — Package & deploy ✅ (artifacts) / ⏳ (cluster steps need your creds)
- [x] Multi-stage root `Dockerfile` (SPA → `pb_public`; bake `pb_migrations` + `pb_hooks`);
      `Makefile` (dev, `web`, `image` buildx+push, `apply`); `.dockerignore`.
- [x] Chart improvements in `home-k8s` (branch `daddyschool-chart-improvements`):
      configurable `pocketbase.resources` (defaults preserve prior values) + opt-in
      `/api/health` probes. Verified with `helm template`: existing apps render unchanged;
      DaddySchool enables both. _Branch not pushed/merged — your call._
- [x] home-k8s manifests prepared under `deploy/home-k8s/`: `apps/daddyschool/values.yaml`,
      `argo/apps/daddyschool.yaml`, `.argocd-source-daddyschool.yaml`, sealed-secret template.
- [x] **Verified locally:** the production image builds, boots, **auto-applies all 10
      collections on a fresh volume**, creates the superuser from env, and serves the SPA
      (incl. deep-route fallback) — see `deploy/README.md`.
- [ ] _Needs your creds (documented in `deploy/README.md`):_ `make image` push (Docker
      login), the SealedSecret (`kubeseal`), copy manifests into `home-k8s` + DNS for
      `school.mau.guru`, then the first prod `schoolctl apply`. SMTP/email still deferred.

## Phase 6 — Polish (post-launch)
- [ ] PWA manifest + icons (installable on a tablet).
- [ ] In-cluster `schoolctl apply` Job; optional GitOps trigger on `content/` changes.
- [ ] Realtime "graded"/"new feedback" updates.
- [ ] PB scheduled backups; document restore.
- [ ] Nice-to-haves: badges/streaks, short-answer review queue, partial credit, print view.

## Definition of done (v1)
You define a curriculum + school (with a join code) + lessons/assignments/quizzes in YAML and
`schoolctl apply` them; a teen self-registers with the join code, works through their
school's curriculum, takes quizzes, and sees their scores and history — all live at
`school.mau.guru`, persisted on its own PocketBase + PVC, auto-deploying on image push.

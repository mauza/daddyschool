# Deploying DaddySchool

**Not deployed since 2026-12-01** (`home-k8s` commit `2416d50`). These steps bring it back.

DaddySchool ran on the home Kubernetes cluster via the **`home-k8s`** GitOps repo
(ArgoCD + the shared `app-stack` Helm chart's `pocketbase` slot), in its own
`daddyschool` namespace with its own PVC, behind a Traefik ingress + cert-manager TLS at
`school.mau.guru`. See [`../docs/plans/deployment.md`](../docs/plans/deployment.md).

The files under `home-k8s/` here mirror the layout of the `home-k8s` repo — copy them in.

## One-time setup

1. **Build + push the image** (from the repo root):

   ```bash
   make image                      # builds multi-arch, pushes docker.mau.guru/library/daddyschool:<timestamp>
   ```

   Put that first tag into `helm/app-stack/.argocd-source-daddyschool.yaml`
   (`REPLACE_WITH_FIRST_PUSHED_TAG`). After this, ArgoCD Image Updater advances the tag
   automatically on each new `YYYYMMDD-HHMMSS` push.

2. **Copy these files into the `home-k8s` repo:**

   ```
   apps/daddyschool/values.yaml
   argo/apps/daddyschool.yaml
   helm/app-stack/.argocd-source-daddyschool.yaml
   ```

3. **Create the sealed secret** (needs cluster access + `kubeseal`) — see
   `home-k8s/apps/daddyschool/sealed-secret.example.yaml` for the exact command. It holds
   `PB_SUPERUSER_EMAIL` / `PB_SUPERUSER_PASSWORD` (and later `RESEND_API_KEY`). Reference it
   from that directory's `kustomization.yaml`.

4. **DNS:** point `school.mau.guru` at the cluster ingress (like other `*.mau.guru` apps).

5. **Register with ArgoCD:** commit the `home-k8s` changes, then
   `kubectl apply -f argo/apps/daddyschool.yaml` (or let the app-of-apps pick it up).
   PocketBase auto-applies the migrations on first boot — the fresh PVC self-initializes.

## Apply content

Content is pushed out-of-band with `schoolctl` (see [`../docs/plans/content-iac.md`](../docs/plans/content-iac.md)):

```bash
kubectl -n daddyschool port-forward svc/daddyschool-pocketbase 8090:8080 &
export POCKETBASE_URL=http://127.0.0.1:8090
export PB_SUPERUSER_EMAIL=... PB_SUPERUSER_PASSWORD=...
make apply ARGS=--prune
```

## Enrollment codes

Each school's student `join_code` and `teacher_code` are **private, generated
server-side on creation, and stored as hidden fields** — they never appear in
content YAML and are not returned by the normal API. Read them as an admin in the
portal's **Schools** screen, or with `schoolctl` (which connects as the superuser):

```bash
kubectl -n daddyschool port-forward svc/daddyschool-pocketbase 8090:8080 &
export POCKETBASE_URL=http://127.0.0.1:8090
export PB_SUPERUSER_EMAIL=... PB_SUPERUSER_PASSWORD=...
make schoolctl && ./schoolctl/schoolctl codes
```

`schoolctl apply` never reads or writes these codes, so re-applying content leaves
them untouched. Codes only gate *new* signups; rotating them does not affect users
who are already enrolled.

## Steps that need your credentials (not done here)

- `make image` — needs Docker login to `docker.mau.guru`.
- The SealedSecret — needs cluster access + `kubeseal`.
- Committing/pushing to `home-k8s` and DNS for `school.mau.guru`.
- Email: SMTP is wired (Resend key shared with informed-citizenry, in the sealed secret;
  `SMTP_*` env in values.yaml). **To actually send**, verify the sender domain in Resend
  (https://resend.com/domains) — `school.mau.guru` (or `mau.guru`) isn't verified yet, so
  PocketBase test emails fail with a 550. Until then, the join code gates signup and admins
  can reset passwords from the Users screen.

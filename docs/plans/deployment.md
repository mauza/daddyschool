# Deployment

Production runs on the home Kubernetes cluster, managed by ArgoCD from **`home-k8s`**, like
`informed-citizenry`. DaddySchool is a **dedicated PocketBase** in its **own namespace
(`daddyschool`)** with its **own PVC**, deployed via the `app-stack` Helm chart's
`pocketbase` slot. Host: **`school.mau.guru`** (Traefik ingress, cert-manager TLS).

## The image (stock PocketBase + baked assets)

A multi-stage build: compile the SPA, then assemble the official PocketBase binary with our
schema, hooks, and the SPA baked in.

```dockerfile
# 1) build the student SPA
FROM node:22-alpine AS web
WORKDIR /app
COPY web/package*.json ./ && RUN npm ci
COPY web/ . && RUN npm run build              # → /app/dist

# 2) PocketBase runtime (official binary) + baked assets
FROM alpine:3.21
ARG PB_VERSION=0.36.7
ARG TARGETARCH
RUN apk add --no-cache ca-certificates curl unzip tzdata \
 && curl -fsSL "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_${TARGETARCH}.zip" -o /tmp/pb.zip \
 && unzip /tmp/pb.zip -d /pb/ && rm /tmp/pb.zip
COPY pocketbase/pb_migrations /pb/pb_migrations     # schema + access rules
COPY pocketbase/pb_hooks      /pb/pb_hooks          # server-side quiz grading
COPY --from=web /app/dist     /pb/pb_public         # student SPA, served at /
COPY pocketbase/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
ENV PB_DATA_DIR=/pb/pb_data
EXPOSE 8080
ENTRYPOINT ["/entrypoint.sh"]
CMD ["/pb/pocketbase", "serve", "--http=0.0.0.0:8080", "--dir=/pb/pb_data"]
```

`entrypoint.sh` upserts the superuser from `PB_SUPERUSER_EMAIL`/`PASSWORD` (same pattern as
`apps/pocketbase`). PocketBase serves `pb_public/` at `/` and reserves `/api` + `/_/`, so the
SPA coexists with the API and admin on one port. `schoolctl` is built/published separately
(small Go CLI; not part of the server image — though it can ship as a sidecar Job image).

Images publish to `docker.mau.guru/library/daddyschool` with a `YYYYMMDD-HHMMSS` tag (the
convention ArgoCD Image Updater watches). A `Makefile` target runs
`docker buildx --platform linux/amd64,linux/arm64 --push`.

## Helm values (new PocketBase, new PVC)

`home-k8s/apps/daddyschool/values.yaml`:
```yaml
appName: daddyschool

app:
  enabled: false              # no separate stateless tier — PocketBase is the whole backend

pocketbase:
  enabled: true               # this is what creates the dedicated PVC + service + ingress
  image: docker.mau.guru/library/daddyschool
  # tag managed by ArgoCD Image Updater
  storage: 10Gi               # its own PVC: daddyschool-pocketbase-pvc
  env:
    - name: APP_URL
      value: "https://school.mau.guru"
    - name: PB_SUPERUSER_EMAIL
      valueFrom: { secretKeyRef: { name: daddyschool-secrets, key: PB_SUPERUSER_EMAIL } }
    - name: PB_SUPERUSER_PASSWORD
      valueFrom: { secretKeyRef: { name: daddyschool-secrets, key: PB_SUPERUSER_PASSWORD } }
    # SMTP for self-signup email verification + password reset (e.g. Resend).
    # A bootstrap migration reads these and writes PocketBase's SMTP settings on boot.
    - name: SMTP_HOST
      value: "smtp.resend.com"
    - name: SMTP_USERNAME
      value: "resend"
    - name: SMTP_PASSWORD
      valueFrom: { secretKeyRef: { name: daddyschool-secrets, key: RESEND_API_KEY } }
    - name: SMTP_FROM
      value: "DaddySchool <no-reply@school.mau.guru>"
  ingress:
    enabled: true
    type: traefik
    host: school.mau.guru
    tls: true

regcred: true
storageClass: nfs-client
```

The chart already does the right thing here: the `pocketbase` slot template creates
`daddyschool-pocketbase-pvc` (its own volume), a `daddyschool` namespace, a
`daddyschool-pocketbase` service, and a Traefik ingress for `school.mau.guru` with a
cert-manager (`letsencrypt-prod`) TLS cert — **no chart change strictly required**.

> Cosmetic note: the in-cluster service/deployment are named `daddyschool-pocketbase`.
> Fine for v1.

## Chart improvements (worth doing while we're here)

Low-risk, backward-compatible additions to `helm/app-stack` (defaults preserve today's
behavior, so other apps are unaffected):

1. **Configurable PocketBase resources** — replace the hardcoded `requests/limits` in
   `pocketbase-deployment.yaml` with `{{ toYaml .Values.pocketbase.resources }}`, defaulting
   in `values.yaml` to the current 256Mi/512Mi. Lets DaddySchool size its own pod.
2. **Health probes for the PocketBase pod** — add optional readiness/liveness probes hitting
   PocketBase's `/api/health`, gated by `pocketbase.probes.enabled` (default off to avoid
   surprising existing deployments). DaddySchool turns them on.

Both are small template edits; I'll do them as part of Phase 5 unless you'd rather keep the
chart untouched and just enable the slot as-is.

## ArgoCD wiring (in home-k8s)

Modeled on `argo/apps/informed-citizenry.yaml`:

1. `argo/apps/daddyschool.yaml` — an `Application` with three sources (`$values` ref;
   `helm/app-stack` with `valueFiles: [$values/apps/daddyschool/values.yaml]`;
   `apps/daddyschool` for the sealed secret). Image-updater annotations watch
   `docker.mau.guru/daddyschool`, strategy `newest-build`, tag regex `^[0-9]{8}-[0-9]{6}$`,
   writing back to **`pocketbase.tag`** (`helm.image-tag: pocketbase.tag`), git write-back to
   `main`. Destination namespace `daddyschool`; auto-sync prune + selfHeal.
2. `helm/app-stack/.argocd-source-daddyschool.yaml` — pins `pocketbase.image` + `pocketbase.tag`.
3. `apps/daddyschool/sealed-secret.yaml` — `kubeseal`-encrypted `daddyschool-secrets`
   (`PB_SUPERUSER_EMAIL`, `PB_SUPERUSER_PASSWORD`, `RESEND_API_KEY`).

## Email (self-signup)

Self-registration needs working email for verification + password reset. Configure
PocketBase's SMTP from the `SMTP_*` env above via a bootstrap migration on first boot
(creds from the sealed secret); settings then persist in `pb_data`. Resend is the default
provider (matches `informed-citizenry`). Until SMTP is live, verification can be disabled
(open Q #1) — the join code still gates who can sign up.

## Applying content (`schoolctl`)

`schoolctl apply -f content/` runs **out-of-band**, not in the deploy:
- **Locally**: port-forward `svc/daddyschool-pocketbase`, set `POCKETBASE_URL` +
  `PB_SUPERUSER_*`, run `schoolctl apply` (reuse the `informed-citizenry` Makefile
  port-forward pattern).
- **In-cluster (optional)**: a one-shot Job built from a `schoolctl` image, run on demand
  after editing `content/`.

## DNS + TLS + backups

- Point `school.mau.guru` at the cluster ingress (like other `*.mau.guru` apps).
- `ingress.tls: true` → cert-manager issues the cert via `letsencrypt-prod`.
- `pb_data` (SQLite + uploads) on the `daddyschool-pocketbase-pvc` (`nfs-client`) — add to
  the cluster NFS snapshot/backup routine; optionally enable PocketBase's built-in S3 backups.

## Local development

`Makefile` flow like `informed-citizenry`:
- `make dev` — run the built image (or `pocketbase serve` with local `pb_migrations`/
  `pb_hooks`/`pb_public`) and Vite dev server proxying `/api` + `/_/`.
- `make apply` — `schoolctl apply` against the local instance with a sample `content/`
  (a curriculum + school + subject + lesson + quiz).
- Seed the teacher superuser; self-register a demo student against the sample school's join
  code; document the flow in the README.

# DaddySchool runtime image: the official PocketBase binary with our schema
# (pb_migrations), logic (pb_hooks), and — from Phase 5 — the built student SPA
# (pb_public) baked in. Build multi-arch with buildx so TARGETARCH is set:
#   docker buildx build --platform linux/amd64,linux/arm64 -t <repo>/daddyschool:<tag> --push .
FROM alpine:3.21

ARG PB_VERSION=0.36.7
ARG TARGETARCH

RUN apk add --no-cache ca-certificates curl unzip tzdata \
 && curl -fsSL "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_${TARGETARCH}.zip" -o /tmp/pb.zip \
 && unzip /tmp/pb.zip -d /pb/ \
 && rm /tmp/pb.zip \
 && chmod +x /pb/pocketbase

# Schema (auto-applied on boot) and hooks. Resolved relative to the binary at /pb.
COPY pb_migrations /pb/pb_migrations
COPY pb_hooks /pb/pb_hooks

# The built SPA lands here in Phase 5 (a web build stage will COPY into /pb/pb_public).
# For now create an empty public root so PocketBase has somewhere to serve from.
RUN mkdir -p /pb/pb_public

COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

ENV PB_DATA_DIR=/pb/pb_data
EXPOSE 8080

ENTRYPOINT ["/entrypoint.sh"]
CMD ["/pb/pocketbase", "serve", "--http=0.0.0.0:8080", "--dir=/pb/pb_data"]

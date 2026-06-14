# syntax=docker/dockerfile:1
#
# DaddySchool production image: the official PocketBase binary with our schema
# (pb_migrations), logic (pb_hooks), and the built student SPA (pb_public) baked in.
#
# Build multi-arch with buildx (sets TARGETARCH); plain `docker build` defaults to amd64:
#   docker buildx build --platform linux/amd64,linux/arm64 -t docker.mau.guru/library/daddyschool:<tag> --push .

# 1) Build the student SPA.
FROM node:22-alpine AS web
WORKDIR /app
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

# 2) Assemble the PocketBase runtime.
FROM alpine:3.21
ARG PB_VERSION=0.36.7
# TARGETARCH is auto-populated per target platform by buildx — do NOT give it a
# default, or every platform downloads the same arch (a default shadows buildx's
# value, yielding an amd64 binary inside the arm64 image).
ARG TARGETARCH

RUN apk add --no-cache ca-certificates curl unzip tzdata \
 && curl -fsSL "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_${TARGETARCH}.zip" -o /tmp/pb.zip \
 && unzip /tmp/pb.zip -d /pb/ \
 && rm /tmp/pb.zip \
 && chmod +x /pb/pocketbase

COPY pocketbase/pb_migrations /pb/pb_migrations
COPY pocketbase/pb_hooks      /pb/pb_hooks
COPY --from=web /app/dist     /pb/pb_public
COPY pocketbase/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

ENV PB_DATA_DIR=/pb/pb_data
EXPOSE 8080

ENTRYPOINT ["/entrypoint.sh"]
CMD ["/pb/pocketbase", "serve", "--http=0.0.0.0:8080", "--dir=/pb/pb_data"]

#!/bin/sh
set -e

# Create/update the superuser from env so a fresh PVC comes up with admin access.
# (Set PB_SUPERUSER_EMAIL / PB_SUPERUSER_PASSWORD via the sealed secret in k8s.)
if [ -n "$PB_SUPERUSER_EMAIL" ] && [ -n "$PB_SUPERUSER_PASSWORD" ]; then
    /pb/pocketbase superuser upsert "$PB_SUPERUSER_EMAIL" "$PB_SUPERUSER_PASSWORD" --dir=/pb/pb_data
fi

exec "$@"

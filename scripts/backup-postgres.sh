#!/bin/sh
# Daily dump of Aiven PostgreSQL. Cron example:
# 15 3 * * * DATABASE_URL=... /path/scripts/backup-postgres.sh /var/backups/next-downloader
set -eu

if [ -z "${DATABASE_URL:-}" ]; then
  echo "DATABASE_URL is empty" >&2
  exit 1
fi

out_dir="${1:-./backups}"
mkdir -p "$out_dir"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
file="$out_dir/plus-$stamp.sql.gz"

docker run --rm -e DATABASE_URL="$DATABASE_URL" postgres:16-alpine \
  sh -c 'pg_dump "$DATABASE_URL"' | gzip > "$file"

find "$out_dir" -name 'plus-*.sql.gz' -mtime +14 -delete
echo "$file"

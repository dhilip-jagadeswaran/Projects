#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${1:-./backups}"
STAMP="$(date +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"

echo "Backing up PostgreSQL database..."
docker compose exec -T postgres pg_dump -U "${POSTGRES_USER:-foodtrack}" "${POSTGRES_DB:-foodtrack}" | gzip > "$BACKUP_DIR/foodtrack_db_${STAMP}.sql.gz"

echo "Backing up uploaded food photos..."
docker compose run --rm --no-deps -v "$(pwd)/$BACKUP_DIR:/backup" app \
  tar -czf "/backup/foodtrack_uploads_${STAMP}.tar.gz" -C /app/data uploads

echo "Pruning backups older than 14 days..."
find "$BACKUP_DIR" -type f -name 'foodtrack_*' -mtime +14 -delete

echo "Backup complete: $BACKUP_DIR/foodtrack_db_${STAMP}.sql.gz"

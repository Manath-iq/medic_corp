#!/bin/sh
set -eu
umask 077
ROOT=${MEDIC_ROOT:-/opt/medic-demo}
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
mkdir -p "$ROOT/backups"
exec 9>"$ROOT/backups/.lock"
flock -n 9 || exit 0
test ! -e "$ROOT/backups/$STAMP.tar.gz"
STAGE=$(mktemp -d "$ROOT/backups/.snapshot-XXXXXX")
trap 'rm -rf -- "$STAGE"' EXIT
# SQLite backup API captures a consistent database without stopping CMS.
# Copy exactly its referenced immutable media and document versions, not live DB/WAL files.
python3 "$ROOT/app/deploy/snapshot-storage.py" "$ROOT/storage" "$STAGE/storage" > "$STAGE/backup.json"
cp "$ROOT/runtime.env" "$STAGE/runtime.env"
tar -C "$STAGE" -czf "$ROOT/backups/$STAMP.tar.gz.partial" storage runtime.env backup.json
tar -tzf "$ROOT/backups/$STAMP.tar.gz.partial" >/dev/null
mv "$ROOT/backups/$STAMP.tar.gz.partial" "$ROOT/backups/$STAMP.tar.gz"
# Optional encrypted off-server repository. Its credentials live in root's environment,
# never in the application image. Failure is visible to systemd and skips local pruning.
if [ -n "${RESTIC_REPOSITORY:-}" ]; then
  restic backup "$ROOT/backups/$STAMP.tar.gz" --tag medic-corp
fi
find "$ROOT/backups" -maxdepth 1 -name '*.tar.gz' -mtime +14 -delete
printf 'Backup completed: %s\n' "$STAMP"

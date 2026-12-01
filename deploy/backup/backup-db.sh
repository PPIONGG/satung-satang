#!/bin/bash
set -euo pipefail

app_dir=/srv/satung-satang
backup_dir=/srv/backups/satung
keep_days=14

umask 077
mkdir -p "$backup_dir"
chmod 700 "$backup_dir"

compose() {
  docker compose --project-directory "$app_dir" -f "$app_dir/docker-compose.prod.yml" "$@"
}

stamp=$(date -u +%Y%m%dT%H%M%SZ)
name="satung-$stamp.dump"
partial="$backup_dir/.$name.partial"

compose exec -T db pg_dump -U satung -d satung --format=custom > "$partial"
compose exec -T db pg_restore --list < "$partial" > /dev/null
mv "$partial" "$backup_dir/$name"

find "$backup_dir" -name 'satung-*.dump' -mtime +"$keep_days" -delete
find "$backup_dir" -name '.satung-*.partial' -mmin +60 -delete

echo "backup ok: $name ($(stat -c %s "$backup_dir/$name") bytes)"

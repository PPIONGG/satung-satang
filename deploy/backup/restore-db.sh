#!/bin/bash
set -euo pipefail

if [ $# -ne 2 ]; then
  echo "usage: restore-db.sh <file.dump> <target database>" >&2
  echo "target satung replaces the live data; any other name restores into a separate database" >&2
  exit 2
fi

dump=$1
target=$2
app_dir=/srv/satung-satang

compose() {
  docker compose --project-directory "$app_dir" -f "$app_dir/docker-compose.prod.yml" "$@"
}

psql_admin() {
  compose exec -T db psql -v ON_ERROR_STOP=1 -U satung -d postgres "$@"
}

[ -f "$dump" ] || { echo "no such file: $dump" >&2; exit 1; }
[[ "$target" =~ ^[a-z_][a-z0-9_]*$ ]] || { echo "invalid database name: $target" >&2; exit 1; }
compose exec -T db pg_restore --list < "$dump" > /dev/null

if [ "$target" = satung ]; then
  read -r -p "replace the live satung database with $(basename "$dump")? type yes: " answer
  [ "$answer" = yes ] || { echo "cancelled"; exit 1; }
  compose stop web api
fi

psql_admin -c "DROP DATABASE IF EXISTS $target WITH (FORCE)"
psql_admin -c "CREATE DATABASE $target OWNER satung"
compose exec -T db pg_restore -U satung -d "$target" --no-owner --exit-on-error < "$dump"

if [ "$target" = satung ]; then
  compose up -d web api
fi

echo "restored $(basename "$dump") into $target"

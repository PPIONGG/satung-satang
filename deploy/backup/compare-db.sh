#!/bin/bash
set -euo pipefail

if [ $# -ne 2 ]; then
  echo "usage: compare-db.sh <database a> <database b>" >&2
  exit 2
fi

app_dir=/srv/satung-satang

fingerprint() {
  docker compose --project-directory "$app_dir" -f "$app_dir/docker-compose.prod.yml" \
    exec -T db psql -v ON_ERROR_STOP=1 -U satung -d "$1" -tA -c "
      SELECT t.tablename || ' ' || r.row_count || ' ' || r.digest
      FROM pg_tables t,
      LATERAL (
        SELECT (xpath('/row/c/text()', query_to_xml(format(
          'SELECT count(*) AS c FROM %I.%I', t.schemaname, t.tablename), false, true, '')))[1]::text AS row_count,
          (xpath('/row/d/text()', query_to_xml(format(
          'SELECT md5(coalesce(string_agg(x::text, %L ORDER BY x::text), %L)) AS d FROM %I.%I x',
          E'\n', '', t.schemaname, t.tablename), false, true, '')))[1]::text AS digest
      ) r
      WHERE t.schemaname = 'public'
      ORDER BY t.tablename"
}

a=$(fingerprint "$1")
b=$(fingerprint "$2")
echo "$a"

if [ "$a" = "$b" ]; then
  echo "match: every table in $2 has the same rows as $1"
else
  echo "MISMATCH between $1 and $2:" >&2
  diff <(echo "$a") <(echo "$b") >&2 || true
  exit 1
fi

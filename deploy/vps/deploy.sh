#!/usr/bin/env bash
set -euo pipefail

APP_DIR=${APP_DIR:-/srv/satung-satang}
BACKUP_DIR=/srv/backups/satung
COMPOSE=(docker compose -f docker-compose.prod.yml)
STATUS_ATTEMPTS=15

stop() {
  echo "deploy: $*" >&2
  exit 1
}

main() {
  exec </dev/null
  local mode=${1:-} sha
  if [[ $mode == --from-ci ]]; then
    sha=${SSH_ORIGINAL_COMMAND:-}
  else
    sha=$mode
  fi
  [[ $sha =~ ^[0-9a-f]{40}$ ]] || stop "expected a full commit SHA, got '$sha'."

  cd "$APP_DIR"
  git fetch --quiet origin main
  if [[ $(git rev-parse origin/main) != "$sha" ]]; then
    echo "deploy: ${sha:0:7} is no longer the tip of main, so the newer commit will deploy instead."
    exit 0
  fi

  local live
  live=$(git rev-parse HEAD)
  if [[ $live == "$sha" ]]; then
    echo "deploy: ${sha:0:7} is already live."
    exit 0
  fi
  git merge-base --is-ancestor "$live" "$sha" || stop "live ${live:0:7} is not an ancestor of ${sha:0:7}. Sort out the VPS checkout by hand."

  local changes
  changes=$(git diff --name-only "$live" "$sha" | bash <(git show "$sha:deploy/vps/classify-changes.sh"))
  echo "deploy: ${live:0:7} -> ${sha:0:7}, changes: $changes"
  if [[ $changes == migration && $mode == --from-ci ]]; then
    stop "${sha:0:7} adds a database migration, which only deploys by hand. Run pnpm deploy:vps."
  fi
  if [[ $changes == none ]]; then
    git merge --ff-only --quiet "$sha"
    echo "deployed ${sha:0:7}: no app changes, nothing rebuilt"
    exit 0
  fi

  systemctl start satung-backup.service
  echo "backup: $(ls -t "$BACKUP_DIR" | sed -n 1p)"
  git merge --ff-only --quiet "$sha"
  "${COMPOSE[@]}" up -d --build --quiet-pull 2>&1 | tail -3

  local domain login api_without_session
  domain=$(grep '^SATUNG_DOMAIN=' /srv/proxy/.env | cut -d= -f2)
  local status_of=(curl -s -o /dev/null -w '%{http_code}')
  login=$(deploy/vps/wait-for-status.sh 200 "$STATUS_ATTEMPTS" "${status_of[@]}" "https://$domain/login")
  api_without_session=$(deploy/vps/wait-for-status.sh 401 "$STATUS_ATTEMPTS" "${status_of[@]}" "https://$domain/api/status")
  "${COMPOSE[@]}" ps --format '{{.Service}} {{.Status}}'
  "${COMPOSE[@]}" logs --tail 20 api | grep -iE 'migration|listening|error' | tail -3 || true
  if [[ $login != 200 || $api_without_session != 401 ]]; then
    stop "after deploy /login answered $login and /api/status without a session answered $api_without_session (expected 200 and 401)."
  fi
  echo "deployed ${sha:0:7}: /login 200, /api/status 401 without a session"
}

main "$@"
exit

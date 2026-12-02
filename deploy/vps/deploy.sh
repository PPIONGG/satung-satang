#!/usr/bin/env bash
set -euo pipefail

APP_DIR=${APP_DIR:-/srv/satung-satang}
BACKUP_DIR=${BACKUP_DIR:-/srv/backups/satung}
PROXY_ENV=${PROXY_ENV:-/srv/proxy/.env}
DEPLOYED_FILE=$APP_DIR/.git/deployed-commit
LOCK_DIR=$APP_DIR/.git/deploy.lock
COMPOSE=(docker compose -f docker-compose.prod.yml)
STATUS_ATTEMPTS=15

stop() {
  echo "deploy: $*" >&2
  exit 1
}

deployed_commit() {
  cat "$DEPLOYED_FILE" 2>/dev/null || git rev-parse HEAD
}

take_lock() {
  mkdir "$LOCK_DIR" 2>/dev/null || stop "another deploy is running. If none is, remove $LOCK_DIR on the VPS."
  trap 'rmdir "$LOCK_DIR"' EXIT
}

classify_changes() {
  local changes
  changes=$(git diff --name-only "$1" "$2" | bash deploy/vps/classify-changes.sh)
  case $changes in
    migration | app | none) echo "$changes" ;;
    *) stop "could not classify the changes from ${1:0:7} to ${2:0:7} (got '$changes')." ;;
  esac
}

rebuild_and_check() {
  local sha=$1 domain login api_without_session
  systemctl start satung-backup.service
  echo "backup: $(ls -t "$BACKUP_DIR" | sed -n 1p)"
  git merge --ff-only --quiet "$sha"
  "${COMPOSE[@]}" up -d --build --quiet-pull 2>&1 | tail -3

  domain=$(grep '^SATUNG_DOMAIN=' "$PROXY_ENV" | cut -d= -f2)
  local status_of=(curl -s -o /dev/null -w '%{http_code}')
  login=$(deploy/vps/wait-for-status.sh 200 "$STATUS_ATTEMPTS" "${status_of[@]}" "https://$domain/login")
  api_without_session=$(deploy/vps/wait-for-status.sh 401 "$STATUS_ATTEMPTS" "${status_of[@]}" "https://$domain/api/status")
  "${COMPOSE[@]}" ps --format '{{.Service}} {{.Status}}'
  "${COMPOSE[@]}" logs --tail 20 api | grep -iE 'migration|listening|error' | tail -3 || true
  if [[ $login != 200 || $api_without_session != 401 ]]; then
    stop "after deploy /login answered $login and /api/status without a session answered $api_without_session (expected 200 and 401)."
  fi
}

main() {
  exec </dev/null
  local sha from_ci=false rebuild=false
  case ${1:-} in
    --live)
      cd "$APP_DIR"
      deployed_commit
      exit 0
      ;;
    --from-ci)
      from_ci=true
      sha=${SSH_ORIGINAL_COMMAND:-}
      ;;
    *)
      sha=${1:-}
      if [[ ${2:-} == --rebuild ]]; then rebuild=true; fi
      ;;
  esac
  [[ $sha =~ ^[0-9a-f]{40}$ ]] || stop "expected a full commit SHA, got '$sha'."

  cd "$APP_DIR"
  take_lock
  git fetch --quiet origin main
  if [[ $(git rev-parse origin/main) != "$sha" ]]; then
    echo "deploy: ${sha:0:7} is no longer the tip of main, so the newer commit will deploy instead."
    exit 0
  fi

  local deployed changes
  deployed=$(deployed_commit)
  echo "$deployed" > "$DEPLOYED_FILE"
  if [[ $deployed == "$sha" && $rebuild == false ]]; then
    echo "deploy: ${sha:0:7} is already live."
    exit 0
  fi
  git merge-base --is-ancestor "$deployed" "$sha" || stop "live ${deployed:0:7} is not an ancestor of ${sha:0:7}. Sort out the VPS checkout by hand."

  changes=$(classify_changes "$deployed" "$sha")
  echo "deploy: ${deployed:0:7} -> ${sha:0:7}, changes: $changes"
  if [[ $changes == migration && $from_ci == true ]]; then
    stop "${sha:0:7} adds a database migration, which only deploys by hand. Run pnpm deploy:vps."
  fi

  if [[ $changes == none && $rebuild == false ]]; then
    git merge --ff-only --quiet "$sha"
    echo "$sha" > "$DEPLOYED_FILE"
    echo "deployed ${sha:0:7}: no app changes, nothing rebuilt"
    exit 0
  fi

  rebuild_and_check "$sha"
  echo "$sha" > "$DEPLOYED_FILE"
  echo "deployed ${sha:0:7}: /login 200, /api/status 401 without a session"
}

main "$@"
exit

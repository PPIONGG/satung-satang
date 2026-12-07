#!/usr/bin/env bash
set -euo pipefail

APP_DIR=${APP_DIR:-/srv/satung-satang}
BACKUP_DIR=${BACKUP_DIR:-/srv/backups/satung}
PROXY_ENV=${PROXY_ENV:-/srv/proxy/.env}
DEPLOYED_FILE=$APP_DIR/.git/deployed-commit
LOCK_DIR=$APP_DIR/.git/deploy.lock
COMPOSE=(docker compose -f docker-compose.prod.yml)
STATUS_ATTEMPTS=15
STALE_LOCK_MINUTES=60
BUILD_CACHE_KEPT_FOR=168h

stop() {
  echo "deploy: $*" >&2
  exit 1
}

deployed_commit() {
  [[ -f $DEPLOYED_FILE ]] || stop "$DEPLOYED_FILE is missing, so the live commit is unknown. Check the site, then write the commit it runs into that file."
  cat "$DEPLOYED_FILE"
}

record_deployed() {
  echo "$1" > "$DEPLOYED_FILE"
}

take_lock() {
  if [[ -n $(find "$LOCK_DIR" -maxdepth 0 -mmin +"$STALE_LOCK_MINUTES" 2>/dev/null) ]]; then
    echo "deploy: clearing a lock older than $STALE_LOCK_MINUTES minutes"
    rmdir "$LOCK_DIR"
  fi
  mkdir "$LOCK_DIR" 2>/dev/null || stop "another deploy is running. If none is, remove $LOCK_DIR on the VPS."
  trap 'rmdir "$LOCK_DIR"' EXIT
}

back_up_database() {
  local started=$APP_DIR/.git/backup-started new_backup
  touch "$started"
  systemctl start satung-backup.service
  new_backup=$(find "$BACKUP_DIR" -maxdepth 1 -name 'satung-*.dump' -newer "$started" -print | sed -n 1p)
  rm -f "$started"
  [[ -n $new_backup ]] || stop "the backup service finished but left no new file in $BACKUP_DIR."
  echo "backup: ${new_backup##*/}"
}

classify_changes() {
  local changed_files changes
  changed_files=$(git diff --name-only "$1" "$2") || stop "could not list the files changed from ${1:0:7} to ${2:0:7}."
  changes=$(printf '%s\n' "$changed_files" | bash deploy/vps/classify-changes.sh) || stop "the change classifier failed."
  case $changes in
    migration | app | none) echo "$changes" ;;
    *) stop "could not classify the changes from ${1:0:7} to ${2:0:7} (got '$changes')." ;;
  esac
}

rebuild_and_check() {
  local sha=$1 domain login api_without_session
  back_up_database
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

clear_old_build_cache() {
  local outcome
  if outcome=$(docker builder prune -f --filter "until=$BUILD_CACHE_KEPT_FOR" 2>&1); then
    echo "build cache: $(printf '%s\n' "$outcome" | grep -i 'reclaimed' || echo 'nothing to clear')"
  else
    echo "deploy: could not clear old build cache, the deploy itself is live." >&2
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
    record_deployed "$sha"
    echo "deployed ${sha:0:7}: no app changes, nothing rebuilt"
    exit 0
  fi

  rebuild_and_check "$sha"
  record_deployed "$sha"
  clear_old_build_cache
  echo "deployed ${sha:0:7}: /login 200, /api/status 401 without a session"
}

main "$@"
exit

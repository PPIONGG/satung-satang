#!/usr/bin/env bash
set -euo pipefail

kind=none
while IFS= read -r file || [[ -n "$file" ]]; do
  case "$file" in
    api/prisma/migrations/*)
      echo migration
      exit 0
      ;;
    api/* | web/* | package.json | pnpm-workspace.yaml | pnpm-lock.yaml | docker-compose.prod.yml | .dockerignore)
      kind=app
      ;;
  esac
done
echo "$kind"

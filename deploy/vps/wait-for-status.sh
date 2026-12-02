#!/usr/bin/env bash
set -euo pipefail

expected=$1
attempts=$2
shift 2

for ((attempt = 1; ; attempt++)); do
  status=$("$@")
  if [[ $status == "$expected" ]] || ((attempt >= attempts)); then
    echo "$status"
    exit 0
  fi
  sleep "${PAUSE_SECONDS:-2}"
done

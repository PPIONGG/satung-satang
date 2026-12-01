#!/bin/bash
set -euo pipefail

host=${SATUNG_BACKUP_HOST:-satung-vps}
dest="$HOME/Backups/satung-satang"
keep_days=90

umask 077
mkdir -p "$dest"
chmod 700 "$dest"

rsync -a --exclude '.*' -e 'ssh -o BatchMode=yes -o ConnectTimeout=20' \
  "$host:/srv/backups/satung/" "$dest/"

find "$dest" -name 'satung-*.dump' -mtime +"$keep_days" -delete

latest=$(ls -1 "$dest"/satung-*.dump 2>/dev/null | sort | tail -1)
echo "$(date '+%Y-%m-%d %H:%M:%S') pulled from $host, latest: ${latest##*/}"

#!/bin/bash
set -euo pipefail

label=com.satung-satang.pull-backups
bin="$HOME/.local/bin/satung-pull-backups.sh"
dest="$HOME/Backups/satung-satang"
plist="$HOME/Library/LaunchAgents/$label.plist"

mkdir -p "$(dirname "$bin")" "$dest" "$(dirname "$plist")"
install -m 700 "$(dirname "$0")/pull-to-mac.sh" "$bin"

cat > "$plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$label</string>
  <key>ProgramArguments</key>
  <array><string>/bin/bash</string><string>$bin</string></array>
  <key>StartCalendarInterval</key>
  <dict><key>Hour</key><integer>9</integer><key>Minute</key><integer>0</integer></dict>
  <key>RunAtLoad</key><true/>
  <key>StandardOutPath</key><string>$dest/pull.log</string>
  <key>StandardErrorPath</key><string>$dest/pull.log</string>
</dict>
</plist>
PLIST

launchctl bootout "gui/$(id -u)/$label" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$plist"
echo "installed $label: pulls every day at 09:00 and when you log in, log at $dest/pull.log"

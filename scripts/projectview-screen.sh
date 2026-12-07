#!/usr/bin/env bash
# Run ProjectView standalone in a detached screen session.
#
# Install:
#   cp projectview-screen.sh ~/.local/bin/
#   chmod +x ~/.local/bin/projectview-screen.sh
#   edit PROJECT_DIR below
#
#   screen -r projectview      attach
#   Ctrl-a d                   detach

set -u

PROJECT_DIR="/media/syl/512gb ext41/git/alfmir.ai_v4_squash_1026/ProjectViewStandalone"
SESSION_NAME="projectview"
PORT="4177"
WAIT_SECONDS="15"
LOG_FILE="$HOME/.local/state/projectview/projectview.log"

log() { printf '%s [projectview] %s\n' "$(date '+%F %T')" "$*" >&2; }
die() { log "error: $*"; exit 1; }

command -v screen >/dev/null 2>&1 || die "screen is not installed (sudo apt install screen)"

if screen -ls 2>/dev/null | grep -qE "[0-9]+\.${SESSION_NAME}[[:space:]]"; then
  log "session '$SESSION_NAME' already exists, nothing to do"
  exit 0
fi

# Autostart does not read your shell profile: add the usual paths and nvm.
export PATH="${PATH:+$PATH:}$HOME/.local/bin:$HOME/bin:/usr/local/bin:/usr/bin:/bin"
if [ -s "$HOME/.nvm/nvm.sh" ]; then
  set +u
  # shellcheck source=/dev/null
  . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1 || true
  set -u
fi
NPM_BIN="$(command -v npm || true)"
[ -n "$NPM_BIN" ] || die "npm not found in PATH"

# The project lives on an external drive that may mount late.
elapsed=0
while [ ! -d "$PROJECT_DIR" ] && [ "$elapsed" -lt "$WAIT_SECONDS" ]; do
  [ "$elapsed" -eq 0 ] && log "waiting for $PROJECT_DIR"
  sleep 2
  elapsed=$((elapsed + 2))
done
[ -d "$PROJECT_DIR" ] || die "project directory not found: $PROJECT_DIR"

mkdir -p "$(dirname "$LOG_FILE")"
cd "$PROJECT_DIR" || die "cannot cd to $PROJECT_DIR"
export PORT
log "starting '$SESSION_NAME' on port $PORT (log $LOG_FILE)"
screen -L -Logfile "$LOG_FILE" -dmS "$SESSION_NAME" "$NPM_BIN" start webapp \
  || die "screen failed to start"

sleep 1
screen -ls 2>/dev/null | grep -qE "[0-9]+\.${SESSION_NAME}[[:space:]]" \
  || die "session exited immediately (port $PORT busy?); see $LOG_FILE"

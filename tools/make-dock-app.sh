#!/bin/zsh
# Builds a macOS app, "Cardwand.app", so the board can be opened from the Dock.
# It never changes your Dock settings.
#
# Usage:
#   ./tools/make-dock-app.sh
# Options:
#   --project-dir <path>  Code folder (default: the folder this script is in)
#   --port <number>       Local server port (default: 5173)
#   --out <path.app>      Where to save the app (default: ~/Applications/Cardwand.app)

set -euo pipefail

APP_NAME="Cardwand"
BUNDLE_ID="local.cardwand"
PROJECT_DIR="${0:A:h:h}"
# In a linked git worktree (.git is a file), use the main folder: worktrees are often deleted.
if [[ -f "$PROJECT_DIR/.git" ]]; then
  common_dir="$(git -C "$PROJECT_DIR" rev-parse --path-format=absolute --git-common-dir 2>/dev/null || true)"
  if [[ "$common_dir" == */.git ]]; then PROJECT_DIR="${common_dir:h}"; fi
fi
PORT="5173"
OUT_APP="$HOME/Applications/${APP_NAME}.app"
ICON_FILE="${0:A:h}/AppIcon.icns"

usage() {
  cat <<'EOF'
Usage: ./tools/make-dock-app.sh [options]

Options:
  --project-dir <path>  Code folder (default: the folder this script is in)
  --port <number>       Local server port (default: 5173)
  --out <path.app>      Where to save the app (default: ~/Applications/Cardwand.app)
  -h, --help            Show this help
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --project-dir)
      [[ $# -ge 2 ]] || { echo "Error: --project-dir needs a path." >&2; exit 1; }
      PROJECT_DIR="$2"
      shift 2
      ;;
    --port)
      [[ $# -ge 2 ]] || { echo "Error: --port needs a port number." >&2; exit 1; }
      PORT="$2"
      shift 2
      ;;
    --out)
      [[ $# -ge 2 ]] || { echo "Error: --out needs a .app path." >&2; exit 1; }
      OUT_APP="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Error: unknown option: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

if [[ ! "$PORT" =~ '^[0-9]+$' ]] || (( PORT < 1 || PORT > 65535 )); then
  echo "Error: invalid port: $PORT" >&2
  exit 1
fi

if [[ "$OUT_APP" != *.app ]]; then
  echo "Error: --out must end in .app: $OUT_APP" >&2
  exit 1
fi

if [[ ! -f "$ICON_FILE" ]]; then
  echo "Error: icon file not found: $ICON_FILE" >&2
  exit 1
fi

zsh_quote() {
  local value="$1"
  printf "'%s'" "${value//\'/\'\\\'\'}"
}

BUILD_TMP="$(mktemp -d "${TMPDIR:-/tmp}/cardwand-app.XXXXXX")"
trap 'rm -rf "$BUILD_TMP"' EXIT

STAGE_APP="$BUILD_TMP/${APP_NAME}.app"
CONTENTS_DIR="$STAGE_APP/Contents"
MACOS_DIR="$CONTENTS_DIR/MacOS"
RESOURCES_DIR="$CONTENTS_DIR/Resources"
mkdir -p "$MACOS_DIR" "$RESOURCES_DIR"

# 1. Add the icon. Source: design/launcher-icon/3b-tongkat-ungu.svg. To change it, run
#    design/launcher-icon/render.sh, then copy the .icns you want to tools/AppIcon.icns.
cp "$ICON_FILE" "$RESOURCES_DIR/AppIcon.icns"

# 2. Write the app metadata (Info.plist).
cat >"$CONTENTS_DIR/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key>
  <string>${APP_NAME}</string>
  <key>CFBundleDisplayName</key>
  <string>${APP_NAME}</string>
  <key>CFBundleIdentifier</key>
  <string>${BUNDLE_ID}</string>
  <key>CFBundleVersion</key>
  <string>1.0</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleExecutable</key>
  <string>launch</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>LSMinimumSystemVersion</key>
  <string>12.0</string>
</dict>
</plist>
EOF

# 3. Write the launcher: start the local server if needed, then open the browser.
PROJECT_DIR_Q="$(zsh_quote "$PROJECT_DIR")"
PORT_Q="$(zsh_quote "$PORT")"

cat >"$MACOS_DIR/launch" <<EOF
#!/bin/zsh
set -u

PROJECT_DIR=${PROJECT_DIR_Q}
PORT=${PORT_Q}
URL="http://127.0.0.1:\${PORT}"
LOG_FILE="\${PAPAN_LOG_FILE:-\$HOME/Library/Logs/cardwand.log}"
LOCK_DIR="/tmp/cardwand-\${PORT}.lock"
OPEN_CMD="\${PAPAN_OPEN_CMD:-/usr/bin/open}"

alert_error() {
  local message="\$1"
  /usr/bin/osascript - "\$message" <<'APPLESCRIPT' >/dev/null 2>&1 || true
on run argv
  display dialog (item 1 of argv) with title "Cardwand" buttons {"OK"} default button "OK" with icon stop
end run
APPLESCRIPT
}

open_browser() {
  "\$OPEN_CMD" "\$URL" >/dev/null 2>&1
}

app_is_running() {
  local pid cwd
  pid="\$(/usr/sbin/lsof -t -iTCP@127.0.0.1:"\$PORT" -sTCP:LISTEN -n -P 2>/dev/null | /usr/bin/head -n 1)"
  [[ -n "\$pid" ]] || return 1
  cwd="\$(/usr/sbin/lsof -a -p "\$pid" -d cwd -Fn 2>/dev/null | /usr/bin/sed -n 's/^n//p')"
  [[ "\${cwd:A}" == "\${PROJECT_DIR:A}" ]] || return 1
  /usr/bin/curl -sf --max-time 1 "\$URL/api/projects" >/dev/null 2>&1
}

port_is_busy() {
  /usr/sbin/lsof -iTCP:"\$PORT" -sTCP:LISTEN -n -P >/dev/null 2>&1
}

# Already running: just open the browser.
if app_is_running; then
  open_browser
  exit 0
fi

# Prevent two servers when the icon is clicked twice quickly.
acquired_lock=0
if mkdir "\$LOCK_DIR" 2>/dev/null; then
  acquired_lock=1
else
  # Remove a stale lock left by a process that no longer exists.
  old_pid="\$(cat "\$LOCK_DIR/pid" 2>/dev/null || true)"
  if [[ -n "\$old_pid" ]] && kill -0 "\$old_pid" 2>/dev/null; then
    for _ in {1..80}; do
      if app_is_running; then
        open_browser
        exit 0
      fi
      kill -0 "\$old_pid" 2>/dev/null || break
      sleep 0.25
    done
    if app_is_running; then
      open_browser
      exit 0
    fi
    exit 1
  else
    rm -rf "\$LOCK_DIR"
    if mkdir "\$LOCK_DIR" 2>/dev/null; then
      acquired_lock=1
    fi
  fi
fi

if (( acquired_lock == 1 )); then
  printf '%s\n' "\$\$" >"\$LOCK_DIR/pid"
  trap 'rm -rf "\$LOCK_DIR"' EXIT
fi

# Check again after getting the lock.
if app_is_running; then
  open_browser
  exit 0
fi

if port_is_busy; then
  alert_error "Port \$PORT is already used by another app. Close that app, then click Cardwand again."
  exit 1
fi

# The Dock and Finder use a minimal PATH, so add the usual Node and npm locations.
export PATH="/opt/homebrew/bin:/usr/local/bin:\$HOME/.local/bin:\$HOME/.volta/bin:\$PATH"
if ! command -v npm >/dev/null 2>&1 && [[ -s "\$HOME/.nvm/nvm.sh" ]]; then
  source "\$HOME/.nvm/nvm.sh" >/dev/null 2>&1 || true
fi

if ! command -v npm >/dev/null 2>&1; then
  alert_error "npm was not found. Make sure Node.js is installed, then try again."
  exit 1
fi

if [[ ! -d "\$PROJECT_DIR" ]]; then
  alert_error "Could not find the project folder: \$PROJECT_DIR"
  exit 1
fi

if [[ ! -d "\$PROJECT_DIR/node_modules" ]]; then
  alert_error "Dependencies are missing in \$PROJECT_DIR. Run npm install in that folder first, then try again."
  exit 1
fi

mkdir -p "\$(dirname "\$LOG_FILE")"
printf '\n--- Starting Cardwand at %s ---\n' "\$(date '+%Y-%m-%d %H:%M:%S')" >>"\$LOG_FILE"

cd "\$PROJECT_DIR" || { alert_error "Could not open the project folder: \$PROJECT_DIR"; exit 1; }
nohup npm run dev -- --host 127.0.0.1 --port "\$PORT" --strictPort </dev/null >>"\$LOG_FILE" 2>&1 &
server_pid=\$!

for _ in {1..80}; do
  if app_is_running; then
    open_browser
    exit 0
  fi
  if ! kill -0 "\$server_pid" 2>/dev/null; then
    alert_error "Cardwand could not start. Check the log file: \$LOG_FILE"
    exit 1
  fi
  sleep 0.25
done

alert_error "Cardwand took too long to start. Check the log file: \$LOG_FILE"
exit 1
EOF

chmod +x "$MACOS_DIR/launch"

# 4. Move the finished app into place.
OUT_PARENT="$(dirname "$OUT_APP")"
mkdir -p "$OUT_PARENT"
rm -rf "$OUT_APP"
mv "$STAGE_APP" "$OUT_APP"
touch "$OUT_APP"

cat <<EOF
App created:
  $OUT_APP

Code folder: $PROJECT_DIR
Address: http://127.0.0.1:$PORT

To add it to the Dock:
  1. Open this folder in Finder: $OUT_PARENT
  2. Drag "${APP_NAME}.app" to the Dock, left of the divider.
  3. Click the icon to start and open Cardwand.
EOF

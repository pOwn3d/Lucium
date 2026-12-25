#!/usr/bin/env bash
# Helpers of .github/workflows/linux-wayland.yml. Nothing is opened on a desktop: the compositor is weston with its headless backend.
#
#   wayland-ci.sh start <log>   start a headless weston, wait for its socket, and write the session variables to $GITHUB_ENV
#   wayland-ci.sh check         fail, saying why, unless this is a Wayland session with a live socket and no X server
set -euo pipefail

SOCKET=wayland-ci

fail() {
  echo "::error::$*"
  exit 1
}

start() {
  local log="${1:?a log file}" runtime
  [ -n "${GITHUB_ENV:-}" ] || fail "start runs on a GitHub runner only"
  runtime="$(mktemp -d)"
  chmod 700 "$runtime"
  XDG_RUNTIME_DIR="$runtime" nohup weston --backend=headless --socket="$SOCKET" --idle-time=0 --width=1920 --height=1200 >"$log" 2>&1 &
  for _ in $(seq 1 30); do
    [ -S "$runtime/$SOCKET" ] && break
    sleep 1
  done
  if [ ! -S "$runtime/$SOCKET" ]; then
    cat "$log"
    fail "weston made no Wayland socket in 30 s"
  fi
  {
    echo "XDG_RUNTIME_DIR=$runtime"
    echo "WAYLAND_DISPLAY=$SOCKET"
    echo "XDG_SESSION_TYPE=wayland"
  } >>"$GITHUB_ENV"
}

check() {
  [ "${XDG_SESSION_TYPE:-}" = wayland ] || fail "XDG_SESSION_TYPE is '${XDG_SESSION_TYPE:-}', not wayland"
  [ -n "${WAYLAND_DISPLAY:-}" ] || fail "WAYLAND_DISPLAY is not set: no compositor was started"
  [ -S "${XDG_RUNTIME_DIR:-}/$WAYLAND_DISPLAY" ] || fail "no Wayland socket at XDG_RUNTIME_DIR/$WAYLAND_DISPLAY: the compositor is gone"
  [ -z "${DISPLAY:-}" ] || fail "DISPLAY is set: an X server would hide a failure to use Wayland"
  echo "Wayland session: socket $WAYLAND_DISPLAY, no X server"
}

case "${1:-}" in
  start) start "${2:-}" ;;
  check) check ;;
  *) fail "usage: wayland-ci.sh start <log> | check" ;;
esac

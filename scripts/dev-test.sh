#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

SERVER_HOST="${SERVER_HOST:-127.0.0.1}"
SERVER_PORT="${SERVER_PORT:-9160}"
CLIENT_HOST="${CLIENT_HOST:-127.0.0.1}"
CLIENT_PORT="${CLIENT_PORT:-8080}"
TEST_USER="${TEST_USER:-tester}"
TEST_RESET="${TEST_RESET:-1}"
OPEN_BROWSER="${OPEN_BROWSER:-1}"
SKIP_BUILD="${SKIP_BUILD:-0}"
SKIP_CLIENT_INSTALL="${SKIP_CLIENT_INSTALL:-0}"
SERVER_BIN="${SERVER_BIN:-$ROOT_DIR/server/build/tingfeng-server}"

SERVER_PID=""
CLIENT_PID=""

usage() {
  cat <<EOF
Usage: scripts/dev-test.sh [options]

Starts the Geisha dev server with MUD_DEV_MODE=1 (SQLite WAL) and the Crema Wasm client dev server,
then opens the auto-login test URL.

Options:
  --no-open           Print the test URL without opening a browser.
  --no-reset          Auto-login without resetting the test save.
  --skip-build        Skip building server and client Wasm before starting.
  --lan               Bind client HTTP/WS proxy to 0.0.0.0 and print LAN URL for phone testing.
  --user NAME         Use a test username other than "tester".
  --server-port PORT  Override server WebSocket port (default: 9160).
  --client-port PORT  Override client HTTP port (default: 8080).
  -h, --help          Show this help.

Environment:
  SERVER_HOST=127.0.0.1
  SERVER_PORT=9160
  CLIENT_HOST=127.0.0.1
  CLIENT_PORT=8080
  TEST_USER=tester
  TEST_RESET=1
  OPEN_BROWSER=1
  SKIP_BUILD=0
  SKIP_CLIENT_INSTALL=0
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --no-open)
      OPEN_BROWSER=0
      ;;
    --no-reset)
      TEST_RESET=0
      ;;
    --skip-build)
      SKIP_BUILD=1
      ;;
    --lan)
      CLIENT_HOST="0.0.0.0"
      ;;
    --user)
      if [ "$#" -lt 2 ]; then
        echo "Missing value for --user" >&2
        exit 2
      fi
      TEST_USER="$2"
      shift
      ;;
    --server-port)
      if [ "$#" -lt 2 ]; then
        echo "Missing value for --server-port" >&2
        exit 2
      fi
      SERVER_PORT="$2"
      shift
      ;;
    --client-port)
      if [ "$#" -lt 2 ]; then
        echo "Missing value for --client-port" >&2
        exit 2
      fi
      CLIENT_PORT="$2"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
  shift
done

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Required command not found: $1" >&2
    exit 1
  fi
}

cleanup() {
  trap - EXIT INT TERM
  if [ -n "$CLIENT_PID" ] && kill -0 "$CLIENT_PID" >/dev/null 2>&1; then
    kill "$CLIENT_PID" >/dev/null 2>&1 || true
  fi
  if [ -n "$SERVER_PID" ] && kill -0 "$SERVER_PID" >/dev/null 2>&1; then
    kill "$SERVER_PID" >/dev/null 2>&1 || true
  fi
  [ -n "$CLIENT_PID" ] && wait "$CLIENT_PID" >/dev/null 2>&1 || true
  [ -n "$SERVER_PID" ] && wait "$SERVER_PID" >/dev/null 2>&1 || true
}

check_process_alive() {
  local pid="$1"
  local name="$2"
  if ! kill -0 "$pid" >/dev/null 2>&1; then
    wait "$pid" || true
    echo "$name exited before becoming ready." >&2
    exit 1
  fi
}

wait_for_tcp() {
  local name="$1"
  local host="$2"
  local port="$3"
  local pid="$4"
  local attempts=0

  if ! command -v nc >/dev/null 2>&1; then
    sleep 1
    check_process_alive "$pid" "$name"
    return
  fi

  while [ "$attempts" -lt 80 ]; do
    if nc -z "$host" "$port" >/dev/null 2>&1; then
      return
    fi
    check_process_alive "$pid" "$name"
    attempts=$((attempts + 1))
    sleep 0.25
  done

  echo "$name did not listen on $host:$port in time." >&2
  exit 1
}

wait_for_http() {
  local name="$1"
  local url="$2"
  local pid="$3"
  local attempts=0

  if ! command -v curl >/dev/null 2>&1; then
    sleep 1
    check_process_alive "$pid" "$name"
    return
  fi

  while [ "$attempts" -lt 80 ]; do
    if curl -fsS "$url" >/dev/null 2>&1; then
      return
    fi
    check_process_alive "$pid" "$name"
    attempts=$((attempts + 1))
    sleep 0.25
  done

  echo "$name did not serve $url in time." >&2
  exit 1
}

open_test_url() {
  local url="$1"
  if [ "$OPEN_BROWSER" != "1" ]; then
    return
  fi

  if command -v open >/dev/null 2>&1; then
    open "$url" >/dev/null 2>&1 || true
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$url" >/dev/null 2>&1 || true
  elif [ -n "${BROWSER:-}" ]; then
    "$BROWSER" "$url" >/dev/null 2>&1 || true
  fi
}

ensure_port_free() {
  local name="$1"
  local port="$2"
  if command -v nc >/dev/null 2>&1 && nc -z 127.0.0.1 "$port" >/dev/null 2>&1; then
    echo "$name port $port is already in use:" >&2
    if command -v lsof >/dev/null 2>&1; then
      lsof -nP -iTCP:"$port" -sTCP:LISTEN >&2 || true
    fi
    exit 1
  fi
}

detect_lan_ip() {
  if command -v ipconfig >/dev/null 2>&1; then
    ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true
  fi
}

require_cmd make
require_cmd npm

cd "$ROOT_DIR"

if [ "$SKIP_CLIENT_INSTALL" != "1" ] && [ ! -d "$ROOT_DIR/client/node_modules" ]; then
  echo "[dev-test] Installing client dependencies..."
  npm --prefix "$ROOT_DIR/client" ci
fi

if [ "$SKIP_BUILD" != "1" ]; then
  echo "[dev-test] Building Geisha server executable..."
  make -C "$ROOT_DIR/server" build
  echo "[dev-test] Building Crema Wasm client bundle..."
  npm --prefix "$ROOT_DIR/client" run build
fi

ensure_port_free "Server" "$SERVER_PORT"
ensure_port_free "Client" "$CLIENT_PORT"

CLIENT_CONNECT_HOST="$CLIENT_HOST"
if [ "$CLIENT_HOST" = "0.0.0.0" ] || [ "$CLIENT_HOST" = "::" ]; then
  CLIENT_CONNECT_HOST="127.0.0.1"
fi

TEST_QUERY="?test=1&user=${TEST_USER}"
if [ "$TEST_RESET" = "0" ]; then
  TEST_QUERY="${TEST_QUERY}&reset=0"
fi
BASE_URL="http://${CLIENT_CONNECT_HOST}:${CLIENT_PORT}/"
TEST_URL="${BASE_URL}${TEST_QUERY}"

trap cleanup EXIT INT TERM

echo "[dev-test] Starting Geisha server on ${SERVER_HOST}:${SERVER_PORT} with MUD_DEV_MODE=1..."
MUD_DEV_MODE=1 "$SERVER_BIN" --host "$SERVER_HOST" --port "$SERVER_PORT" &
SERVER_PID=$!
wait_for_tcp "Server" "$SERVER_HOST" "$SERVER_PORT" "$SERVER_PID"

echo "[dev-test] Starting client on http://${CLIENT_HOST}:${CLIENT_PORT}..."
HOST="$CLIENT_HOST" GAME_WS_PORT="$SERVER_PORT" PORT="$CLIENT_PORT" npm --prefix "$ROOT_DIR/client" run dev -- --host "$CLIENT_HOST" --port "$CLIENT_PORT" &
CLIENT_PID=$!
wait_for_http "Client" "$BASE_URL" "$CLIENT_PID"

echo "[dev-test] Ready (auto-login): ${TEST_URL}"
echo "[dev-test] Auth login UI:     ${BASE_URL}"
if [ "$CLIENT_HOST" = "0.0.0.0" ]; then
  LAN_IP="$(detect_lan_ip)"
  if [ -n "$LAN_IP" ]; then
    echo "[dev-test] LAN phone URL:     http://${LAN_IP}:${CLIENT_PORT}/${TEST_QUERY}"
    echo "[dev-test] LAN auth UI:       http://${LAN_IP}:${CLIENT_PORT}/"
  fi
fi
open_test_url "$TEST_URL"
echo "[dev-test] Press Ctrl-C to stop server and client."

while true; do
  check_process_alive "$SERVER_PID" "Server"
  check_process_alive "$CLIENT_PID" "Client"
  sleep 1
done

#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "$0")/.."
port="${REHEARSAL_PORT:-4173}"
if [[ ! "$port" =~ ^[1-9][0-9]{0,4}$ ]] || ((port > 65535)); then
  echo 'Set REHEARSAL_PORT to a valid TCP port.' >&2
  exit 1
fi
pnpm run portable
url="http://127.0.0.1:$port"
is_ready() {
  [[ "$(curl --silent --fail --max-time 1 "$url/healthz" || true)" == meridian-rehearsal-ready ]]
}
if ! is_ready; then
  mkdir -p .demo
  nohup node scripts/serve-rehearsal.mjs >.demo/rehearsal-server.log 2>&1 </dev/null &
  child=$!
  for _ in {1..40}; do
    is_ready && break
    if ! kill -0 "$child" 2>/dev/null; then
      cat .demo/rehearsal-server.log >&2
      exit 1
    fi
    sleep 0.25
  done
fi
if ! is_ready; then
  echo 'The rehearsal did not start. See .demo/rehearsal-server.log.' >&2
  exit 1
fi
echo "Matters Arising is ready at $url. In Codespaces, open port $port in your browser."

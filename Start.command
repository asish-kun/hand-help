#!/bin/zsh
set -e
cd "${0:A:h}"
if [[ -x "$HOME/Library/Application Support/fnm/node-versions/v22.23.2/installation/bin/node" ]]; then
 export PATH="$HOME/Library/Application Support/fnm/node-versions/v22.23.2/installation/bin:$PATH"
fi
node -e 'require("node:sqlite")'
node apps/api/server.mjs &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
sleep 1
if kill -0 "$pid" 2>/dev/null; then
 open http://127.0.0.1:4173/
 wait "$pid"
fi

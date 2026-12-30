#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="$HOME/Library/Application Support/fnm/node-versions/v22.23.2/installation/bin:$PATH"
exec node android/run.mjs

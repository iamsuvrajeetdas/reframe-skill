#!/bin/zsh
set -e
cd -- "$(dirname "$0")"
if ! command -v node >/dev/null || ! command -v npm >/dev/null; then
  echo "Install Node 22.22 or newer with npm, then reopen Start Practice."
  exit 1
fi
if [[ ! -d node_modules/playwright || ! -d node_modules/@simplewebauthn/server ]]; then
  npm ci --no-audit --no-fund
fi
exec node practice.mjs

#!/usr/bin/env bash
# Checks the Node version and the installed dependencies before the build.
set -euo pipefail
cd "$(dirname "$0")/.."
major="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$major" -lt 22 ]; then
  echo "ERROR: Kastel needs Node 22 or newer (you have $(node -v)). Try: nvm install 24 && nvm use" >&2
  exit 1
fi
if [ ! -d node_modules/vite ] || [ ! -d node_modules/peerjs ]; then
  echo "ERROR: dependencies are not installed. Run: npm install" >&2
  exit 1
fi

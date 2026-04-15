#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [ -f "${HOME}/.nvm/nvm.sh" ]; then
  # Keep frontend on Node 20 for compatibility.
  # shellcheck disable=SC1090
  source "${HOME}/.nvm/nvm.sh"
  nvm use 20 >/dev/null || true
fi

echo "==> Starting frontend on http://localhost:8000 ..."
cd "${ROOT_DIR}/frontend"
npm run dev

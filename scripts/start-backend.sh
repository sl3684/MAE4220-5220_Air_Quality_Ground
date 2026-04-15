#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "==> Starting backend on http://localhost:3000 ..."
cd "${ROOT_DIR}/backend"
npm run dev

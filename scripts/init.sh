#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "==> Initializing backend dependencies..."
cd "${ROOT_DIR}/backend"
npm install

echo "==> Initializing frontend dependencies..."
cd "${ROOT_DIR}/frontend"
npm install

echo "==> Initialization completed."
echo "Next steps:"
echo "  bash \"${ROOT_DIR}/scripts/start-backend.sh\""
echo "  bash \"${ROOT_DIR}/scripts/start-frontend.sh\""

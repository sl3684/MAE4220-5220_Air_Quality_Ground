#!/usr/bin/env bash

set -euo pipefail

echo "==> Stopping backend/frontend dev processes..."

# Stop common backend process patterns.
pkill -f "nodemon src/app.js|backend@1.0.0 dev" 2>/dev/null || true

# Stop common frontend process patterns.
pkill -f "ant-design-pro@6.0.0 dev|max dev|UMI_ENV=dev" 2>/dev/null || true

echo "==> Stop command sent."
echo "If some processes are still alive due to permission isolation,"
echo "re-run this script in your own local terminal."

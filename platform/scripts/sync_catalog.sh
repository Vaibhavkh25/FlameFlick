#!/usr/bin/env bash
# FlameFlick — copy the canonical sample catalogue (backend/prisma/catalog.json, used by the seed)
# into the kiosk bundle (frontend/data/catalog.json, used offline and as a fallback).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cp "$ROOT/backend/prisma/catalog.json" "$ROOT/frontend/data/catalog.json"
echo "Catalogue synced. Re-seed the database (npx prisma db seed) so the API matches."

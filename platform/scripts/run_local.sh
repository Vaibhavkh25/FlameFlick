#!/usr/bin/env bash
# FlameFlick — start PostgreSQL (Docker), the API and the kiosk for local development.
# Usage (from the repository root):  bash platform/scripts/run_local.sh
# The gesture server is started separately:  cd cv-backend && python cv_server.py
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"   # platform/

command -v docker >/dev/null || { echo "Docker is required for the database (or point DATABASE_URL at your own PostgreSQL)."; exit 1; }

echo "1/4 Starting PostgreSQL"
docker compose -f "$ROOT/infra/docker-compose.yml" up -d postgres

echo "2/4 Preparing the API"
cd "$ROOT/backend"
[ -f .env ] || cp .env.example .env
npm install
npx prisma migrate deploy
echo "3/4 Seeding sample data"
npx prisma db seed

cd "$ROOT/frontend"
[ -f .env.local ] || cp .env.example .env.local
npm install

echo "4/4 Starting services (Ctrl+C stops both)"
(cd "$ROOT/backend" && npm run start:dev) &
API_PID=$!
(cd "$ROOT/frontend" && npm run dev) &
WEB_PID=$!
trap 'kill $API_PID $WEB_PID 2>/dev/null || true' EXIT INT TERM

echo "Kiosk: http://localhost:3000   API: http://localhost:3001/api/health"
wait

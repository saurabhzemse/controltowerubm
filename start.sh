#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"

# Ensure PostgreSQL is running
echo "▶ Starting PostgreSQL..."
brew services start postgresql@15 2>/dev/null || true

# Python analytics service
echo "▶ Starting Python analytics (port 8000)..."
cd "$ROOT/services/python-analytics"
source .env
.venv/bin/uvicorn main:app --host 0.0.0.0 --port 8000 &
PYTHON_PID=$!

# Node API
echo "▶ Starting Node API (port 8080)..."
cd "$ROOT/services/node-api"
npm run dev &
NODE_PID=$!

# Frontend (Vite dev server)
echo "▶ Starting frontend (port 3000)..."
cd "$ROOT/frontend"
npm run dev -- --port 3000 &
FRONTEND_PID=$!

echo ""
echo "✓ All services started:"
echo "  Frontend:  http://localhost:3000"
echo "  Node API:  http://localhost:8080"
echo "  Analytics: http://localhost:8000"
echo ""
echo "Press Ctrl+C to stop all services."

# Cleanup on exit
trap "echo 'Stopping...'; kill $PYTHON_PID $NODE_PID $FRONTEND_PID 2>/dev/null; exit" INT TERM

wait

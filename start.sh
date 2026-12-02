#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "Menjalankan Backend Smart-TPS (FastAPI + OR-Tools) di http://127.0.0.1:8000 ..."
"$ROOT_DIR/backend/.venv/bin/uvicorn" main:app --app-dir "$ROOT_DIR/backend" --host 127.0.0.1 --port 8000 &
BACK_PID=$!

echo "Menjalankan Frontend Smart-TPS (React + Vite) di http://127.0.0.1:5173 ..."
npm --prefix "$ROOT_DIR/frontend" run dev -- --host 127.0.0.1 --port 5173 &
FRONT_PID=$!

trap 'kill $BACK_PID $FRONT_PID 2>/dev/null || true' EXIT INT TERM
wait

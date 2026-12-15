#!/bin/sh
# Container entry point: bring the schema up to date, load data/ (idempotent), start the app.
# Done here rather than in a platform's pre-deploy hook, so it runs the same way everywhere.
set -e
alembic upgrade head
python scripts/load_sources.py
exec uvicorn scanner.main:app --host 0.0.0.0 --port "${PORT:-8000}"

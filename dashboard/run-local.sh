#!/bin/sh
set -eu
cd "$(dirname "$0")"
# Each user supplies their own approved driver, DSN and Site-IAM session.
export ODBCINI="${ODBCINI:-$HOME/.odbc.ini}"
export HDM_DSN="${HDM_DSN:-HermesDB}"
if [ -n "${HDM_PYTHON:-}" ]; then
  tracker_python="$HDM_PYTHON"
elif [ -x .venv/bin/python ]; then
  tracker_python="$PWD/.venv/bin/python"
elif [ -x "$HOME/hermes-sql/.venv/bin/python" ]; then
  tracker_python="$HOME/hermes-sql/.venv/bin/python"
else
  echo 'Python environment not found. Run: sh dashboard/setup-local.sh' >&2
  echo 'Or set HDM_PYTHON to your approved Python executable.' >&2
  exit 1
fi
if ! "$tracker_python" -c 'import pyodbc' >/dev/null 2>&1; then
  echo 'Cannot load pyodbc. Install dashboard/requirements.txt in the selected Python environment and the approved ODBC driver/driver manager.' >&2
  exit 1
fi
case "${1:-}" in
  --check)
    exec "$tracker_python" -c 'import os, sys, pyodbc
dsn = os.environ["HDM_DSN"]
present = dsn in pyodbc.dataSources()
print("Python and pyodbc: OK")
print("Configured DSN: " + ("found" if present else "not found; configure your own approved Kyuubi DSN"))
print("No HDM connection was opened. Sign-in and table access are checked when loading data.")
sys.exit(0 if present else 1)'
    ;;
  '') exec "$tracker_python" server.py ;;
  *) echo 'Usage: sh dashboard/run-local.sh [--check]' >&2; exit 2 ;;
esac

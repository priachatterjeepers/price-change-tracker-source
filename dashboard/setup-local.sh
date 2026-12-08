#!/bin/sh
set -eu
cd "$(dirname "$0")"
tracker_bootstrap_python="${PYTHON:-python3}"
"$tracker_bootstrap_python" -c 'import sys; assert sys.version_info >= (3,10), "Python 3.10 or newer is required"'
if [ ! -x .venv/bin/python ]; then
  "$tracker_bootstrap_python" -m venv .venv
fi
.venv/bin/python -m pip install -r requirements.txt
printf '%s\n' 'Python dependencies installed in dashboard/.venv.' \
  'Install/configure your approved Kyuubi ODBC driver and your own HermesDB DSN separately.' \
  'From the repository root, run: sh dashboard/run-local.sh --check' \
  'Then: sh dashboard/run-local.sh'

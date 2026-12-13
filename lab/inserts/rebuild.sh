#!/bin/sh
# Optional full air-domain rebuild. Never write into the release engine.
set -eu
cd "$(dirname "$0")/../.."
if [ -x .venv/bin/python ]; then PY=.venv/bin/python; else PY=python3; fi
export VECLIB_MAXIMUM_THREADS=1 OPENBLAS_NUM_THREADS=1
mkdir -p build/inserts
case "$(uname -s)" in
  Darwin) set -- -dynamiclib ;;
  *) set -- -fPIC -shared ;;
esac
"${CXX:-c++}" -std=c++20 -ffp-contract=off -O3 "$@" -Ilib -Iengine/native \
  lab/inserts/field.cpp -o build/inserts/field.dylib
dest=build/inserts/rebuilt
set -- straight cup harmon
"$PY" lab/inserts/mesh.py --step "${STEP:-1.15}" --dir "$dest" "$@"
# Each isolated instance owns its entire field throughout the pulse.
for name in "$@"; do
  "$PY" lab/inserts/field.py "$dest" "$name"
done
"$PY" lab/inserts/scatter.py "$dest" "$@"
"$PY" lab/inserts/modes.py "$dest" "$@"
"$PY" lab/inserts/audit.py "$dest"

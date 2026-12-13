#!/bin/sh
# Reconstruct the display from the same grids and impulse solves as rebuild.sh.
set -eu
cd "$(dirname "$0")/../.."
if [ -x .venv/bin/python ]; then PY=.venv/bin/python; else PY=python3; fi
export VECLIB_MAXIMUM_THREADS=1 OPENBLAS_NUM_THREADS=1
case "$(uname -s)" in
  Darwin) set -- -dynamiclib ;;
  *) set -- -fPIC -shared ;;
esac
if [ ! -f build/inserts/rebuilt/harmon.waves.npz ]; then
    echo 'Run sh lab/inserts/rebuild.sh first.' >&2
    exit 1
fi
"${CXX:-c++}" -std=c++20 -ffp-contract=off -O3 "$@" -Ilib -Iengine/native \
  lab/inserts/observation.cpp -o build/inserts/observation.dylib
set -- straight cup harmon
"$PY" lab/inserts/observation.py "$@"
"$PY" lab/inserts/plane.py "$@"

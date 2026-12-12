#!/bin/sh
# Rebuild the meridian observations and compare the unchanged load.
set -eu
cd "$(dirname "$0")/../.."
if [ -x .venv/bin/python ]; then PY=.venv/bin/python; else PY=python3; fi
node vayu/tools/plane.mjs --grid
c++ -std=c++20 -O3 -ffp-contract=off -fPIC -shared -Iengine/native vayu/tools/survey.cpp -o build/vayu/plane/solver.dylib
"$PY" vayu/tools/survey.py
node vayu/tools/plane.mjs
"$PY" vayu/tools/modes.py "$@"

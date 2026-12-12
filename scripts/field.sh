#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p build
if [ -x .venv/bin/python ]; then PY=.venv/bin/python; else PY=python3; fi
"$PY" -m ziglang cc -target wasm32-wasi -std=c++20 -ffp-contract=off -O3 -fno-exceptions -fno-rtti -mexec-model=reactor -Wl,--strip-all lib/Exterior.cpp -o build/exterior.wasm

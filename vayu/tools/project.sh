#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
if [ -x .venv/bin/python ]; then PY=.venv/bin/python; else PY=python3; fi
"$PY" -m ziglang cc -target wasm32-freestanding -std=c17 -msimd128 -ffp-contract=off -O3 -nostdlib -Wl,--no-entry -Wl,--export-memory -Wl,--strip-all engine/native/map.c -o engine/native/map.wasm

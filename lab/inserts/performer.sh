#!/bin/sh
# Build the insert-capable variant in isolation. No release binaries change.
set -eu
cd "$(dirname "$0")/../.."
if [ -x .venv/bin/python ]; then PY=.venv/bin/python; else PY=python3; fi
mkdir -p build/inserts
"$PY" lab/inserts/pack.py "$@"
"$PY" -m ziglang cc -target wasm32-wasi -std=c++20 -msimd128 -ffp-contract=off \
  -O3 -fno-exceptions -fno-rtti -mexec-model=reactor -Wl,--strip-all \
  -Wl,-z,stack-size=3145728 -DSOTTO_RECITAL -DSOTTO_CAVITY -Ilib -Iengine/native -Ibuild/inserts \
  engine/native/observer.cpp -o build/inserts/performer.wasm

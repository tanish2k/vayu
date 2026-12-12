#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
if [ -x .venv/bin/python ]; then PY=.venv/bin/python; else PY=python3; fi
build(){
   out="$1"
   shift
   "$PY" -m ziglang cc -target wasm32-wasi -std=c++20 -msimd128 -ffp-contract=off -O3 -fno-exceptions -fno-rtti -mexec-model=reactor -Wl,--strip-all -Wl,-z,stack-size=3145728 "$@" -o "$out"
}
# Preserve the old motor tables for the independent reference builds.
node scripts/ports.mjs --check
mkdir -p build/vayu/lib
cp engine/native/Spun.inc engine/native/*Flow.inc engine/native/Drilling.inc engine/native/Passages.inc build/vayu/lib/
cp lib/*.h lib/*.inc lib/*.def lib/Bridge.cpp build/vayu/lib/
build build/vayu/recital.wasm -DSOTTO_RECITAL -Ibuild/vayu/lib engine/native/observer.cpp
# The film checks the original observer's SHA-256 against its capture.
cp engine/native/frozen/*.inc build/vayu/lib/
build build/vayu/observer.wasm -Ibuild/vayu/lib engine/native/observer.cpp
if [ "${1:-}" = compare ]; then
    build build/vayu/straight.wasm -DCOMPARE_STRAIGHT -Ibuild/vayu/lib engine/native/observer.cpp
    build build/vayu/control.wasm build/vayu/lib/Bridge.cpp
    cmp build/vayu/control.wasm data/voice.wasm
    cmp build/vayu/observer.wasm engine/native/observer.wasm
    echo 'Original Sotto and film binaries unchanged.'
fi
if [ "${1:-}" = freeze ]; then
    cp build/vayu/observer.wasm engine/native/observer.wasm
    cp build/vayu/recital.wasm engine/native/recital.wasm
fi

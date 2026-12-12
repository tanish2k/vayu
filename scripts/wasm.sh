#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p build
if [ -x .venv/bin/python ]; then PY=.venv/bin/python; else PY=python3; fi
"$PY" -m ziglang cc -target wasm32-wasi -std=c++20 -msimd128 -ffp-contract=off -O3 -fno-exceptions -fno-rtti -mexec-model=reactor -Wl,--strip-all -Wl,-z,stack-size=3145728 lib/Bridge.cpp -o build/voice.wasm
node -e 'const m=new WebAssembly.Module(require("fs").readFileSync("build/voice.wasm"));const im=WebAssembly.Module.imports(m);if(im.length)throw Error(JSON.stringify(im));console.log("Self-contained WASM",WebAssembly.Module.exports(m).map(x=>x.name).join(", "));'

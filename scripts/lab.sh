#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p build lab/cache
if [ "$#" -eq 0 ]; then set -- session probe fit field bow room launch change wood airways inspire surface limits hand assay increments; fi
if [ "$(uname -s)" = Darwin ]; then link="-dynamiclib"; else link="-shared -fPIC"; fi
for part; do
    "${CXX:-clang++}" -O3 -std=c++20 -fno-fast-math -ffp-contract=off $link lab/"$part".cpp -o build/"$part"".$$.dylib"
    mv build/"$part"".$$.dylib" build/"$part".dylib
done

#!/bin/sh
# Build a private listening room from gestures and locally cached references.
# Only the explicit --fetch and --demo flags contact external services.
set -eu
cd "$(dirname "$0")/../.."
if [ -x .venv/bin/python ]; then PY=.venv/bin/python; else PY=python3; fi
export PYTHONPATH="lab${PYTHONPATH:+:$PYTHONPATH}" VECLIB_MAXIMUM_THREADS=1 OPENBLAS_NUM_THREADS=1
render=yes
for flag in "$@"; do
    case "$flag" in
        --fetch) "$PY" lab/breath/sources.py ;;
        --demo) "$PY" lab/breath/demo.py --stream ;;
        --reuse) render=no ;;
        *) echo "Unknown option $flag" >&2; exit 2 ;;
    esac
done
if [ ! -e lab/cache/novib.pp.C4B4.aiff ] || [ ! -d lab/cache/versilian ] || [ ! -d lab/cache/Brass/Trumpet_C/ordinario ] ||
   [ ! -f lab/cache/Cup_mute_trumpet_demo.ogg ] || [ ! -f lab/cache/Straight_mute_trumpet_demo.ogg ] ||
   [ ! -f lab/cache/Harmon_no_stem_trumpet_demo.ogg ]; then
    echo 'Missing recordings. Use npm run breath:listen -- --fetch to retrieve the libraries.' >&2
    exit 1
fi
sh lab/inserts/performer.sh
node vayu/tools/lab.mjs sound
batch() {
    pids=''
    for k in 0 1 2 3; do
        node lab/breath/render.mjs "$1" "$k" 4 &
        pids="$pids $!"
    done
    result=0
    for id in $pids; do wait "$id" || result=1; done
    return "$result"
}
if [ "$render" = yes ]; then
    batch validation
    batch mutes
    "$PY" lab/breath/bench.py
    batch build/breath/bench/align.json
    "$PY" lab/breath/bench.py --refine
    batch build/breath/bench/align.json
    "$PY" lab/breath/metrics.py
fi
"$PY" lab/breath/results.py
node lab/breath/replicas.mjs
"$PY" lab/breath/listening.py
node scripts/vayu.mjs --all --breath

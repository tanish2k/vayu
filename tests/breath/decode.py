"""Check what reaches the browser player. Input is two mono float buffers.

The online reference goes straight from the test browser to this process.
There are no audio files for the stream. Only the console measurements remain.
"""
from pathlib import Path
import json
import sys
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'lab' / 'breath'))
from demo import FS, WINDOWS, TARGET, METER, signature

note = int(sys.argv[1])
anchor, end = WINDOWS[note]
count = round(FS * (end - anchor))
pair = np.frombuffer(sys.stdin.buffer.read(), dtype='<f4').reshape(2, count)
expected = json.loads(Path('build/breath/bench/studies.json').read_text())[f'echo-{note}']
for role, sound in zip(('source', 'vayu'), pair):
    x = sound.astype(float)
    loudness = METER.integrated_loudness(x)
    actual = signature(x, note)
    print(note, role, f"{loudness:.4f} LUFS", actual['cents'], 'cents', actual['centroid'], 'Hz')
    # Allow modest numerical differences between browser decoders.
    if not (np.isfinite(x).all() and np.max(np.abs(x)) < .92
            and abs(loudness - TARGET) < .1
            and abs(actual['cents'] - expected[role]['cents']) < .5
            and abs(actual['centroid'] - expected[role]['centroid']) < 5):
        raise ValueError(f'Check the current demo, alignment and calibration at {anchor} s')

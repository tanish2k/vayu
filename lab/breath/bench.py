"""Signal path shared by the quantitative and listening tests.

The renderer is separate. The only values passed back from the analysis to
the score generator are note number and hold duration, in seconds.
"""
from functools import lru_cache
import json
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.ndimage import gaussian_filter1d
from scipy.signal import butter, resample_poly, sosfilt

from measure import notes
from sources import CACHE, SOL, VS, IOWA

ROOT = Path('build/breath/bench')
FS = 48000
SEEDS = (32748, 213027, 84043)
OPEN = {'iowa': (58, 60, 62, 65, 67, 70, 74, 77), 'sol': (55, 59, 63, 64, 68, 69, 71, 75)}
MUTED = {'straight': (58, 62, 67, 74), 'harmon': (60, 68, 70, 77)}
FILTER = butter(2, 45, fs=FS, btype='highpass', output='sos')


def midi(pitch):
    return 12 * (int(pitch[-1]) + 1) + 'C D EF G A B'.index(pitch[0]) + ('#' in pitch)


def library(source):
    if source == 'sol':
        return {midi(p.name.split('-')[2]): p for p in SOL.glob('TpC-ord-*-pp-*.wav')}
    if source == 'iowa':
        return {i: CACHE / f'novib.pp.{name}.aiff' for name in IOWA
                for i in range(midi(name[:2]), midi(name[-2:]) + 1)}
    # The VSCO file labels use C3 for MIDI 60, one octave below our convention.
    return {midi(p.name.split('_')[3]) + 12: p for p in VS.glob(f'*_{source}M-sus_*_v1_rr1.wav')}


@lru_cache(5)
def recording(file):
    y, rate = sf.read(file, always_2d=True, dtype='float64')
    divisor = np.gcd(rate, FS)
    return sosfilt(FILTER, resample_poly(y.mean(axis=1), FS // divisor, rate // divisor))


@lru_cache(3)
def intervals(path):
    return notes(recording(path), FS, split=-33)


def reference(source, n):
    file = library(source)[n]
    y = recording(file)
    if source == 'iowa':
        start = midi(file.name.split('.')[2][:2])
        takes = intervals(file)
        if len(takes) != (8 if start == 52 else 12):
            raise ValueError(f'Unexpected Iowa segmentation {file}')
        a, b = takes[n - start]
        y = y[max(0, round((a - .21)*FS)):round((b + .35)*FS)]
    return y


def model(group, n):
    return sosfilt(FILTER, np.fromfile(ROOT / group / f'{n}.f32', dtype='<f4').astype(float))


def envelope(y):
    """One power measurement per millisecond, relative to the central half."""
    block = y[:len(y)//48*48].reshape(-1, 48)
    rms = 10 * np.log10(np.maximum(1e-16, gaussian_filter1d((block * block).mean(1), 4)))
    a, b = np.flatnonzero(rms > np.percentile(rms, 85) - 5.1)[[0, -1]]
    return rms - np.median(rms[(3*a+b)//4:(a+3*b)//4])


def edges(y):
    level = envelope(y)
    start, stop = np.flatnonzero(level >= -24)[[0, -1]]
    a, b = np.flatnonzero(level >= -3)[[0, -1]]
    return tuple(map(int, (start, stop+1, a-start, stop-b)))


def jobs(second=False):
    # Match the sounded lengths by letting the player release earlier or later.
    # Never pad the body, resample the pitch or alter the envelope of a note.
    path = ROOT / 'align.json'
    prev = {(row['note'], row['folder']): row for row in json.loads(path.read_text())} if second else {}
    output = []
    for n in OPEN['iowa']:
        a, b, *_ = edges(reference('iowa', n))
        for group in ('before', 'after'):
            folder = 'matched-' + group
            job = prev.get((n, folder), dict(note=n, control=group == 'before', hold=4.06, folder=folder))
            c, d, *_ = edges(model(folder if second else f'{group}-{SEEDS[0]}', n))
            delta = (b-a) - (d-c)
            job['hold'] = round(job['hold'] + delta/1000, 4)
            output.append(job)
    path.write_text(json.dumps(output, indent=2) + '\n')


if __name__ == '__main__':
    import sys
    jobs('--refine' in sys.argv)

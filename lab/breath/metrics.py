"""Independent, centre-of-note measurements for the paired experiment.

Follows lab/texture.py and lab/modulation.py, without loading a second
native synthesizer or needing its calibration directory.
"""
from concurrent.futures import ThreadPoolExecutor
import json
import numpy as np
from scipy.ndimage import gaussian_filter1d

from bench import FS, ROOT, SEEDS, library, model, reference, edges
from measure import db, pitch, spectrum


def centre_pitch(y):
    # Estimate pitch from waveform peaks, without using the expected pitch.
    a, b, *_ = edges(y)
    body = y[48*round(.82*a+.18*b):48*round(.19*a+.81*b)]
    frames = np.lib.stride_tricks.sliding_window_view(body, round(.086*FS))[::round(.049*FS)]
    freq = np.array([pitch(*spectrum(frame, FS)) for frame in frames])
    return float(np.median(freq[freq > 120]))


def follow(y, f0):
    # Phase and power of the first 16 partials (up to 8.9 kHz) every 2 ms.
    half = round(2*FS/f0)
    hop = 96
    order = np.arange(1, 1+min(16, int(8900/f0)))
    w = np.hanning(2*half+1)
    w /= w.sum()
    basis = np.exp(-2j*np.pi*f0/FS * np.outer(order, np.arange(-half, half+1)))
    block = np.lib.stride_tricks.sliding_window_view(np.pad(y, (half, half)), len(w))[::hop]
    z = np.ascontiguousarray(block) @ (2*w*basis).T
    power = np.abs(z)**2
    rotation = 2*np.pi*hop/FS*order
    shift = np.angle(z[1:]*z[:-1].conj()*np.exp(-1j*f0*rotation))/rotation
    weights = np.sqrt(power[1:]*power[:-1])/order**.45 * np.exp(-.5*(shift/(.048*f0))**2)
    f = f0 + (shift*weights).sum(1) / np.maximum(1e-18, weights.sum(1))
    f = np.r_[f, f[-1]]
    centroid = f*(power@order) / np.maximum(1e-16, power.sum(axis=1))
    return db(np.sqrt(block**2 @ w)), f, centroid, db(np.abs(z))


def analyse(y, n):
    f0 = centre_pitch(y)
    target = 440*2**((n-69)/12)
    if not np.isfinite(f0) or abs(f0/target-1) > .058:
        raise ValueError(f'Pitch {f0:g} is outside the intended slot for MIDI {n}')
    level, freq, centre, partials = follow(y, f0)
    a, b = np.flatnonzero(gaussian_filter1d(level, 6) > np.percentile(level, 85)-5.1)[[0, -1]]
    pad = min(531, round(.36*(b-a)))
    mid = (a+b)//2
    core = slice(mid-pad, mid+pad)
    cents = 1200*np.log2(freq[core]/f0)
    x = np.array([cents, level[core], db(centre[core])])
    slow = gaussian_filter1d(x, 28, axis=1)
    fast = gaussian_filter1d(x, 7, axis=1)
    harmonic = partials[core, 1:6] - partials[core, :1]
    start, stop, attack, release = edges(y)
    return dict(cents=1200*np.log2(f0/target), level=np.median(level[core]),
                attack=attack, release=release, duration=stop-start,
                slowPitch=slow[0].std(), slowLevel=slow[1].std(), slowColour=slow[2].std(),
                midPitch=(fast[0]-slow[0]).std(), midLevel=(fast[1]-slow[1]).std(),
                coupling=np.corrcoef(fast)[0, 1], span=np.ptp(np.percentile(cents, [5, 95])),
                centroid=np.median(centre[core]), **{f'h{j+2}':v for j,v in enumerate(np.median(harmonic, axis=0))})


def run(job):
    source, n, real = job
    y = reference(source, n) if real else model(source, n)
    metrics = analyse(y, n)
    return {'group': ('real-' if real else '')+source, 'note': n,
            **{k: round(float(v), 4) for k, v in metrics.items()}}


def report():
    jobs = []
    for source in ('iowa', 'sol', 'straight', 'harmon'):
        # The file labelled TinySOL A3 pp measures 234.19 Hz (+108 cents).
        jobs += [(source, n, True) for n in sorted(library(source))
                 if 52 <= n <= 82 and (source, n) != ('sol', 57)]
    for group in [f'{variant}-{seed}' for seed in SEEDS for variant in ('before', 'after')] + ['straight', 'cup', 'harmon']:
        jobs += [(group, int(p.stem), False) for p in sorted((ROOT / group).glob('*.f32'))]
    with ThreadPoolExecutor(2) as workers:
        rows = list(workers.map(run, jobs))
    if len(rows) != 31+28+16+186+39:
        raise ValueError('Incomplete sweep')
    stats = {}
    for name in dict.fromkeys(r['group'] for r in rows):
        part = [r for r in rows if r['group'] == name]
        summary = {k: round(float(np.median([r[k] for r in part])), 4) for k in rows[0] if k not in ('group', 'note')}
        summary['n'] = len(part)
        stats[name] = summary
        print(name, len(part), *(summary[k] for k in ('attack','release','slowPitch','slowLevel','slowColour','centroid','h2','h3')), flush=True)
    for name, data in [('results', rows), ('medians', stats)]:
        (ROOT / (name+'.json')).write_text(json.dumps(data, indent=1, allow_nan=False)+'\n')


if __name__ == '__main__':
    report()

"""Measure Ovinus Real's three rising-fourth exercises against VĀYU.

Same player and same seven pitches on B-flat trumpet. Each score makes
one continuous traversal of the instrument. Use the interior of the
notes, with apertures wide enough to resolve even the F3 fundamental.
No order or amplitude from a recording is passed into the bore.
"""
import json
from pathlib import Path
import numpy as np
from scipy.signal import sosfilt
from bench import FS, FILTER, ROOT, recording
from demo import fade
from sources import CACHE, FOURTHS

SETTINGS = json.loads(Path('vayu/performance/fourths.json').read_text())


def interior(y, hz, start):
    """74 ms Hann windows every 25 ms across the body of a short note.
    Estimate spacing from the first five partials, including cases where
    the second or third dominates. Reject a note lacking harmonic support.
    """
    times = start + np.arange(8)*.025 + .12
    win = np.hanning(3552)
    frames = np.lib.stride_tricks.sliding_window_view(y, len(win))[np.rint(times*FS).astype(int)-len(win)//2]
    fft = 8192
    power = abs(np.fft.rfft(frames*win, n=fft))**2 * (2/(fft*np.sum(win*win)))
    freq = np.fft.rfftfreq(fft, d=1/FS)

    def partial(k):
        search = np.nonzero(abs(freq-hz*k) < min(.047*hz*k, .41*hz))[0]
        peaks = search[power[:,search].argmax(axis=1)]
        near = np.take_along_axis(power, peaks[:,None]+[-1,0,1], axis=1)
        a, b, c = np.log(near.T+1e-24)
        df = np.clip(.5*(a-c)/(a-2*b+c+1e-16), -.5, .5)
        return (peaks+df)*FS/fft/k, np.exp(b)

    f, p = np.array([partial(k) for k in range(1, 6)]).transpose(1, 2, 0)
    fund = (f*p).sum(axis=1)/np.maximum(p.sum(axis=1), 1e-18)
    order = np.maximum(1, np.rint(freq[None,:]/fund[:,None]))
    hit = (np.abs(order*fund[:,None]-freq)<28) & (freq<7800)
    centre = (power*hit@freq)/np.maximum(1e-18, (power*hit).sum(axis=1))
    cents = 1200*np.log2(fund/hz)
    fraction = np.sum(power*hit,axis=1)/np.maximum(1e-18,power.sum(axis=1))
    if np.median(fraction)<.78 or abs(np.median(cents))>80 or np.std(cents)>31:
        raise ValueError(f'Check pitch and harmonic support at {start:g} seconds')
    return dict(cents=round(float(np.median(cents)),2), centroid=round(float(np.median(centre)),1))


def line(y, times):
    notes = [interior(y, 440*2**((53+5*j-69)/12), t) for j, t in enumerate(times[:-1])]
    return dict(notes=notes)


def build(encode):
    studies = []
    for mute, (url, _) in FOURTHS.items():
        spec = SETTINGS[mute]
        times = spec['times']
        count = round(spec['seconds']*FS)
        name = Path(url).name
        key = 'fourths-' + mute
        human = recording(CACHE / name)[:count]
        full = np.fromfile(ROOT / f'{key}.f32', '<f4').astype(float)
        offset = round(.8*FS)
        other = sosfilt(FILTER, full)[offset:offset+count]
        if len(human) != count or len(other) != count:
            raise ValueError('Incomplete interval exercise')
        takes = [encode(fade(x, 8, 20), stats=line(x, times)) for x in (human, other)]
        rows = [t['notes'] for t in takes]
        error = [np.median([abs(a[j]-b[j]) for a,b in zip(*rows)]) for j in ('cents','centroid')]
        print(mute, '• median absolute difference in cents and Hz', *np.round(error,2))
        studies.append(dict(source='fourths', mute=mute, times=times, file=name,
                            score=key, gestures=(ROOT/f'{key}.json').read_text(), takes=takes))
    return studies

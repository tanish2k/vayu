"""Measure two gestures in the public Audio Modeling mix.

The optional --stream command reads PCM from ffmpeg in memory. Only
measurements, timing and a loudness calibration go into the listening room.
No recording of this demo is saved, embedded or used to make a sound.
"""
from pathlib import Path
import json
import subprocess
import sys
import numpy as np
from scipy.signal import resample_poly
import pyloudnorm as pyln

STREAM = 'https://api.audius.co/v1/tracks/zyNYagO/stream?app_name=VayuReference'
WINDOWS = {71: (.456, 1.680), 76: (207.425, 208.825)}
FS = 48000
PATH = Path(__file__).with_name('demo.json')
METER = pyln.Meter(FS)
TARGET = -24


def fade(y, start, end):
    out = y.copy()
    for buffer, ms in ((out, start), (out[::-1], end)):
        n = round(FS*ms/1000)
        buffer[:n] *= .5 - .5*np.cos(np.pi*np.arange(n)/(n-1))
    return out


def level(y):
    gain = 10**((TARGET - METER.integrated_loudness(y))/20)
    if not np.isfinite(gain) or gain*np.max(np.abs(y)) > .9:
        raise ValueError('Insufficient headroom')
    return gain


def signature(y, n, sustained=False):
    """70 ms Hann windows, 10 ms hop. Track within 4.5% of concert pitch.
    The spectral centre uses only energy within 26 Hz of each partial.
    This is a measure of a pitched component in the mix, not a source separator.
    """
    hz = 440*2**((n-69)/12)
    samples = resample_poly(y, 1, 2)
    size, fft, rate = 1680, 8192, FS//2
    win = np.hanning(size)
    f = np.fft.rfftfreq(fft, 1/rate)
    block = np.lib.stride_tricks.sliding_window_view(samples, size)[::240]
    power = np.abs(np.fft.rfft(block*win, n=fft))**2 * 2/(fft*np.sum(win*win))
    mask = (f > .955*hz) & (f < 1.045*hz)
    peak = np.argmax(power[:, mask], axis=1) + np.argmax(mask)
    values = np.take_along_axis(power, peak[:, None]+np.array([-1, 0, 1]), axis=1)
    a, b, c = np.log(values.T+1e-24)
    offset = np.clip(.5*(a-c)/(a-2*b+c+1e-16), -.5, .5)
    fundamental = (peak+offset)*rate/fft
    k = np.maximum(1, np.round(f[None, :]/fundamental[:, None]))
    hit = (np.abs(f[None, :]-fundamental[:, None]*k)<26) & (f<7800)
    energy = (power*hit).sum(1)
    fraction = energy/np.maximum(power[:, f<7800].sum(1), 1e-14)
    db = 10*np.log10(energy+1e-16)
    centroid = (power*hit@f)/np.maximum(energy, 1e-14)
    partials = np.array([10*np.log10((power*hit*(k==j)).sum(1)+1e-16) for j in range(1, 7)])
    t = np.arange(len(block))*.01+.035
    core = (t > .2) & (t < len(samples)/rate-.13)
    if sustained:
        core = np.abs(t-len(y)/FS*.5) <= 1
    pitch = 1200*np.log2(fundamental/hz)
    # Coarse descriptive curves for the on-screen cursor. Blank out pitch
    # where the fundamental cannot be followed with confidence.
    relative = db-np.median(db[core])
    step = 3 if not sustained else 5
    contour = []
    for j in range(0, len(t), step):
        span = slice(j, j+step)
        loudness = float(np.median(relative[span]))
        ok = loudness > -23 and np.median(fraction[span]) > .53
        contour.append([int(round(1000*np.mean(t[span]))),
                        round(float(np.median(pitch[span])), 1) if ok else None,
                        round(max(-32., loudness), 1)])
    positions = [round(float(v), 2) for v in np.median((partials[1:]-partials[0])[:, core], axis=1)]
    return dict(cents=round(float(np.median(pitch[core])), 2), spread=round(float(pitch[core].std()), 2),
                centroid=round(float(np.median(centroid[core])), 1),
                partials=positions, fraction=round(float(np.median(fraction[core])), 3),
                rise=round(1000*t[np.argmax(db>=np.median(db[core])-3)]),
                levelSD=round(float(db[core].std()), 2), contour=contour)


def measure_stream():
    process = subprocess.run(['ffmpeg','-v','error','-nostdin','-i',STREAM,'-f','f32le',
                              '-acodec','pcm_f32le','-ac','2','-ar',str(FS),'-'],
                             stdout=subprocess.PIPE, check=True, timeout=120)
    raw = np.frombuffer(process.stdout, '<f4').reshape(-1, 2)
    if abs(len(raw)/FS-223.608) > .04:
        raise ValueError('Expected the 2025 version of Ostinato Largo')
    report = {}
    for n, (a, b) in WINDOWS.items():
        y = raw[round(a*FS):round(b*FS)].astype(float).mean(1)
        report[n] = dict(signature(y, n), start=a, end=b, gain=round(float(level(fade(y, 8, 20))), 7))
    for n, row in report.items():
        print(n, row['cents'], row['centroid'], len(row['contour']), 'time points')
    PATH.write_text(json.dumps(report, separators=(',', ':'))+'\n')


if __name__ == '__main__' and '--stream' in sys.argv:
    measure_stream()

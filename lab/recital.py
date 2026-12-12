"""Additional measurements for the two performances in VĀYU.

Run in the existing acoustic lab environment. The audio-only test holds
the observer and room constant. The paired test exercises the C++ motor
controller in isolation with the fitted controls used by lab/sense.py.
"""
import argparse
import json
from pathlib import Path
import numpy as np

def ballad():
    """Use the same middle-of-note window as the earlier solo study.

    Single instrument cup pitch and normalised stereo level at 20 ms
    intervals are a proxy for the published score-informed contours.
    """
    from weimar import contour
    prefix = Path('build/vayu/playlist/The-Light-Upstairs')
    t, hz, rms = np.loadtxt(prefix.with_suffix('.csv'), delimiter=',', skiprows=1).T
    score = json.loads(prefix.with_suffix('.sotto.json').read_text())
    events = [(sample / 48000, m['touch']) for sample, m in score['moves'] if 'touch' in m]
    rows = []
    for (a, key), (b, _) in zip(events, events[1:]):
        if key == 0 or not .435 <= b-a <= 5.5:
            continue
        sel = (t >= a) & (t < b)
        cents = 1200*np.log2(np.maximum(1, hz[sel])/440) + (69-key)*100
        level = 20*np.log10(np.maximum(1e-7, rms[sel]))
        result = contour(t[sel]-a, np.clip(cents, -200, 200), level-np.median(level), b-a)
        if result is not None:
            rows.append(result)
    print('Stable middle sections', len(rows))
    for k in ['spread_cents', 'rms_cents', 'rms_db', 'slope_db']:
        print(k, round(float(np.median([r[k] for r in rows])), 3))

def soft():
    import modulation as mod
    mod.line()
    for mode in ('fixed', 'inflected'):
        rows = []
        for n in range(52, 83):
            path = Path('build/vayu/soft') / f'{mode}-{n}.raw'
            y = np.fromfile(path, np.float32).astype(float)
            result = mod.spectral(y, n)
            if result is None:
                raise ValueError(f'Tone {mode} {n} did not pass the pitch screen')
            rows.append(result)
        group = {k: np.stack([r[k] for r in rows]) for k in rows[0]}
        print(mode, mod.row(group))

def slurs(workers, previous):
    import sense
    target = Path('build/vayu/slurs')
    target.mkdir(parents=True, exist_ok=True)
    sense.dest = target
    if previous:
        with np.load(previous) as source:
            tasks = source['tasks']
        name = 'repeat'
    else:
        tasks = np.array([task for n in range(52, 83)
                          for task in sense.cases(n, 32, 13788417, 'across')])
        name = 'independent'
    rows = sense.tests(tasks, name, workers=workers)
    sense.compare(rows, tasks)
    if (rows[:, -1, 0] < .5).any():
        raise SystemExit('Some transitions have not settled at 371 ms')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=['soft', 'slurs', 'ballad'])
    parser.add_argument('--workers', type=int, default=2)
    parser.add_argument('--previous', type=Path, help='repeat the tasks in a paired .npz run')
    args = parser.parse_args()
    if args.mode == 'ballad':
        ballad()
    elif args.mode == 'soft':
        soft()
    else:
        slurs(args.workers, args.previous)

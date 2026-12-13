"""Pack portable and on-demand editions of the same listening room.

Run locally after render.mjs. The listening page and optional sampler are
kept under build/breath/. No labels or levels vary with A/B order.
"""
import base64
import hashlib
import json
from pathlib import Path

import numpy as np
from scipy.signal import sosfilt
from bench import FILTER, OPEN, MUTED, ROOT, FS, SEEDS, reference, model, library, edges
from demo import signature, fade, level, METER, TARGET, WINDOWS, STREAM
import fourths
from sampler import sampler

HERE = Path(__file__).parent
OUT = ROOT.parent / 'listen'
AUDIO = []
LEVELS = []
TOLERANCE = 8  # ms, measured across the -24 dB boundaries


def encode(y, n=None, demo=False, stats=None, whole=False):
    if stats is None:
        stats = signature(y, n, sustained=not demo)
    if whole:
        start, end, attack, release = edges(y)
        stats.update(attack=attack, release=release, sounding=end-start)
    gain = level(y)
    data = np.rint(y*gain*32767).astype('<i2')
    check = data.astype(float)/32768
    loudness = METER.integrated_loudness(check)
    if abs(loudness-TARGET) > .01 or abs(check).max() >= .9:
        raise ValueError(f'Loudness or peak error on MIDI {n}')
    index = len(AUDIO)
    LEVELS.append((float(loudness), float(abs(check).max())))
    AUDIO.append(base64.b64encode(data.tobytes()).decode())
    return dict(index=index, samples=len(y), **stats)


def full(n, takes):
    bounds = [edges(take) for take in takes]
    durations = [b-a for a,b,*_ in bounds]
    if max(durations)-min(durations) > TOLERANCE:
        raise ValueError(f'Check release timing {n} {durations}')
    count = (max(durations)+160+240)*48
    result = []
    for take, (a, *_rest) in zip(takes, bounds):
        i = (a-160)*48
        if i<0 or i+count>len(take):
            raise ValueError(f'Insufficient lead or tail at {n}')
        result.append(fade(take[i:i+count], 8, 12))
    return result


def middle(y):
    start, end, *_ = edges(y)
    centre = (start+end)*24
    span = 1400*48
    if (end-start) < 3000:
        raise ValueError('Insufficient sustain')
    return fade(y[centre-span:centre+span], 35, 35)


def tracking(left, right):
    """Compare the plotted curves on their shared clock, with no time shift.

    Omit a point from both measures when either pitch is unreliable. The
    plotted level already uses the median of each note's body as its zero.
    """
    a, b = (np.asarray(t['contour'], dtype=float) for t in (left, right))
    if not np.array_equal(a[:, 0], b[:, 0]):
        raise ValueError('The two contours use different time points')
    valid = np.isfinite(a[:, 1]) & np.isfinite(b[:, 1])
    if not valid.any():
        raise ValueError('No shared pitched interval')
    gap = np.abs(a[valid, 1:] - b[valid, 1:])
    typical = np.median(gap, axis=0)
    upper = np.quantile(gap, .9, axis=0, method='inverted_cdf')

    def measure(i):
        return dict(median=round(float(typical[i]), 2), p90=round(float(upper[i]), 2))

    return dict(used=len(gap), total=len(a), step=int(a[1, 0] - a[0, 0]),
                cents=measure(0), dB=measure(1))


def pairs():
    cases = []
    for source, notes in {**OPEN, **MUTED}.items():
        for n in notes:
            file = library(source)[n]
            if source == 'iowa':
                clips = full(n, [reference(source, n), model('matched-after', n), model('matched-before', n)])
            elif source == 'sol':
                if not file.name.endswith('-pp-N-N.wav'):
                    raise ValueError('Only untransposed TinySOL takes in the listening test')
                clips = [middle(reference(source, n))] + [middle(model(f'{arm}-{SEEDS[0]}', n))
                                                          for arm in ('after', 'before')]
            else:
                clips = [middle(reference(source, n)), middle(model(source, n))]
            assert len(set(map(len, clips))) == 1
            cases.append(dict(source=source, note=n, file=file.name,
                              takes=[encode(y, n, whole=source=='iowa') for y in clips]))
    return cases


def comparisons(human):
    online = json.loads((HERE/'demo.json').read_text())
    studies = []
    for n, (a, b) in WINDOWS.items():
        data = online[str(n)]
        count = round((b-a)*FS)
        mark = f'echo-{n}'
        y = np.fromfile(ROOT / f'{mark}.f32', '<f4').astype(float)[FS//4:FS//4+count]
        assert len(y) == count and data['start']==a and data['end']==b
        synth = encode(fade(y, 8, 20), n, True)
        print(n, 'reference and model', [(t['cents'],t['centroid']) for t in (data, synth)])
        studies.append(dict(source='demo', note=n, takes=[dict(samples=count, **data), synth],
                            score=mark, gestures=(ROOT/f'{mark}.json').read_text()))
    # Reuse the exact same blind-test reference. Its tailor-made counterpart
    # is available only in the labelled comparison.
    n = 65
    y = sosfilt(FILTER, np.fromfile(ROOT/'echo-65.f32', '<f4').astype(float))
    real, fit = full(n, [reference('iowa', n), y])
    src = next(q for q in human if q['source']=='iowa' and q['note']==n)
    if src['takes'][0]['samples'] != len(real):
        raise ValueError('Mismatched F4 duration')
    studies.append(dict(source='study', note=n, file=src['file'],
                        takes=[src['takes'][0], encode(fit, n, whole=True)], score='echo-65',
                        gestures=(ROOT/'echo-65.json').read_text()))
    return studies


def font(name):
    return base64.b64encode((Path('node_modules')/name).read_bytes()).decode()


def page(template, data):
    payload = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', r'<\/')
    return template.replace('/*DATA*/', payload)


def hosted(template, data):
    # Bundle every local version of a note together. A, B, both, and the
    # two player settings all make the same request. The public demo
    # has no local bytes. Its bundle contains only our own simulation.
    root = Path('build/site/listen')
    (root/'a').mkdir(parents=True, exist_ok=True)
    clips, files, groups = {}, [], {}
    for item in data['pairs'] + data['examples']:
        # The Iowa F4 and its fitted study share the same reference.
        # Keep all four versions in one group, including the original.
        takes = [t for t in item['takes'] if 'index' in t]
        assert len(takes) == len(item['takes']) - int(item['source'] == 'demo')
        group = groups.setdefault(takes[0]['index'], {})
        for take in takes:
            group[take['index']] = take['samples']
    for group in groups.values():
        pcm, offsets = bytearray(), {}
        for index, samples in group.items():
            assert index not in clips
            raw = base64.b64decode(AUDIO[index], validate=True)
            assert len(raw) == 2*samples
            offsets[index] = len(pcm)
            pcm.extend(raw)
        digest = hashlib.sha256(pcm)
        name = 'pair-' + digest.hexdigest()[:16] + '.bin'
        integrity = 'sha256-' + base64.b64encode(digest.digest()).decode()
        (root/'a'/name).write_bytes(pcm)
        files.append(name)
        for index, offset in offsets.items():
            clips[index] = dict(url='/vayu/a/'+name, integrity=integrity, offset=offset)
    assert set(clips) == set(range(len(AUDIO)))
    html = page(template, dict(data, clips=clips)).replace('<!--PCM-->', '')
    html = html.replace('<!--WEB-->', '<link rel="canonical" href="https://www.playtime.sh/vayu/listen">')
    (root/'index.html').write_text(html)
    (root/'manifest.json').write_text(json.dumps(files, indent=2))
    print('Hosted listening room', len(html.encode()), 'bytes before playback,', len(files), 'groups')


def build():
    human = pairs()
    # Keep the same identifier while fitting new labelled examples.
    # Changing any blind item, placement in the source list, or PCM
    # changes it. No listener identifier or answer goes into the hash.
    key = hashlib.sha256()
    for item in human:
        key.update(f"{item['source']} {item['note']} ".encode('ascii'))
        for take in item['takes']:
            key.update(AUDIO[take['index']].encode('ascii'))
            key.update(b'\\n')
    examples = comparisons(human) + fourths.build(encode)
    for item in human + examples:
        if item['source'] != 'fourths':
            source, *others = item['takes']
            for other in others:
                other['tracking'] = tracking(source, other)
    # Small, reviewable measurements of the six fitted gestures. The large
    # browser documents, private answers and sound files stay out of git.
    fields = ('start','end','attack','release','sounding','cents','spread',
              'centroid','levelSD','fraction','partials','notes','tracking')
    studies = {item['score']: {label: {k: t[k] for k in fields if k in t}
                               for label, t in zip(('source','vayu'), item['takes'])}
               for item in examples}
    (ROOT/'studies.json').write_text(json.dumps(studies, indent=2)+'\n')
    data = dict(pairs=human, examples=examples, stream=STREAM, rate=FS, target=TARGET,
                stimuli=key.hexdigest(),
                results=json.loads((ROOT/'summary.json').read_text()))
    css = (HERE/'listen.css').read_text()
    css = css.replace('MANROPE_DATA', font('@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2'))
    css = css.replace('LATIN_EXT', font('@fontsource-variable/manrope/files/manrope-latin-ext-wght-normal.woff2'))
    css = css.replace('PLEX_DATA', font('@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2'))
    js = (HERE/'placements.mjs').read_text() + '\n' + (HERE/'listen.js').read_text()
    html = (HERE/'listen.html').read_text()
    audio = ''.join(f'<script type="application/octet-stream" id="pcm{i}">{s}</script>' for i,s in enumerate(AUDIO))
    html = html.replace('/*STYLES*/', css).replace('/*LOGIC*/', js)
    hosted(html, data)
    html = page(html, data).replace('<!--PCM-->', audio)
    OUT.mkdir(parents=True, exist_ok=True)
    sampler(OUT.parent, examples, AUDIO, FS)
    (OUT/'index.html').write_text(html)
    print(len(human),'pairs •',len(examples),'reconstructions •',len(AUDIO),'local clips')
    print('LUFS',np.round(np.min(LEVELS,axis=0)[0],4),'to',np.round(np.max(LEVELS,axis=0)[0],4),
          '• peak',np.round(max(p for _,p in LEVELS),3),'•',round(len(html)/1e6,1),'MB')


if __name__ == '__main__':
    build()

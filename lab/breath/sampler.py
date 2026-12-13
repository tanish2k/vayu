"""An optional 40 s listening copy with cue points and source credits.

Use the same eight PCM clips as the labelled listening room. The intervals
between the takes are digital silence. Keep remote references out of the
file, and preserve the licensing of the individual source excerpts.
"""
import base64
import struct
import wave


def chunk(label, data):
    return label + struct.pack('<I', len(data)) + data + b'\0' * (len(data) % 2)


def sampler(folder, examples, audio, rate):
    by_id = {item['score']: item for item in examples}
    pairs = [
        ('echo-65', 'F4', 0, 5.5),
        ('fourths-straight', 'Straight', 12, 16.5),
        ('fourths-cup', 'Cup', 21.5, 26),
        ('fourths-harmon', 'Stemless Harmon', 31.5, 35.75),
    ]
    clips = []
    for key, name, first, second in pairs:
        item = by_id[key]
        assert item['source'] in ('study', 'fourths')
        person = 'Aren Van Houzen' if key == 'echo-65' else 'Ovinus Real'
        for take, time, who in zip(item['takes'], [first, second], [person, 'VAYU']):
            clips.append((int(time*rate), name+' / '+who, base64.b64decode(audio[take['index']])))

    urls = ['https://commons.wikimedia.org/wiki/File:'+by_id[key]['file'] for key, *_ in pairs[1:]]
    notes = ('Real trumpet first, then a VAYU gesture render. F4 by Aren Van Houzen, University of Iowa '
             'Musical Instrument Samples, Lawrence Fritts, 2003. https://theremin.music.uiowa.edu/MISBbtrumpet.html '
             'Three mute exercises by Ovinus Real, 2020. The adapted excerpts remain under CC BY-SA 4.0. '
             'https://creativecommons.org/licenses/by-sa/4.0/ Sources include '+' '.join(urls)+
             ' Edits include trimming, mono at 48 kHz, a 45 Hz high-pass, fades and a loudness match to -24 LUFS.')
    info = chunk(b'INAM', b'VAYU / One breath / Four comparisons\0') + chunk(b'ICMT', notes.encode('ascii')+b'\0')
    fmt = struct.pack('<HHIIHH', 1, 1, rate, rate*2, 2, 16)
    pcm = bytearray(2*40*rate)
    cues = struct.pack('<I', len(clips))
    labels = b'adtl'
    last = 0
    for k, (at, name, data) in enumerate(clips, 1):
        assert at >= last and (at*2+len(data)) <= len(pcm)
        pcm[at*2:at*2+len(data)] = data
        last = at+len(data)//2
        cues += struct.pack('<II4sIII', k, at, b'data', 0, 0, at)
        labels += chunk(b'labl', struct.pack('<I', k) + name.encode('ascii') + b'\0')

    parts = [chunk(b'fmt ', fmt), chunk(b'cue ', cues), chunk(b'LIST', labels),
             chunk(b'LIST', b'INFO'+info), chunk(b'data', pcm)]
    path = folder/'Four-comparisons.wav'
    path.write_bytes(chunk(b'RIFF', b'WAVE'+b''.join(parts)))
    with wave.open(str(path), 'rb') as src:
        assert src.getparams()[:4] == (1, 2, rate, 40*rate)
        for at, _, data in clips:
            src.setpos(at)
            assert src.readframes(len(data)//2) == data
    print(path, '8 level-matched excerpts with cue points')

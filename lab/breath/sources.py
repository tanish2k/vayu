"""Fetch only the comparison sources. No network access on import.

Run from the repository root. TinySOL is a 1 GB source archive. Only the
pianissimo C trumpet files are kept. Verify the archive before extraction.
"""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import re
import shutil
import tarfile
from tempfile import TemporaryFile
from urllib.parse import quote
from urllib.request import urlopen

CACHE = Path('lab/cache')
SOL = CACHE / 'Brass/Trumpet_C/ordinario'
VS = CACHE / 'versilian'
IOWA = {
    'E3B3': 'dcb86b5606ee8035e865d45fcd1e555f3a00214c20aa012f12c22ae14816236e',
    'C4B4': '2047c04d92df0e8b27a3728307481d060e6a20ede6e0c7635571918238098a06',
    'C5B5': '142dfbeae26c4fcda7a79e3a553c8fd12c390d68f0021a553a257459f33d4f87',
}
SHA = '440300901dfe9275fd84e0b7763af1f8443ae62e'
REPO = 'sgossner/VSCO-2-CE'
SOL_URL = 'https://zenodo.org/records/3685367/files/TinySOL.tar.gz?download=1'
# Ovinus Real, Wikimedia Commons, CC BY-SA 4.0. Use the opening
# interval exercise only, stopping before the improvised phrase.
FOURTHS = {
    'straight': ('8/86/Straight_mute_trumpet_demo.ogg', '8c2d28f5922f542e1131045dbcec42d131b6f974678f084afd85ba2c8680d2ab'),
    'cup': ('0/05/Cup_mute_trumpet_demo.ogg', 'a08c804c9c62f7c21385acb2de8c9100f6038d8750104c27e015ececf0b5c0f0'),
    'harmon': ('e/e3/Harmon_no_stem_trumpet_demo.ogg', '77f7c7872878ed8c86a8cf94e9256ce916dddca9559500d69d7a82cb86955b06')
}


def fourths():
    for path, digest in FOURTHS.values():
        dest = CACHE / Path(path).name
        if not dest.exists():
            with urlopen('https://upload.wikimedia.org/wikipedia/commons/' + path, timeout=60) as f:
                data = f.read()
        else:
            data = dest.read_bytes()
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError(f'Unexpected recording {dest}')
        if not dest.exists():
            dest.write_bytes(data)
    print('Wikimedia Commons • 3 verified mute demonstrations')


def iowa():
    url = 'https://theremin.music.uiowa.edu/sound%20files/MIS/Brass/Bbtrumpet/Trumpet.'
    for name, digest in IOWA.items():
        dest = CACHE / f'novib.pp.{name}.aiff'
        if not dest.exists():
            with urlopen(url + dest.name, timeout=90) as f:
                data = f.read()
        else:
            data = dest.read_bytes()
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError(f'Unexpected recording {dest}')
        if not dest.exists():
            dest.write_bytes(data)
    print('Iowa • 3 verified chromatic scales')


def tinysol():
    SOL.mkdir(parents=True, exist_ok=True)
    if len(list(SOL.glob('TpC-ord-*-pp-*.wav'))) == 33:
        print('TinySOL • using 33 cached notes')
        return
    print('TinySOL • downloading the archive once (1.03 GB)', flush=True)
    with TemporaryFile() as archive:
        with urlopen(SOL_URL, timeout=120) as src:
            shutil.copyfileobj(src, archive, 1024**2)
        archive.seek(0)
        if hashlib.file_digest(archive, 'md5').hexdigest() != '36030a7fe389da86c3419e5ee48e3b7f':
            raise ValueError('Unexpected TinySOL archive')
        archive.seek(0)
        with tarfile.open(fileobj=archive, mode='r|gz') as files:
            for entry in files:
                name = Path(entry.name).name
                if entry.isfile() and re.fullmatch(r'TpC-ord-[A-G]#?\d-pp-N-[A-Za-z0-9_]+\.wav', name):
                    (SOL / name).write_bytes(files.extractfile(entry).read())
    if len(list(SOL.glob('TpC-ord-*-pp-*.wav'))) != 33:
        raise ValueError('Incomplete set of C trumpet reference notes')


def versilian():
    VS.mkdir(parents=True, exist_ok=True)
    index = CACHE / 'vsco-index.json'
    if not index.exists():
        with urlopen(f'https://api.github.com/repos/{REPO}/git/trees/{SHA}?recursive=1', timeout=60) as f:
            index.write_bytes(f.read())
    tree = json.loads(index.read_text())
    if tree['sha'] != SHA or tree.get('truncated'):
        raise ValueError('Unexpected VSCO tree')

    def fetch(entry):
        src = entry['path']
        if not re.fullmatch(r'Brass/Trumpet/(?:straightM|harmonM)-sus/.+_v1_rr1\.wav', src):
            return 0
        dest = VS / Path(src).name
        if not dest.exists():
            url = f'https://raw.githubusercontent.com/{REPO}/{SHA}/' + quote(src)
            with urlopen(url, timeout=90) as f:
                audio = f.read()
        else:
            audio = dest.read_bytes()
        blob = b'blob ' + str(len(audio)).encode() + b'\0' + audio
        if hashlib.sha1(blob).hexdigest() != entry['sha']:
            raise ValueError(f'Unexpected WAV {dest}')
        if not dest.exists():
            dest.write_bytes(audio)
        return 1

    with ThreadPoolExecutor(4) as workers:
        count = sum(workers.map(fetch, tree['tree']))
    if count != 16:
        raise ValueError(f'Expected 16 VSCO mute recordings, got {count}')
    print('VSCO • 16 verified mute recordings')


if __name__ == '__main__':
    CACHE.mkdir(parents=True, exist_ok=True)
    iowa()
    versilian()
    fourths()
    tinysol()

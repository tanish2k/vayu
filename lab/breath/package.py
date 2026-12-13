"""Make the local, portable edition from a fixed list of generated files.

No cache, listener answers, raw recordings or remote streams are copied.
"""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo
import os

ROOT = Path('build/breath')
FILES = {
    'Read me.txt': Path('lab/breath/portable.txt'),
    'Vayu.html': ROOT/'Vayu.html',
    'listen/index.html': ROOT/'listen/index.html',
    'Four-comparisons.wav': ROOT/'Four-comparisons.wav',
}
for package in ('@fontsource-variable/manrope', '@fontsource/ibm-plex-mono',
                'three', 'three-mesh-bvh', 'delaunator', 'robust-predicates'):
    FILES['Licences/'+Path(package).name+'.txt'] = Path('node_modules')/package/'LICENSE'


def package_room():
    if not all(p.is_file() for p in FILES.values()):
        raise SystemExit('Build the listening room with npm run breath:listen first.')
    if b'listen/index.html' not in FILES['Vayu.html'].read_bytes():
        raise SystemExit('Rebuild the stage after generating the listening room.')
    archive = ROOT/'Vayu-One-Breath.zip'
    temp = archive.with_suffix('.zip.tmp')
    with ZipFile(temp,'w') as output:
        for name, path in FILES.items():
            entry = ZipInfo('Vayu-One-Breath/'+name)
            entry.external_attr = 0o100644 << 16
            output.writestr(entry, path.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=6)
    with ZipFile(temp) as check:
        if check.testzip() is not None or len(check.namelist()) != len(FILES):
            raise ValueError('Package verification failed')
    os.replace(temp, archive)
    print(archive, round(archive.stat().st_size/1e6,2), 'MB')


if __name__ == '__main__':
    package_room()

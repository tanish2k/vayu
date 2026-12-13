"""Verify the staged site against the offline edition without playing audio."""
from base64 import b64decode, b64encode
from hashlib import sha256
import json
from pathlib import Path
import re
from zipfile import ZipFile

ROOT = Path('build/publish/vayu')


def metadata(page):
    return json.JSONDecoder().raw_decode(page.split('const data=', 1)[1])[0]


def verify():
    with ZipFile(ROOT/'Vayu-One-Breath.zip') as archive:
        assert archive.testzip() is None
        for name in ('Vayu.html', 'Four-comparisons.wav', 'listen/index.html'):
            assert archive.read('Vayu-One-Breath/'+name) == Path('build/breath', name).read_bytes()
        offline = archive.read('Vayu-One-Breath/listen/index.html').decode()
        assert archive.read('Vayu-One-Breath/Four-comparisons.wav') == (ROOT/'Four-comparisons.wav').read_bytes()

    public = metadata((ROOT/'listen.html').read_text())
    entries = public.pop('clips')
    assert public == metadata(offline)
    local = [b64decode(clip, validate=True) for clip in re.findall(r'"pcm\d+">([^<]+)', offline)]
    assert len(local) == len(entries) == 73
    groups = {}
    for index, samples in enumerate(local):
        item = entries[str(index)]
        assert re.fullmatch(r'/vayu/a/pair-[0-9a-f]{16}\.bin', item['url'])
        path = ROOT/item['url'].removeprefix('/vayu/')
        if path not in groups:
            groups[path] = path.read_bytes()
        blob = groups[path]
        assert item['integrity'] == 'sha256-'+b64encode(sha256(blob).digest()).decode()
        start = item['offset']
        assert samples == blob[start:start+len(samples)]

    assert set(groups) == set((ROOT/'a').glob('pair-*.bin'))
    assert sum(map(len, local)) == sum(map(len, groups.values()))
    for item in public['pairs'] + public['examples']:
        takes = item['takes']
        if item['source'] == 'demo':
            assert 'index' not in takes[0]
        assert len({entries[str(t['index'])]['url'] for t in takes if 'index' in t}) == 1
    print(len(local), 'identical clips across both editions in', len(groups), 'on-demand files')


if __name__ == '__main__':
    verify()

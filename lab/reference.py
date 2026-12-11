"""Reproduce desk measurements from mono and stereo real-world recordings.
The input files never leave lab/cache. No spectral coefficients in the synth.
"""
import numpy as np,json,sys
from pathlib import Path
from measure import load,notes,analyze,row
from concurrent.futures import ThreadPoolExecutor
def hz_of(note):return 440*2**((note-69)/12)
def midinum(hz):return int(round(69+12*np.log2(hz/440)))
def analyze_file(path):
    y,s=load(path)
    tags=path.stem.split('.')
    intervals=notes(y,s,split=-33)
    res=[]
    for i,j in intervals:
        if j-i<.4:continue
        start=i+.24*(j-i);end=i+.69*(j-i)
        a=list(analyze(y[round(start*s):round(end*s)],s,.093,.071))
        if not a:continue
        v={k:np.median([r[k] for r in a],axis=0) for k in a[0]}
        n=midinum(v['f']);f=hz_of(n)
        v['sd']=np.std([1200*np.log2(r['f']/f) for r in a if abs(r['f']/f-1)<.05])
        v['note']=n;v['dynamic']=tags[1] if len(tags)>2 else path.stem.split('-')[3]
        v['h']=list(np.round(v['h'],3))
        v['file']=path.name;v['begin']=round(i,3);v['end']=round(j,3)
        del v['t']
        res.append(v)
    return res
def collect(paths,name):
    with ThreadPoolExecutor(6) as pool:measures=[v for block in pool.map(analyze_file,paths) for v in block]
    Path('lab/cache/'+name+'.json').write_text(json.dumps(measures,indent=1,default=float))
    print(name,len(measures))
    for v in measures:
        if v['note'] in (58,65,70,77,82):
            print(v['note'],v['dynamic'],round(v['f'],2),round(v['centroid']),round(v['sd'],2),np.round(v['h'][:10]).astype(int))
if __name__=='__main__':
    if 'sol' in sys.argv:collect(sorted(Path('lab/cache').rglob('TpC-ord-*.wav')),'sol')
    else:collect(sorted(Path('lab/cache').glob('novib.*.aiff')),'iowa')

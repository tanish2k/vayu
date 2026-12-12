"""Trace the edges of played trumpet notes. Report changes relative to sustain."""
import texture as tx
from velvet import *
from scipy.ndimage import gaussian_filter1d as smooth,median_filter as running
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
def metrics(y,n):
    f=hz_of(n)
    t,a,p,g,h=tx.trace(y.astype(float),f,True)
    level=smooth(a,3.)
    z=np.percentile(level,87)
    loud=np.flatnonzero(level>z-8)
    if len(loud)<132:return
    left,right=loud[[0,-1]]
    j=round(.219*(right-left))
    v=slice(left+j,right-j)
    pitch=1200*np.log2(smooth(running(p,4),2.)/f)
    ref=np.median(pitch[v])
    if abs(ref)>62 or np.percentile(abs(pitch[v]-ref),84)>41:return
    level-=np.median(level[v])
    pitch-=ref
    center=np.median(g[v])
    out={'steady':float(ref),'centroid':float(center),'sd_pitch':np.std(pitch[v]),'sd_level':np.std(level[v])}
    for tag,axis in [('attack',1),('release',-1)]:
        a=level[::axis]
        b=pitch[::axis]
        c=g[::axis]
        end=np.flatnonzero(a>-3.)
        if not len(end):continue
        e=end[0]
        def start(x):
            # Last crossing in the approach to the sustained sound.
            below=np.flatnonzero(a[:e]<x)
            return below[-1]+1 if len(below) else 0
        r=start(-20)
        if r<2:continue
        out[tag]=(e-r)*2.
        for thresh in [5,11,18]:
            q=start(-thresh);segment=slice(max(q-3,0),q+4)
            out[f'{tag}_{thresh}']=np.median(b[segment])
            out[f'{tag}_c_{thresh}']=np.median(c[segment])/center
        out[tag+'_max']=np.percentile(abs(b[r:e+1]),90)
    return out
def scan(name,st):
    files=tx.examples(name)
    def work(n):
        y=tx.reference(n,st,name)
        if y is None:return
        return metrics(y,n)
    with ThreadPoolExecutor(4) as pool:
        return [x for x in pool.map(work,range(52,83)) if x is not None]
def sim(path,notes):
    y,s=sf.read(path)
    assert s==fs
    return [r for i,n in enumerate(notes) if (r:=metrics(np.array_split(y.mean(1),len(notes))[i],n)) is not None]
def table(data):
    keys=sorted(set(k for z in data for k in z))
    return {k:np.percentile([z[k] for z in data if k in z],[10,50,90]).round(2).tolist() for k in keys}
def line(a):
    return np.array([a.get(k,[0,0])[1] for k in ['attack','release','attack_11','release_5','release_11','release_18',
        'release_max','release_c_11','sd_pitch','sd_level']])
if __name__=='__main__':
    out={}
    print('                a/r    att11  5c  11c  18c  relMax  center  pitchSD   levelSD')
    for name in ['iowa','sol','pilot']:
        for st in range(3):
            raw=sim(f'lab/cache/tryset{st}.wav',[52,58,62,65,70,77,82]) if name=='pilot' else scan(name,st)
            s=table(raw)
            print(name,st,len(raw),line(s).round(2),flush=True)
            out[name+str(st)]=s
    Path('build/ends.json').write_text(json.dumps(out,indent=2)+'\n')

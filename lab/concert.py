"""Book of motor settings for a single player and a B-flat trumpet.
Interpolation happens in the space of physical actions, including pressure
and lip frequency. The file contains no sound or time-varying measurements.
"""
from loudness import *
import prepare,begin,finish
from touch import live_render
from functools import lru_cache
config=dict(gain=.087,distance=.914,aim=19.5,room=.355,decay=.49,voiceOn=1.,sway=.59)
motion=[
    dict(motion=.392,vibrato=.042,air=1.019,shear=.675,eddy=.78),
    dict(motion=.424,vibrato=.028,air=.927,shear=.956,eddy=.868),
    dict(motion=.413,vibrato=.019,air=.958,shear=1.088,eddy=.92)]
repairs={(53,1):(55,12),(54,1):(56,10),(57,1):(57,12)}
def route(n):
    a=fit_path(n)
    for s in range(2):
        if (n,s) in repairs:
            k,r=repairs[n,s]
            a[s]=np.load(dest/f'test{n}-{s}-{k}-{r}.npz')['x']
    return a
def poseFor(n,s,corrected=True):
    p={**prepare.movement(n,s),**motion[s],**config}
    if corrected:
        for opening,model in enumerate([finish,begin]):
            f=dest/f'polish{n}-{s}-{opening}.npz'
            if f.is_file():p.update(model.movement(np.load(f)['x'][0]))
        if s==1 and n in (57,79):
            f=dest/f'fine{n}.npz'
            if f.exists():
                z=np.load(f)
                for name,offset in zip(z['keys'],z['delta']*z['x'][0]):p[name]+=offset
    return p
@lru_cache(maxsize=64)
def ready(n):
    poses=[poseFor(n,s) for s in range(3)]
    return table(poses),np.array([p['flex'] for p in poses]),route(n)
@lru_cache(maxsize=32)
def entry(n):
    # A denser gesture path where two high registers compete.
    if n not in (81,):return
    f=dest/f'b{n}.npy'
    if not f.is_file():return
    a=np.load(f)
    return PchipInterpolator(np.linspace(0.,2.,len(a)),a,axis=0)
def curve(n,d,effort=1.,**kw):
    base,flexes,x=ready(n)
    d,effort=np.broadcast_arrays(np.atleast_1d(d).astype(float),np.atleast_1d(effort))
    d=np.clip(d,0,2)
    y=path_to(n,d,base,x)
    path=entry(n)
    if path is not None:y[:,[keys.index(k) for k in begin.params_in]]=path(d)
    flex=PchipInterpolator(np.arange(3.),flexes)(d)
    y[:,keys.index('hz')]*=1.+flex*(effort-1.)
    y[:,keys.index('pressure')]*=effort
    for k,v in kw.items():y[:,keys.index(k)]=v
    return y
def live(n,d=1.,length=1.506,effort=1.,seed=57729,pre=113,tail=None,**kw):
    end=round(length*1000)+pre
    t=np.arange(end+(tail or 1200))*.001-pre*.001
    if callable(d):d=d(t)
    if callable(effort):effort=effort(t)
    a=curve(n,d,effort,**kw)
    if len(a)==1:a=np.tile(a,(len(t),1))
    assert len(a)==len(t)
    a[:pre,0]=0.;a[end:,0]=0.
    e=np.full(len(t),-999,np.int32);e[pre]=n;e[end]=0
    return live_render(a,e,seed)
def values(x,digits=7):
    if isinstance(x,str):return x
    if isinstance(x,dict):return {k:values(v,digits) for k,v in x.items()}
    if isinstance(x,(tuple,list,np.ndarray)):return [values(t,digits) for t in x]
    v=round(float(x),digits)
    return int(v) if v.is_integer() else v
def output():
    poses=[poseFor(n,s) for n in range(52,83) for s in range(3)]
    common={k:r for k,r in poses[0].items() if all(q.get(k)==r for q in poses)}
    fields=[k for k in keys+['flex'] if k not in common and k in poses[0]]
    f=Path('data/concert.json')
    out=dict(body=common,fields=fields,adjust=corr,units=scale,
        poses=[[[p[k] for k in fields] for p in poses[i:i+3]] for i in range(0,len(poses),3)],
        curves=[route(n) for n in range(52,83)],
        actions=begin.params_in,starts={n:entry(n).c.transpose(1,2,0) for n in range(52,83) if entry(n) is not None})
    f.write_text(json.dumps(values(out),separators=(',',':'))+'\n')
    print('Saved',f,fields)
if __name__=='__main__':output()

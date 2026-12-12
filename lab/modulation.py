"""Band-limited movement of the pitch, envelope and colour of a note.
Amplitude and spectral centroid use dB. Roughness includes room reflections
and recording noise. These are descriptive benchmarks, not perceptual scores.
"""
from prepare import *
import grain,texture,ends
from scipy.ndimage import gaussian_filter1d,median_filter
def spectral(y,n):
    g=grain.measure(y)
    if g is None:return
    f=hz_of(n)
    # Re-centre the analyser after finding the peak. This reduces leakage
    # from a sustained but off-pitch take into the fluctuation estimates.
    if abs(g['hz']/f-1)>.058:return
    t,a,p,c,h=texture.trace(y.astype(float),g['hz'],True)
    idx=np.flatnonzero(gaussian_filter1d(a,6)>np.percentile(a,85)-5.1)
    if not len(idx):return
    start,stop=idx[[0,-1]]
    if stop-start<360:return
    # Uniform two-second support centred on the body of the note if possible.
    middle=(start+stop)//2
    pad=min(531,round(.36*(stop-start)))
    item=slice(middle-pad,middle+pad)
    a=a[item]
    c=db(c[item])
    p=cents(p[item]/g['hz'])
    h=db(np.sqrt(h[item,:]))
    x=np.array([p,a,c])
    blur=lambda x,k:gaussian_filter1d(x,k,mode='reflect',axis=-1)
    fast=blur(x,1.45);mid=blur(x,7);slow=blur(x,28)
    def diff(u):return np.sqrt(np.mean(np.diff(u,axis=-1)**2,axis=-1))
    corr=np.corrcoef(mid)
    active=np.percentile(p,95)-np.percentile(p,5)
    crest=db(np.std(y))
    # Ratios of the second, third and fifth partials to the fundamental.
    rel=h[:,[1,2,4]]-h[:,0:1]
    if active>90 or p.std()>80:return
    return dict(hz=g['hz'],centroid=np.median(10**(c/20)),high=g['energy'][3:],
        partial=np.median(rel,axis=0),partial_sd=rel.std(0),snr=g['residual'],
        slow=slow.std(1),mid=(mid-slow).std(1),fine=(fast-mid).std(1),
        quick=diff(fast),corr=corr[np.triu_indices(3,1)],span=active)
def collect(func,items,workers=4):
    with ThreadPoolExecutor(workers) as pool:obs=list(pool.map(func,items))
    ok=[v for v in obs if v]
    return {k:np.stack([v[k] for v in ok]) for k in ok[0]}
def reference(st,source,notes=range(52,83)):
    def take(n):
        y=texture.reference(n,st,source)
        return spectral(y,n) if y is not None else None
    return collect(take,notes)
def row(group,verb=False):
    m={k:np.median(v,axis=0) for k,v in group.items()}
    def fmt(k):return ' '.join('%4.1f'%x for x in m[k])
    def freq(k):return '%5.2f %5.3f %5.3f'%tuple(m[k])
    return (f"{len(group['hz']):2d}  {freq('slow')}  {freq('mid')}  {freq('fine')}  {freq('corr')}"+
        f"  {fmt('snr')}"+(f"   {fmt('high')}    {fmt('partial_sd')}" if verb else ''))
def line():print('        count   slow(f,a,c)         mid               fast            correlation        residual dB                          HF energy           2/1  3/1  5/1 sd')
def surveys(save=True):
    for s in range(3):
        for name in ['sol','iowa']:
            v=reference(s,name)
            if save:np.savez(cache/f'mod-{name}{s}.npz',**v)
            print(name,s,' ',row(v,True),flush=True)
def clip(n,s,effort=1.,seed=88429,hold=2537,**opts):
    p=movement(n,s) if file(n,s,0).exists() else picked(n,s)
    p.update(opts)
    p['hz']*=1.+(effort-1.)*p['flex'];p['pressure']*=effort
    x=np.tile(table([p]),(hold+875,1));x[:93,0]=0;x[hold:,0]=0.
    a=np.full(len(x),-999,np.int32);a[93]=n;a[hold]=0
    return live_render(x,a,seed)[0].mean(1).astype(float)
def study(st,notes=(58,65,70),seeds=(88429,),**opts):
    def play(q):return spectral(clip(q[0],st,seed=q[1],**opts),q[0])
    return collect(play,[(n,k) for n in notes for k in seeds])
if __name__=='__main__':
    line()
    if 'refs' in sys.argv:surveys()
    if 'trial' in sys.argv:
        for name,p in [('cal',{}),('dry',dict(shear=.3,eddy=.4)),('bare',dict(air=.22)),
                  ('still',dict(motion=0,vibrato=0,air=.3)),('near',dict(air=.75,shear=.33,eddy=.4,room=.105,aim=32.))]:
            for s in [0,1,2]:
                m=study(s,**p)
                print(name,s,' ',row(m,True),flush=True)
                np.savez(cache/f'mod-{name}{s}.npz',**m)

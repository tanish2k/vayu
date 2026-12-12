"""Play crescendo and diminuendo into and out of each register. These
sweeps exercise hysteresis that separate note attacks cannot reveal."""
from ribbon import *
from holdout import hz
import texture
def fit_path(n):
    return np.stack([np.load(file(n,s))['x'] if file(n,s).is_file() else np.zeros((3,len(corr))) for s in range(2)])
def path_to(n,d,p=None,x=None):
    if p is None:p=fixed(n)
    if x is None:x=fit_path(n)
    data=path(p,d)
    for s in range(2):
        mask=(d>=s)&(d<s+1.)
        if not np.any(mask):continue
        u=d[mask]-s
        out=base_curve(p,s,u,axes(u,len(x[s]))@x[s])
        data[mask]=out
    return data
def sweep(n,direction=1,dur=1540,x=None,p=None,seed=849177,**kw):
    t=np.arange(0,dur+720)
    d=np.clip(2.*(t-420.)/dur,0,2)
    if direction<0:d=2.-d
    a=path_to(n,d,p,x)
    for k,v in kw.items():a[:,keys.index(k)]=v
    y,z=synth(a,seed,True)
    return d,y,z
def sweep_measure(n,trial,verbose=False):
    d,y,z=trial
    x=z[:,0].astype(float)
    s=texture.trace(x,hz_of(n),True)
    v,p=s[1:3];pos=s[0]*1000
    w=np.arange(360,len(d)-91,46)
    observed=np.array([hz(x[(j-43)*48:(j+43)*48]) for j in w])
    ref=hz_of(n)
    errors=cents(observed/ref)
    if verbose:
        print('program',d[w][::2].round(1))
        print('errors',errors[::2].round(1))
        print('level',np.interp(w[::2],pos,v).round(1))
    left=pos>348.
    energ=np.interp(w,pos,v)
    wrong=np.abs(errors)>64.
    return np.array([np.max(abs(errors)),np.median(abs(errors)),np.percentile(abs(cents(p[left]/ref)),97),
                 np.median(energ),energ[-1]-energ[0],np.mean(wrong),z[:,14].max()])
def study(n,**kw):
    obs=np.vstack([sweep_measure(n,sweep(n,i,**kw)) for i in [1,-1]])
    return obs
def survey(notes,stem='rises',workers=2,**kw):
    def work(n):
        if not file(n,0).exists() or not file(n,1).exists():return
        r=study(n,**kw)
        print(n,'pitch max / med  / 97 AC / level / Δ dB / slip / peak',r.round(1).ravel(),flush=True)
        np.save(cache/f'{stem}{n}.npy',r)
    with ThreadPoolExecutor(workers) as t:list(t.map(work,notes))
if __name__=='__main__':survey([int(n) for n in sys.argv[1:]] or sorted(order))

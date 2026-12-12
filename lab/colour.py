"""Compare every trumpet key against isolated recordings at the microphone.
Only summary statistics are read. No recorded audio reaches the renderer."""
from concert import *
import modulation as mod,grain,texture
def sample(n,s,options=None,seed=32748,hold=2.91):
    y,z=live(n,s,hold,1.,seed+n*51+s,128,688,**(options or {}))
    return y.mean(1).astype(float)
def measure(n,s,who,options=None,store=False,**kw):
    y=sample(n,s,options,**kw) if who=='play' else grain.example(n,s,who)
    if y is None:return
    if store:sf.write(cache/(store+str(n)+'-'+str(s)+'.wav'),y,fs,subtype='PCM_24')
    g=grain.measure(y)
    if g is None:return
    m=mod.spectral(y,n)
    if m is None:return
    return {**g,**m,'note':n}
def take(s,who,notes=range(52,83),workers=4,**kw):
    return mod.collect(lambda n:measure(n,s,who,**kw),notes,workers)
def fit(name='initial',sources=('iowa','sol','play'),levels=(0,1,2),**kw):
    for s in levels:
        for group in sources:
            path=dest/f'sound-{name if group=="play" else group}{s}.npz'
            if path.exists():continue
            a=take(s,group,**kw)
            np.savez(path,**a)
            print(s,group,mod.row(a,True),flush=True)
def load(name,s,low=52,high=82):
    r=np.load(dest/f'sound-{name}{s}.npz')
    j=(r['note']>=low)&(r['note']<=high)
    return {k:v[j] for k,v in r.items()}
def printrow(sources=('iowa','sol','initial'),levels=(0,1,2),low=52,high=82):
    mod.line()
    for s in levels:
        for source in sources:
            print('%7s'%source,s,mod.row(load(source,s,low,high),True))
def spectrum(sources=('iowa','sol','initial'),levels=(0,1,2),low=52,high=82):
    for s in levels:
        for source in sources:
            r=load(source,s,low,high)
            def fmt(k):return ' '.join('%3d'%v for v in np.round(np.median(r[k],axis=0)))
            print('%7s'%source,s,'f0',int(np.median(r['hz'])),'cent',int(np.median(r['centroid'])),fmt('harm'),' |',fmt('residual'))
if __name__=='__main__':fit(workers=3)
def listen(st=0,tag="quiet-bb",notes=(58,62,65,70),**kw):
    a=[]
    for n in notes:
        y=sample(n,st,**kw)[:int(2.8*fs)]
        a.append(.612*y/np.max(abs(y)))
    sf.write(cache/f'{tag}.wav',np.hstack(a),fs)

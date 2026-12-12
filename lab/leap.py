"""Measure transition success on live, unsilenced brass. Candidate gestures
start from an identical state, including the old standing wave in the bore."""
from concert import *
import assay
@lru_cache(maxsize=1800)
def standard(n,s,effort=1.):
    return dict(zip(keys,curve(n,s,effort)[0]))
def cross(m,n,s,gap=0,steps=None,reach=None,before=312,ms=161,seed=791,prev=None,effort=1.,**kw):
    a={**standard(m,s if prev is None else prev,effort),**kw}
    b={**standard(n,s,effort),**kw}
    k=1 if reach is None else len(reach)
    rows=[b]*k if steps is None else [{**b,**j} for j in steps]
    return assay.curve(a,rows,n,n,ms,seed,m,before+gap,gap,reach)
def sweep(m,n,s,gap=0,l=16,ms=None,**kw):
    reach=np.zeros((l+1,8))
    reach[:,0]=np.linspace(-.12,.28,l+1) if n>m else np.linspace(-.33,.07,l+1)
    reach[:,1]=ms or (36. if n>m else 47.)
    return reach,*cross(m,n,s,gap,reach=reach,**kw)
def stats(t,y):
    late=np.median(y[:,-8:],axis=1)
    err=abs(y[:,:,0])
    good=(y[:,:,11]>.946)&(err<29.)&(y[:,:,4]>.21)
    last=((~good)*np.maximum(0,t)).max(1)
    level=y[:,:,2]-late[:,2,None]
    bottom=level[:,(t>=16)&(t<=88)].min(1)
    return np.c_[late[:,0],late[:,4],late[:,11],last,bottom,late[:,2]]
def summaries(x,t,y):
    a=stats(t,y)
    good=a[:,3]<t[-1]-8
    i=np.argmin(a[:,3])
    return ''.join('.' if not ok else str(min(9,round(dt*.0667))) for ok,dt in zip(good,a[:,3])),x[i,0],a[i]
def broken():
    a=np.load('build/runs.npy')
    return sorted(set(tuple(x) for x in a[abs(a[:,11])>43][:,[5,3,1,7]].astype(int)))
def run(pairs=None):
    t0=time.perf_counter()
    def job(args):
        m,n,s,gap=args
        code,delta,stat=summaries(*sweep(*args))
        print('%2d %2d %d %3d %s %+4.1f%% %4.1f dB %3dms'%(m,n,s,gap,code,delta*100.,stat[4],stat[3]),flush=True)
    with ThreadPoolExecutor(6) as pool:list(pool.map(job,pairs or broken()))
    print(int(time.perf_counter()-t0),'s')
if __name__=='__main__':run()
def gradient(n,s,offsets=None,seed=19696,gap=0,take=None):
    shifts=offsets or [-20,-12,-8,-5,-3,-2,-1,1,2,3,5,8,12,20]
    r=[]
    for k in shifts:
        m=n+k
        if not 52<=m<=82:continue
        reach=np.zeros((15,8))
        reach[:,0]=np.linspace(-.151,.311,len(reach)) if n>m else np.linspace(-.379,.097,len(reach))
        reach[:,1]=34. if n>m else 44.
        kw={}
        if take:kw=take(m,n,s,gap,reach,seed)
        t,y=cross(m,n,s,gap,reach=reach,ms=121,seed=seed+101*m+11*n+round(4*s),before=275,**kw)
        a=stats(t,y)
        r.append(np.c_[np.tile([m,n,s,gap],(len(reach),1)),reach,a])
    return np.array(r)
def grid(stem='step0',levels=(0,1,2),workers=6,**kw):
    t0=time.perf_counter()
    def job(q):
        n,s=q;f=dest/f'{stem}-{n}-{s}.npy'
        if f.exists():return
        a=gradient(n,s,**kw)
        np.save(f,a)
        good=a[:,:,15]<110
        print(round(time.perf_counter()-t0,1),n,s,len(a),good.sum(1).min(),good.sum(1).max(),flush=True)
    with ThreadPoolExecutor(workers) as pool:list(pool.map(job,[(n,s) for n in range(82,51,-1) for s in levels]))
def dataset(stem='step0'):
    return np.concatenate([np.load(f) for f in sorted(dest.glob(stem+'-*.npy'))])
def diagram(a,milis=103):
    for item in a:
        m,n,s,gap=item[0,:4]
        ids=item[:,15]<milis
        code=''.join(' ' if not ok else str(min(9,round(dt*.0667))) for ok,dt in zip(ids,item[:,15]))
        best=item[np.argmin(item[:,15])]
        print('%2d %2d %.1f %3d |%s| %+4.1f%% %4.1f dB %3dms'%(m,n,s,gap,code,best[4]*100.,best[16],best[15]))

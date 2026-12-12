"""Change note and intensity together. Include repetitions and interrupted
tails. Each entry stores enough information to repeat any failed movement."""
from leap import *
from runs import details
schema=['m','n','a','d','gap','before','seed','effort','motion','air']
def cases(n,count=74,seed=719002,group='mixed'):
    g=np.random.default_rng([seed,n])
    tasks=[]
    for i in range(count):
        m=int(g.choice([k for k in range(n-13,n+14) if 52<=k<=82]))
        if group=='repeats' or group=='mixed' and i%5==0:m=n
        if group=='across':m=int(g.integers(52,83))
        def pick():return float(np.clip(g.uniform(-.412,2.412),0.,2.))
        a=pick()
        d=pick() if i%3 or group=='across' else np.clip(a+g.normal()*.22,0.,2.)
        gap=int(g.choice([0,0,0,0,0,7,23,38,63,91,151,189,236,305,425]))
        effort=g.uniform(.952,1.048)
        tasks.append([m,n,a,d,gap,int(g.integers(166,338)),int(g.integers(1,2147483000)),effort,g.uniform(.236,.63),g.uniform(.67,1.084)])
    return tasks
@lru_cache(maxsize=36)
def often(n):
    t=np.linspace(0.,2.,129)
    x=curve(n,t)
    return x,PchipInterpolator(np.arange(3.),ready(n)[1])(t)
def quickly(n,s,effort):
    x,w=often(n)
    i=min(int(s*64),127);r=s*64-i
    a=x[i]*(1-r)+x[i+1]*r
    a[0]*=effort
    a[2]*=1.+(w[i]*(1.-r)+w[i+1]*r)*(effort-1.)
    return dict(zip(keys,a))
def run(task,reach=None,ms=165,precise=False):
    m,n,a,d,gap,before,seed,effort,mot,air=task
    m,n,gap,before,seed=map(int,[m,n,gap,before,seed])
    if precise:return cross(m,n,d,gap,None,reach,before,ms,seed,a,effort,motion=mot,air=air)
    init={**quickly(m,a,effort),'motion':mot,'air':air}
    post={**quickly(n,d,effort),'motion':mot,'air':air}
    k=1 if reach is None else len(reach)
    return assay.curve(init,[post]*k,n,n,ms,seed,m,before+gap,gap,reach)
def rate(t,y):
    j=stats(t,y)
    ref=np.median(y[:,2:10,3],axis=1)
    # A test is successful when the cup has one coherent fundamental
    # near the intended note at the end of the measurement.
    pitch=j[:,0];a=j[:,1];period=j[:,2]
    ok=(abs(pitch)<36.)&(a>.177)&(period>.914)
    early=np.median(y[:,(t>87)&(t<122)],axis=1)
    energy=y[:,:11,3].mean(1)
    return np.c_[ok,j,early[:,0],early[:,4],early[:,11],ref,energy]
def screen(name,count=60,group='mixed',seed=719002,workers=5,notes=None,ms=165,**kwargs):
    def job(n):
        path=dest/f'{name}-s{n}.npy'
        if path.exists():return
        a=cases(n,count,seed,group)
        z=np.array([np.r_[task,rate(*run(task,ms=ms,**kwargs))[0]] for task in a])
        np.save(path,z)
        print(n,len(z),'fail',int(sum(z[:,10]==0)),'p90',int(np.percentile(z[:,14],90)),flush=True)
    with ThreadPoolExecutor(workers) as pool:list(pool.map(job,notes or range(82,51,-1)))
def result(name):
    return np.vstack([np.load(f) for f in sorted(dest.glob(name+'-s*.npy'))])
def summary(z,show=7):
    v=z[z[:,10]==0]
    print('N',len(z),'tuning or cohesion flags',len(v),'early',sum((abs(z[:,17])>36.)|(z[:,18]<.177)|(z[:,19]<.914)))
    print('t (ms)',np.percentile(z[:,14],[50,83,95,99,100]).round(1),'failed repeats',sum(v[:,0]==v[:,1]),'all repeats',sum(z[:,0]==z[:,1]))
    print('per key',[(int(n),int(sum(v[:,1]==n))) for n in np.unique(v[:,1])])
    if show:
        for r in v[:show]:print('%s'%np.array2string(r[[0,1,2,3,4,7,11,12,13,14,15,20]],max_line_width=160,precision=2,suppress_small=True))
if __name__=='__main__':screen('first',96,workers=6)

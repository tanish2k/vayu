"""Catch short unwanted attacks on adjacent bore modes. Assess pressure at
the cup over the audible onset, comparing energy in a 28 ms Hann window to
its projection onto the intended fundamental. This observer is offline."""
from leap import *
params=begin.params_in
def settings(p):return np.array([p[k] for k in params])
def risk(n,d,x=None,seed=72191,effort=1.,early=0,stretch=1.):
    p=standard(n,d,effort).copy()
    dur=p['attack']*stretch
    p['attack']=dur
    if x is None:x=settings(p)[None,:]
    pre=71+seed%79+early
    t,y=assay.start(n,int(round(d)),[begin.movement(z) for z in x],ms=round(dur+111),posture=p,before=pre,seed=seed)
    late=np.median(y[:,-8:,:],axis=1)
    amp=y[:,:,2]-late[:,2,None]
    power=y[:,:,3]-late[:,3,None]
    gain=np.clip((np.minimum(amp,power)+31.)/22.,0.,1.)*np.clip((t-9.)/19.,0.,1.)
    drift=abs(y[:,:,0])
    deviation=gain*np.clip(drift-12.,0.,158.)
    period=gain*np.maximum(0.,.979-y[:,:,11])
    loss=gain*np.maximum(0.,np.minimum(.53,late[:,4,None]*.838)-y[:,:,4])
    slow=(t[None,:]*np.clip((np.minimum(amp,power)+20.)/9.,0.,1.)).sum(1)
    pitch=abs(late[:,0])
    start=np.argmax(amp>=-6.,axis=1)
    rise=t[start]
    excess=np.maximum(0.,amp.max(1)-1.7)
    shape=abs(rise-(dur*(.571+(d*.15))+6.))*.058
    gate=period.max(1)*132.+loss.max(1)*99.+deviation.max(1)*.148
    wide=np.maximum(period*77.,loss*42.).sum(1)*.293
    cost=gate+wide+shape+excess*2.+np.minimum(40.,np.maximum(0.,pitch-7.))*.5
    return np.c_[cost,rise,period.max(1),loss.max(1),deviation.max(1),pitch,late[:,4]]
def read(n,d,profile=None):
    p=standard(n,d)
    return settings(p) if profile is None else profile(d)
def detail(n,k=20,seeds=((72191,1.),(42843,.956),(481913,1.049)),profile=None):
    w=[]
    for d in np.linspace(0,2,k+1):
        x=read(n,d,profile)
        a=np.array([risk(n,d,x[None],*kw)[0] for kw in seeds])
        w.append([d,*a[a[:,0].argmax()]])
    return np.array(w)
def optimize(n,d,seed=25518,count=49,cycles=4):
    g=np.random.default_rng([n,round(d*100),seed])
    init=read(n,d)
    width=begin.width
    cond=[(72191,1.),(481913,1.049),(42843,.956),(493771,1.01),(615999,.972),(619093,1.035)]
    def score(x,conditions):
        a=np.array([risk(n,d,x,*arg) for arg in conditions])
        loss=a[:,:,0]
        return .44*loss.max(0)+.56*loss.mean(0)+np.linalg.norm((x-init)/width,axis=1)*2.41,a
    bank=[];v=[]
    x=np.clip(init+g.normal(size=(count,len(init)))*width*.54,*begin.bounds)
    x[0]=init
    for j in range(cycles):
        c,z=score(x,[cond[j%3],cond[(j+1)%3]])
        bank.extend(x);v.extend(c)
        pool=np.array(bank)[np.argsort(v)[:13]]
        a,b,k=(g.random((3,count))**1.53*len(pool)).astype(int)
        x=pool[a]+(pool[k]-pool[b])*g.uniform(.0,.8,(count,1))
        x=np.clip(x+(.23*(1.-j/cycles)**2+.024)*width*g.normal(size=x.shape),*begin.bounds)
    rows=np.vstack([init,np.array(bank)[np.argsort(v)[:28]]])
    cost,a=score(rows,cond)
    k=cost.argmin()
    print(n,d,cost[[0,k]].round(1),a[:,k,3:].max(0).round(3),flush=True)
    return rows[k]
def solve(n,workers=4,k=8):
    d=np.linspace(0,2,k+1)
    with ThreadPoolExecutor(workers) as pool:
        x=np.array(list(pool.map(lambda q:optimize(n,q),d)))
    np.savez(dest/f'entry{n}.npz',d=d,x=x)
    high=PchipInterpolator(d,x,axis=0)
    print(n,detail(n,k*4,profile=high).round(2),flush=True)
if __name__=='__main__':solve(81,3)
def scan(n=81,span=(0.,1.),step=.0625,w=13,settings=None,k=3,workers=4):
    points=np.arange(span[0],span[1]+.001,step)
    def job(d):
        p=read(n,d,settings);x=np.tile(p,(w,1))
        x[:,3]+=np.linspace(-.061,.061,w)
        trials=[(72191,1.),(481913,1.049),(42843,.956),(625849,.986),(177,1.02),(33831,1.)]
        a=np.array([risk(n,d,x,*a) for a in trials[:k]])
        return a[:,:,0].max(0)
    with ThreadPoolExecutor(workers) as pool:
        z=np.array(list(pool.map(job,points)))
    for d,v in zip(points,z):print('%4.2f'%d,' '.join('%3d'%min(999,round(o)) for o in v))
    return z
def scanall(k=20,stem='risk',seeds=((72191,1.),(481913,1.049),(42843,.956),(93411,1.02),(49111,.98)),workers=5):
    def job(n):
        f=dest/f'{stem}{n}.npy'
        if f.exists():return
        a=detail(n,k,seeds=seeds)
        np.save(f,a)
        print(n,np.round(a[:,1].max(),1),round(float(a[:,4].max()),2),flush=True)
    with ThreadPoolExecutor(workers) as pool:list(pool.map(job,range(82,51,-1)))
def review(stem='risk'):
    a=np.vstack([np.c_[np.full(len(v),n),v] for n in range(52,83) if (f:=dest/f'{stem}{n}.npy').exists() and len(v:=np.load(f))])
    print('N',len(a),'d risk rise period loss deviation pitch core')
    print(np.percentile(a[:,1:],[50,90,95,99,100],axis=0).round(3))
    return a
def refit(n=81,points=(.3125,.375,.4375,.625,1.625,1.875),workers=3):
    f=np.load(dest/f'entry{n}.npz')
    d=np.r_[f['d'],points]
    with ThreadPoolExecutor(workers) as pool:x=np.vstack([f['x'],list(pool.map(lambda q:optimize(n,q,seed=51253),points))])
    q=np.argsort(d);x=x[q];d=d[q]
    np.savez(dest/f'entry2-{n}.npz',d=d,x=x)
    a=detail(n,64,profile=PchipInterpolator(d,x,axis=0))
    np.save(dest/f'ter{n}.npy',a)
    print(a[a[:,1]>34.].round(2))
def unified(x):
    return PchipInterpolator(np.linspace(0.,2.,len(x)),x,axis=0)
def candidates():
    z=np.load(dest/'entry81.npz')
    x=z['x']
    forms=[]
    # Single trajectories through the first half of the dynamic range.
    a=x.copy()
    a[2]=[.96,-.049,.082,.118,.308,.125,-.289]
    a[3]=[.94,-.069,.09,.159,.277,.153,-.296]
    forms.append(a.copy())
    a[1]=[.87,-.031,-.019,.098,.32,.101,-.301]
    a[2]=x[2]
    a[3]=[.94,-.061,-.007,.166,.31,.129,-.334]
    forms.append(a.copy())
    a[1]=[.90,-.032,.012,.089,.35,.093,-.288]
    a[2]=[.93,-.067,.013,.119,.312,.122,-.287]
    a[3]=[.96,-.09,.038,.164,.257,.148,-.302]
    forms.append(a.copy())
    a[1]=[.965,-.017,.086,.079,.342,.103,-.295]
    a[2]=[1.04,-.072,.087,.141,.222,.116,-.37]
    a[3]=[1.04,-.073,.085,.171,.222,.167,-.32]
    forms.append(a.copy())
    return np.array(forms)
def choose(poses,k=32,seeds=((72191,1.),(42843,.956),(481913,1.049)),workers=5):
    points=np.linspace(0.,2.,k+1)
    y=PchipInterpolator(np.linspace(0.,2.,poses.shape[1]),poses,axis=1)(points)
    def job(arg):
        j,d=arg
        a=np.array([risk(81,d,y[:,j],*q) for q in seeds])
        return a[:,:,0].max(0)
    with ThreadPoolExecutor(workers) as pool:z=np.array(list(pool.map(job,enumerate(points))))
    for d,v in zip(points,z):
        print('%4.2f'%d,' '.join('%3d'%min(999,round(o)) for o in v))
    return z

"""Motion of the lips as an old column of air resists a change of mode."""
from links import *
from transfer import combine,surface,forecast
def profile(task,side=None,amount=13,option=0):
    m,n,a,d,gap,l,seed,effort,mot,air=task
    x=np.zeros((amount,8))
    if m==n:
        p=quickly(int(n),d,effort)
        v=quickly(int(m),a,effort)
        warm=np.clip((v['pressure']/p['pressure']-.15)/.64,0.,1.)
        warm=warm*warm*(3.-2.*warm)
        x[:]=[0.,51.,.014,0.,-.115-.21*warm,(.72+.249*p['tonguing'])*(.6+.4*warm),0.,0.]
        x[:,0]=np.linspace(-.094,.146,len(x))
    elif m<n:
        x[:,0]=np.linspace(-.079,.331,len(x));x[:,1]=34.
    else:
        x[:,0]=np.linspace(-.387,.14,len(x));x[:,1]=44.
    if option==1:
        x[:,1]*=1.29
        x[:,2]-=.038
        x[:,3]=-.208
        x[:,4]=-.101
        x[:,5]=.437
    t,y=run(task,x,ms=132)
    v=rate(t,y)
    return np.c_[np.tile(task,(len(x),1)),x,v]
def across(n,count=162,seed=648121,group='mixed'):
    tasks=cases(n,count,seed,group)
    for i,q in enumerate(tasks):
        m=q[0]
        if m==n and group!='repeats':
            q[0]=int(np.clip(n+(-1 if i%4 else 1)*(1+i%12),52,82))
    return tasks
def sweep(name='focus',count=195,notes=(80,75),workers=6,chunk=9,group='mixed',seed=648121,**kw):
    jobs=[]
    for n in notes:
        tasks=across(n,count,seed,group)
        jobs.extend([(dest/f'{name}_{n}_{j}.npy',tasks[j:j+chunk]) for j in range(0,len(tasks),chunk)])
    def job(item):
        f,tasks=item
        if f.exists():return
        a=np.array([profile(task,**kw) for task in tasks])
        np.save(f,a)
        print(f.stem,round(np.mean(a[:,:,18]),2),int((a[:,:,18].max(1)<1.).sum()),flush=True)
    with ThreadPoolExecutor(workers) as pool:list(pool.map(job,jobs))
def get(name='focus'):
    return np.concatenate([np.load(f) for f in sorted(dest.glob(name+'_*.npy'))])
def brief(v):
    for r in v:
        m,n,a,d,gap,*_=r[0,:10]
        print('%2d %2d %.2f %.2f %3d'%(m,n,a,d,gap),''.join('.' if z[18]==0 else str(min(9,round(z[22]*.0667))) for z in r))
if __name__=='__main__':sweep()

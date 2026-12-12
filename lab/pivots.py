"""Learn broad capture gestures. The ordinary slur already brings each
finger and muscle to the next posture. A second, short adjustment can help
an old standing wave release. Only mechanical targets can be changed here."""
from steps import *
from sense import collect
from recover import bounds,width
from functools import lru_cache
@lru_cache(1)
def routes():return surface(combine())
def cases_for(group):
    p=collect()
    if group==80:
        take=lambda r:r[1]==80 and r[0]<80
    elif group==75:
        take=lambda r:r[1]==75 and r[0]<75
    else:take=lambda r:r[1] in [57,58,59,60,61,62] and r[0]-r[1]>=8
    direct=[r for r in p if take(r)]
    study=[]
    if group==60:
        for n in range(57,63):
            x=cases(n,85,554319,'across')
            study.extend([t for t in x if take(t)])
    else:
        for item in get():
            q=item[0,:10]
            if take(q):study.append(q)
    x=np.array(study)
    np.random.default_rng(group+5319).shuffle(x)
    out=np.vstack([direct,x])
    # Skip a few recoveries from silence. The slur has no effect there.
    return out[out[:,4]<270.]
def prior(task):
    m,n,a,d,gap,_,_,effort,*_=task
    m,n=int(m),int(n)
    z,r=routes()
    p=quickly(n,d,effort)
    degree=np.interp(p['pressure'],r[n-52],np.arange(5)*.5)
    planned=forecast(n,n-m,degree,routes())
    if n==80 and m<n:
        basis=np.interp(p['pressure'],r[n-52],[.037,.096,.106,.084,.092])
        planned=basis*(.52+.48*np.clip((n-m-1)*.214,0.,1.))+.012*np.clip((n-m-10.)/10,0,1)
    elif n==75 and m<n:
        offset=np.interp(p['pressure'],r[n-52],[.056,.152,.184,.193,.192])
        planned=offset*(.4+.6*np.clip((n-m-1)/2.,0.,1.))
    elif n<=62 and m-n>=8:planned=np.clip(-.201-.0179*(m-n-6),-.442,-.201)
    return planned
def motion(task,x):
    u=x.copy()
    u[:,0]+=prior(task)
    return u
def fitness(task,x):
    t,y=run(task,motion(task,x),ms=132)
    a=rate(t,y)
    dt=a[:,4]
    spent=np.mean(np.clip(-11.-y[:,(t>18)&(t<76),2]+a[:,6,None],0.,16.),axis=1)
    # Reward rapid re-establishment of the proper motion. Avoid a complete
    # stop in acoustic flow, unless the player's pressure was already low.
    peak=np.max(y[:,(t>=17)&(t<80),2],axis=1)-a[:,6]
    cost=105.*(1.-a[:,0])+.176*dt+.127*np.maximum(dt-55.,0.)+.184*spent+.45*np.maximum(peak-5.,0.)
    return np.c_[cost,a]
def bank(group,count=110,gseed=21933):
    down=group==60;g=np.random.default_rng(gseed+group)
    mu=np.array([0.,43. if down else 36.,0.,-.082,-.039,.179,0.,0.])
    low=np.array([-.123,25.,-.152,-.48,-.38,0.,-.16,-.088])
    high=np.array([.112,63.,.153,.161,.296,.83,.15,.094])
    a=g.normal(size=(count,len(mu)))*width*.95+mu
    a=np.clip(a,low,high)
    k=min(count//4,24)
    a[:k]=[0.,44. if down else 34.,0.,0.,0.,0.,0.,0.]
    a[1:k,0]=np.linspace(-.104,.104,k-1)
    return a
def execute(n,name='motions',workers=5,batch=96,tasks=40):
    v=cases_for(n)
    routes()
    x=bank(n,batch)
    def job(i):
        f=dest/f'{name}-{n}-{i:03d}.npy'
        if f.exists():return
        r=fitness(v[i],x)
        np.save(f,r)
        print(n,i,int(v[i,0]),int(r[:,1].sum()),flush=True)
    with ThreadPoolExecutor(workers) as pool:list(pool.map(job,range(min(tasks,len(v)))))
def measure(n,name='motions'):
    scores=np.array([np.load(z) for z in sorted(dest.glob(f'{name}-{n}-*.npy'))])
    return bank(n,len(scores[0])),scores
def brief(n,name='motions'):
    x,y=measure(n,name)
    v=y[:,:,0].mean(0)
    b=np.array([0,*np.argsort(v)[:4]])
    print(n,len(y),'index',b,'ok',y[:,b,1].sum(0).astype(int),'dt',np.median(y[:,b,5],axis=0),'cost',v[b].round(1))
    print(x[b[1:]].round(4))
if __name__=='__main__':
    for n in (80,75,60):execute(n);brief(n)
def test(group,ids,workers=6):
    tasks=cases_for(group)[40:]
    rows=bank(group,96)[ids]
    with ThreadPoolExecutor(workers) as pool:
        x=np.array(list(pool.map(lambda q:fitness(q,rows),tasks)))
    y=x[:,:,1]
    print('aged',group,len(x),'ok',y.sum(0),'dt',np.median(x[:,:,5],axis=0),'cost',x[:,:,0].mean(0).round(1),flush=True)
    np.savez(dest/f'aged{group}.npz',x=x,tasks=tasks,spans=rows,indices=ids)
def validate():
    for n,ids in [(80,[0,63,85,94,77]),(75,[0,46,59,31,64]),(60,[0,43,67,42,77])]:
        test(n,ids,workers=5)

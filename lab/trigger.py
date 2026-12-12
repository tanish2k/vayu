"""Stress the static poses with an abrupt step straight to playing pressure.
The normal gesture player has time to prepare the embouchure first."""
from leap import *
def trial(n,rows,s=1,seed=None,effort=1.,variant=0):
    seed=seed or 221+s*314+n
    p={**poseFor(n,s,False),'motion':.59,'air':.9,'vibrato':.077}
    def scale(q):
        q['pressure']*=effort
        q['hz']*=1.+q['flex']*(effort-1.)
        return q
    t,y=assay.curve(p,[scale({**p,**r}) for r in rows],n,-999,189,seed,-1,0)
    return stats(t,y)
def search(n,w=512,seed=7329):
    s=1;p=poseFor(n,s,False)
    g=np.random.default_rng(seed+n)
    delta=dict(hz=.029*p['hz'],pressure=.036*p['pressure'],gap=.021,quality=.18,stretch=.025,lean=.078,arch=.023,weight=.029,roll=.031,width=.35,glottis=1.75)
    x=g.standard_normal((w,len(delta)))
    x[0]*=0.
    x[1:41,1:]=0.;x[1:41:2,0]=np.arange(1,21)*-.1;x[2:41:2,0]=np.arange(1,21)*.1
    def score(x,seed=None,effort=1.):
        rows=[{k:float(p[k]+v*z) for (k,v),z in zip(delta.items(),r)} for r in x]
        a=trial(n,rows,s,seed,effort)
        b=np.minimum(500.,np.abs(a[:,0]))+.12*a[:,3]+.1*np.abs(a[:,5]+6.)+700.*np.maximum(.36-a[:,1],0.)
        return b,a
    cost,a=score(x)
    ids=np.argsort(cost+np.linalg.norm(x,axis=1))[:75]
    print('initial',n,(a[:,3]<174).sum(),a[ids[:4]].round(2),flush=True)
    log=[a[ids]]
    for j,v in enumerate([.97,1.034,1.,1.]):
        _,a=score(x[ids],seed+j,v)
        log.append(a)
    b=np.array(log)
    c=np.abs(b[:,:,0])
    score=np.linalg.norm(x[ids],axis=1)*3.+(.11*b[:,:,3]+c).mean(0)+.52*c.max(0)+np.maximum(.43-b[:,:,1],0.).max(0)*430
    ix=np.argsort(score);rows=x[ids[ix]]
    np.savez(dest/f'trigger{n}.npz',x=rows,delta=np.array(list(delta.values())),keys=list(delta),a=b[:,ix],rank=score[ix])
    print('final',n,score[ix[:6]].round(1),rows[0].round(2),b[:,ix[0]].round(2),flush=True)
def get(n,index=0):
    z=np.load(dest/f'trigger{n}.npz')
    return dict(zip(z['keys'].tolist(),z['delta']*z['x'][index]))
if __name__=='__main__':
    with ThreadPoolExecutor(2) as pool:list(pool.map(search,[57,79]))
def fine(n,count=372):
    g=np.random.default_rng(n+77597)
    a=np.load(dest/f'trigger{n}.npz')
    delta=dict(zip(a['keys'],a['delta']))
    x=a['x'][g.integers(0,12,count)]*g.uniform(.25,.837,(count,1))
    x[count//2:]*=0.
    x[count//2:,0]=g.normal(.42 if n>70 else -.43,.115,count-count//2)
    x+=g.standard_normal(x.shape)*g.uniform(.103,.33,(len(x),1))
    def assess(x,seed=None,effort=1.):
        p=poseFor(n,1,False)
        rows=[{k:float(p[k]+v*z) for (k,v),z in zip(delta.items(),r)} for r in x]
        a=trial(n,rows,1,seed,effort)
        cost=np.minimum(500.,np.abs(a[:,0]))+.037*a[:,3]+.1*np.abs(a[:,5]+6.)+700.*np.maximum(.35-a[:,1],0.)
        return cost,a
    v,b=assess(x)
    c=np.linalg.norm(x,axis=1)
    ids=np.argsort(v+3.*c)[:57]
    y=x[ids]
    k=[b[ids]]
    for j,v in enumerate([1.,.961,1.046,.99]):
        _,a=assess(y,433737+j*359,v)
        k.append(a)
    u=np.array(k)
    v=np.abs(u[:,:,0])
    cost=(.044*u[:,:,3]+v).mean(0)+v.max(0)*.53+np.maximum(0.,.348-u[:,:,1]).max(0)*593.+3.17*c[ids]
    l=np.argsort(cost)
    np.savez(dest/f'fine{n}.npz',x=y[l],delta=list(delta.values()),keys=list(delta),a=u[:,l],rank=cost[l])
    print(n,cost[l[:4]].round(2),y[l[0]].round(2),u[:,l[0],0].round(2),flush=True)

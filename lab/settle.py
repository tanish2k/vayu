"""Remove unwanted secondary modes in the attack or the end of a note.
An audible period with poor one-cycle similarity can identify a transient
where a period estimator would still assign a high-confidence central pitch."""
from concert import *
from assay import curve as branch
def condition(n,s,opening,x,seed,effort=1.,stretch=1.,length=733,change=None):
    p=poseFor(n,s,False)
    if change:p.update(change)
    p['pressure']*=effort;p['hz']*=1.+p['flex']*(effort-1.)
    dur=round(p['attack' if opening else 'release']*stretch)
    if opening:
        p['attack']=dur
        t,y=begin.start(n,s,[begin.movement(z) for z in x],posture=p,
          before=61+seed%149,ms=dur+175,seed=seed)
    else:
        p['release']=dur
        t,y=branch(p,[{**p,**finish.movement(z),'pressure':0.} for z in x],n,0,
           dur+124,seed,n,length)
    return dur,t,y
def evaluate(n,s,opening,x,*args,full=False,**kw):
    dur,t,y=condition(n,s,opening,x,*args,**kw)
    ref=np.median(y[:,-18:,:],axis=1) if opening else np.median(y[:,1:11,:],axis=1)
    a=y[:,:,2]-ref[:,2,None]
    cup=y[:,:,3]-ref[:,3,None]
    if opening:
        old=begin.score_on(n,s,x,t,y,dur,True)
        gate=np.clip((np.minimum(a,cup)+27.)/19.,0.,1.)*np.clip((t-20.)/24.,0.,1.)
    else:
        old=finish.score_end(n,s,x,t/dur,y,True)
        gate=np.clip((a+34.)/19.,0.,1.)*np.clip((t-6.)/25.,0.,1.)
    # Require a *single* coherent motion when the instrument is heard.
    risk=gate*np.clip(.966-y[:,:,11],0.,1.)
    weak=gate*np.clip(.316-y[:,:,4],0.,1.)
    cost=old[:,0]+(51. if opening else 161.)*np.max(risk,axis=1)
    cost+=89.*np.max(weak,axis=1)+177.*np.sum(risk,axis=1)/np.maximum(1.,gate.sum(1))
    if full:return np.c_[cost,np.max(risk,axis=1),np.max(weak,axis=1),old]
    return cost
def rerank(n,s,opening,x,conditions):
    a=np.array([evaluate(n,s,opening,x,*c,full=True) for c in conditions])
    q=a[:,:,0];v=.305*q.max(0)+.695*q.mean(0)
    return v,a
def name(n,s,opening):return dest/f'polish{n}-{s}-{int(opening)}.npz'
def smooth(n,s,opening=True,batch=34,cycles=6,seed=120749,force=False):
    if name(n,s,opening).exists() and not force:return
    g=np.random.default_rng(seed+n*3+s)
    par=begin if opening else finish
    lo,hi=par.bounds
    origin=poseFor(n,s,False)
    keys=begin.params_in if opening else finish.params_end
    first=np.array([origin[k] for k in keys])
    centre=begin.initial(s) if opening else finish.initial
    width=par.width
    z=(g.random((batch,1))>.5)*(centre-first)+first
    z=np.clip(z+width*g.standard_normal(z.shape)*.84,lo,hi)
    z[0]=first;z[1]=centre
    settings=[(16413,1.,1.,691),(27751,.944,1.088,763),(584983,1.053,1.,1037),(82939,.997,.882,557)]
    if opening:settings[0]=(625849,1.,1.,527)
    bank=[];score=[]
    for j in range(cycles):
        cond=[settings[0],settings[1+j%3]]
        v,u=rerank(n,s,opening,z,cond)
        bank.extend(z);score.extend(v)
        ids=np.argsort(score)[:12]
        if j in [0,2,cycles-1]:print('on' if opening else 'end',n,s,j,round(score[ids[0]],2),flush=True)
        pool=np.array(bank)[ids]
        a,b,c=(g.random((3,batch))**1.73*len(pool)).astype(int)
        q=j/(cycles-1)
        z=pool[a]+g.uniform(.0,.719,(batch,1))*(pool[b]-pool[c])
        z+=width*(.313*(1-q)**2+.034)*g.normal(size=z.shape)
        z=np.clip(z,lo,hi)
    ids=np.argsort(score)[:21]
    pool=np.vstack([first,np.array(bank)[ids]])
    cond=settings+[(52913,.963,1.,583),(37451,1.01,1.147,979)]
    v,u=rerank(n,s,opening,pool,cond)
    ids=np.argsort(v)
    np.savez(name(n,s,opening),x=pool[ids],v=v[ids],z=u[:,ids],origin=first)
    i=ids[0]
    print('result',n,s,opening,np.round(v[[0,i]],1),'max risk',np.round(np.max(u[:,[0,i],1],axis=0),3),flush=True)
    return pool[i]
def repair(tasks,workers=4):
    with ThreadPoolExecutor(workers) as pool:list(pool.map(lambda t:smooth(*t),tasks))
if __name__=='__main__':
    repair([(61,2,True),(74,0,False),(82,2,True),(82,1,True)])

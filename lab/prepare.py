"""Search the shapes of an attack and a release for each sustained pose.
Repeat the best candidates with a new random stream, varying the length and
strength of every gesture. This is an offline motor study. No waveforms leave it.
"""
from firmer import *
import begin,finish
from touch import feel,live_render
def file(n,s,j):
    return dest/f'g{n}-{s}-{j}.npz'
def durations(s):
    return feel[s]['attack'],[527,363,238][s]
def mix(u):
    return u[0]*.415+u.mean(0)*.364+u.max(0)*.221
def choose(n,s,p,opening=True,amount=1.,seed=3381):
    dur=durations(s)[0 if opening else 1]
    a=begin if opening else finish
    arg={} if opening else {'ms':dur}
    rows,score=a.population(n,s,p,batch=round((35 if opening else 32)*amount),
        cnt=5,seed=seed+7*int(opening),**arg)
    ntrials=min(len(rows),round(14*amount))
    x=rows[:ntrials]
    rolls=[score[:ntrials]]
    for ext,stretch,motion,dt in [(-.075,1.155,.74,71),(.083,.786,.83,215),(.0,1.34,.77,324)]:
        q=round(dur*stretch)
        t,u=a.assess(n,s,p,x,q,1.+ext,motion,seed+dt,before=dt if opening else 384+dt)
        v=begin.score_on(n,s,x,t,u,q,True) if opening else finish.score_end(n,s,x,t,u,True)
        rolls.append(v)
    rolls=np.array(rolls)
    value=mix(rolls[:,:,0])
    ids=np.argsort(value)
    return x[ids],value[ids],rolls[:,ids]
def solve(n,s,j=0,amount=1.,seed=3381):
    p=picked(n,s,j)
    first,ca,on=choose(n,s,p,True,amount,seed)
    last,cb,off=choose(n,s,p,False,amount,seed)
    np.savez(file(n,s,j),first=first,last=last,ca=ca,cb=cb,on=on,off=off,p=table([p])[0])
    return ca[0],cb[0],np.max(on[:,0,3]),np.max(off[:,0,3])
def fit(jobs,tasks=7):
    t=time.perf_counter()
    def job(q):
        n,s,*args=q
        j=args[0] if args else 0
        if file(n,s,j).is_file():return
        if not (dest/f'r{n}-{s}.npz').is_file():return
        result=solve(n,s,*args)
        print('%5d s  %2d %d %d  onset %5.2f  release %5.2f  loss %4.1f / %4.1f'%
            (time.perf_counter()-t,n,s,j,*result),flush=True)
    with ThreadPoolExecutor(tasks) as pool:list(pool.map(job,jobs))
def movement(n,s,j=0,ia=0,ib=0):
    saved=np.load(file(n,s,j))
    p=picked(n,s,j)
    if abs(saved['p']-table([p])[0,:len(saved['p'])]).max()>2.e-8:raise ValueError((n,s,j))
    p.update(begin.movement(saved['first'][ia]))
    p.update(finish.movement(saved['last'][ib]))
    return p
def preview(n,s,length=1.71,j=0,effort=1.,ia=0,ib=0,seed=96284,**opts):
    p={**movement(n,s,j,ia,ib),**opts}
    p['hz']*=1.+(effort-1.)*p['flex'];p['pressure']*=effort
    end=round(length*1000)
    x=np.tile(table([p]),(end+round(p['release'])+402,1))
    x[:143,0]=0.;x[end:,0]=0.
    a=np.full(len(x),-999,np.int32);a[143]=n;a[end]=0
    return live_render(x,a,seed)
if __name__=='__main__':
    notes=[int(v) for v in sys.argv[1:]] or order
    fit([(n,s) for n in notes for s in range(3)])

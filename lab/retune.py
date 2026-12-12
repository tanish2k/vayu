"""Fine control trims after changing the air column. Simulate every candidate.
Only the physical resting frequency and its response to effort are varied.
"""
from refine import challenge,candidate
from robust import *
def refine(st,n):
    old=recipe(n,st)
    f=hz_of(n)
    a=packed(old['settings'])
    g=a[0]
    grid=np.linspace(-.07,.07,29)
    start=a[None,:]*np.ones((len(grid),1))
    start[:,0]=g*(1+grid)
    def error(x,t=340):
        o=observe(n,x,t)
        cents=1200*np.log2(np.maximum(.1,o[:,0])/f)
        return cents,o
    cc,o=error(start)
    # Repeat the optimization with lower and higher blowing pressures.
    gain=(cc[16]-cc[12])/.02
    bases=(1.,.85,1.15)
    blocks=[]
    for e in bases:
        b=a.copy();b[1]*=e
        u=np.repeat(b[None,:],21,axis=0)
        u[:,0]*=1+old['flex']*(e-1)+np.linspace(-.062,.062,21)
        cents,data=error(u)
        valid=(data[:,1]>.024)&(data[:,10]>.73)&(abs(cents)<60)&(data[:,5]<128)
        choice=np.argsort(np.abs(cents)+np.abs(u[:,0]/g-1)*30+~valid*200.)[:2]
        blocks.append(np.median(u[choice,0]))
    corr=float(np.clip((blocks[2]-blocks[1])/(.3*blocks[0]),-.31,.16))
    ratios=np.array([1.,.87,1.13,1.,1.])
    # Re-evaluate each local solution with two small changes in tension.
    probes=np.vstack([start*np.r_[1+corr*(r-1)+d,r,np.ones(len(a)-2)] for r,d in zip(ratios,[0,0,0,.004,-.004])])
    errors,obs=error(probes)
    errors=errors.reshape(len(ratios),-1)
    obs=obs.reshape(len(ratios),len(grid),-1)
    instability=np.maximum(0,.77-obs[:,:,10]).max(0)+np.maximum(0.,obs[:,:,5].max(0)-110)*.011
    cost=.48*abs(errors[0])+.42*abs(errors[1:3]).mean(0)+.08*abs(errors[3:]).max(0)+abs(grid)*36+instability*65
    picks=[]
    for j in np.argsort(cost)[:3]:
        val=start[j]
        mx,med=challenge(n,st,val,corr)
        picks.append((.65*mx+.55*med+.3*cost[j],mx,med,j))
    score,mx,med,j=min(picks)
    print('effort',st,'note',n,'delta',round(start[j,0]-g,2),'max',round(mx,2),'median',round(med,2),flush=True)
    item=candidate(n,st,start[j],corr)
    item.update(err=round(float(cc[j]),3),rms=round(float(o[j,1]),5),delay=int(o[j,5]))
    return item,mx
def run():
    results=json.load(open('build/trumpet-trials.json'))
    fix=sorted({(st,n) for st,n,k,dt,g,c,a in results if abs(c)>9 or a<-40})
    print(len(fix),'trims')
    with ThreadPoolExecutor(8) as p:items=list(p.map(lambda arg:refine(*arg),fix))
    for (st,n),(v,mx) in zip(fix,items):
        if mx<23: table(st)[n-52]=v
    for st in range(3):
        Path(f'lab/cache/trim{st}.json').write_text(json.dumps(table(st),indent=1))
    trials()
if __name__=='__main__':run()

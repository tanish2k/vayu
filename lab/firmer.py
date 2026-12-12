"""Keep a stable branch under small changes in pressure and jaw tension.
All perturbations and slope estimates are open loop. No pitch feedback.
"""
from craft import *
from assay import pose
def dev(n,o):return cents(o[...,0]/hz_of(n))
def focus(n,s,rows,ms=287):
    a=np.array([rows.copy() for _ in range(5)])
    a[1,:,0]*=.98;a[2,:,0]*=1.02
    a[3,:,1]*=.941;a[4,:,1]=np.minimum(12350.,a[4,:,1]*1.059)
    o=evalRows(n,s,a.reshape(-1,rows.shape[1]),ms).reshape(5,len(rows),-1)
    d=dev(n,o)
    def slope(a,b,k):
        diff=(d[a]-d[b])/np.maximum(.015,np.log(a0[a,:,k]/a0[b,:,k]))/1731.
        return np.where((abs(d[a])<85)&(abs(d[b])<85),diff,np.nan)
    a0=a
    f1,f2=slope(2,1,0),slope(2,0,0)
    f3=slope(0,1,0)
    u1,u2=slope(4,3,1),slope(4,0,1)
    u3=slope(0,3,1)
    f=np.nan_to_num(np.where(np.isnan(f1),np.where(np.isnan(f2),f3,f2),f1),nan=.164)
    u=np.nan_to_num(np.where(np.isnan(u1),np.where(np.isnan(u2),u3,u2),u1),nan=.01)
    flex=-np.clip(u*np.maximum(.058,f)/(.0027+np.maximum(.058,f)**2),-.392,.522)
    shift=np.clip(d[0]/(1731.*np.clip(f,.059,.92)),-.034,.034)
    tuned=rows.copy()
    tuned[:,0]*=np.exp(-shift)
    # Prefer poses that can survive small pressure AND frequency errors.
    bad=(abs(d)>47)|(o[:,:,10]<.904)|(abs(o[:,:,36])>3.1)
    cost=bad.sum(0)+.87*bad[0]
    return tuned,flex,cost,f,u,o
def bracket(n,s,x,flex,ms=324,extent=.09):
    a=np.array([x.copy() for k in range(5)])
    for j,level in enumerate([0.,-extent,extent,-.46*extent,.62*extent]):
        new=np.minimum(12420.,x[:,1]*(1.+level))
        a[j,:,1]=new
        a[j,:,0]*=1.+(new/x[:,1]-1.)*flex
    a[3,:,2]-=.0148;a[4,:,2]+=.0148
    a[3,:,0]*=.994;a[4,:,0]*=1.006
    return evalRows(n,s,a.reshape(-1,x.shape[1]),ms,air=.848).reshape(len(a),len(x),-1)
def chances(n,s,x,o,stable,w):
    delta=abs(dev(n,o))
    penalty=np.minimum(delta[1:],104.)
    cost0=cost(n,s,x,o[0],.54)
    tone=np.vstack([cost(n,s,x,k,0.) for k in o])
    ascent=plus(0.,o[:,:,5]-[121,104,86][s])
    challenge=plus(0.,.943-o[:,:,10])
    variation=abs(db(o[:,:,1]/plus(o[0,:,1],1.e-5)))
    drift=abs(o[:,:,36])
    penalty+=plus(0.,variation[1:]-6.1)*1.89+plus(0.,drift[1:]-.9)*3.2
    penalty+=plus(0.,penalty-13.)*1.42+ascent[1:]*.137+challenge[1:]*119.
    robust=np.minimum(penalty,280)
    score=.58*cost0+.42*np.mean(np.minimum(27.,tone),axis=0)
    score+=.449*stable+.059*robust.mean(axis=0)+.067*robust.max(axis=0)
    score+=.267*delta[0]+.742*plus(0.,delta[0]-3.)
    # A soft attack should stay on the same branch through the pressure ramp.
    score+=.129*plus(0.,np.max(o[:,:,5],axis=0)-[137,113,94][s])
    return score
def choose(n,s,N=24,save=True):
    rows=load(n,s)[0][:N]
    _,center,w,lo,hi=space(n,s)
    x,flex,lapse,f,u,first=focus(n,s,rows)
    o=bracket(n,s,x,flex)
    # Centre once using the median on the two central pressure probes.
    delta=(dev(n,o)[0]*.69+np.median(dev(n,o)[:3],axis=0)*.31)
    move=np.clip(delta/(1731.*np.clip(f,.065,.85)),-.021,.021)
    extra=x.copy();extra[:,0]*=np.exp(-move)
    new=evalRows(n,s,extra,ms=329,air=.848)
    better=(abs(dev(n,new))<abs(dev(n,o)[0]))&(new[:,10]>.917)
    o[0,better]=new[better];x[better]=extra[better]
    merit=chances(n,s,x,o,lapse,w)
    ids=np.argsort(merit)
    if save:np.savez(dest/f'r{n}-{s}.npz',x=x[ids],o=o[0,ids],v=merit[ids],flex=flex[ids],
        response=o[:,ids],susceptibility=f[ids],pressure=u[ids],lapse=lapse[ids])
    return ids,merit,x,flex,o
def picked(n,s,j=0,prefix='r'):
    r=np.load(dest/f'{prefix}{n}-{s}.npz')
    return pose(n,s,j,prefix,flex=float(r['flex'][j]))
def screen(notes=order):
    start=time.perf_counter()
    for n in notes:
        for s in range(3):
            if (dest/f'r{n}-{s}.npz').is_file() or not (dest/f'p{n}-{s}.npz').is_file():continue
            ids,v,x,f,o=choose(n,s)
            i=ids[0]
            print(n,s,'in %.1f'%(time.perf_counter()-start),'choice',i,'score',v[i].round(2),
                'flex',f[i].round(3),'cents',dev(n,o[:,i]).round(1),end=' / ')
            glance(n,o[0,i:i+1]);sys.stdout.flush()
if __name__=='__main__':screen([int(v) for v in sys.argv[1:]] or order)

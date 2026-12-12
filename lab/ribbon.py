"""Continuous dynamics. Interpolate the player's three static balances with
a monotone cubic. Adjust the pressure, tension, gap and jaw between them.
The adjustments are found once by continuation in the offline instrument.
"""
from blend import *
corr=['pressure','hz','gap','lean','quality','stretch','weight','width','thick']
active=[keys.index(k) for k in corr]
scale=np.array([.093,.043,.060,.207,.41,.047,.089,.679,.087])
@lru_cache(20)
def grid(h):return np.arange(1,h)/h
def axes(q,k=3):
    return np.sin(np.pi*np.outer(q,np.arange(1,k+1)))
def base_curve(p,s,u,y):
    # p[0] is the pressure, interpolated in logarithmic coordinates.
    q=path(p,s+u)
    q[:,0]=np.log(q[:,0]);q[:,2]=np.log(q[:,2])
    q[:,active]+=y*scale
    q[:,0]=np.exp(q[:,0]);q[:,2]=np.exp(q[:,2])
    return q
def render(n,s,p,x,k=8,ms=264):
    nBatch=len(x)
    t=grid(k)
    y=axes(t,x.shape[1])@x
    rows=base_curve(p,s,np.tile(t,len(x)),y.reshape((-1,len(active))))
    return examine(n,rows,ms).reshape(nBatch,len(t),-1)
def decode(n,o):
    f=dev(n,o)
    return np.stack([np.clip(f,-201.,201.),db(o[...,1]),db(o[...,2]),
                     db(o[...,3]),o[...,5]],axis=-1)
def goal(n,p,s,t):
    a=examine(n,p,303)
    y=decode(n,a)
    result=PchipInterpolator(np.arange(3.),y,axis=0)(t+s);result[:,0]=0.;result[:,-1]=0.
    return result
def losses(n,y,want,mag=1.):
    e=y-want
    e[:,:,0]/=4.1;e[:,:,1]/=1.077;e[:,:,2]/=2.113;e[:,:,3]/=3.457
    e[:,:,4]=np.maximum(y[:,:,4]-100.,0.)/24.
    return np.clip(e,-8,8)
def penalty(n,x,o,want):
    y=decode(n,o)
    drift=np.minimum(9.,abs(o[:,:,36]))
    settle=np.maximum(0.,.966-o[:,:,10])
    local=losses(n,y,want)
    a=np.sum(local**2,axis=-1)**.5
    cost=np.mean(a,axis=-1)+.41*np.max(a,axis=-1)
    cost+=.121*np.max(drift,axis=1)+3.13*np.max(settle,axis=1)
    cost+=np.sum(x**2*np.arange(1,1+x.shape[1])[None,:,None]**1.8,axis=(1,2))*.38
    return cost
def optimize(n,s,p=None,loops=3,k=8,start=None,debug=False):
    if p is None:p=fixed(n)
    u=grid(k);m=len(u)
    g=goal(n,p,s,u)
    x=np.zeros((3,len(active))) if start is None else start.copy()
    ar=axes(u,len(x))
    o=render(n,s,p,x[None],k)
    v=penalty(n,x[None],o,g)[0]
    if debug:print('init',v,dev(n,o[0]).round(1),db(o[0,:,1]).round(1))
    def log():return (x,o[0],v,g)
    hist=[log()]
    L=len(active)
    for h in range(loops):
        if v<.45:break
        # A simultaneous, uniform perturbation at every interior point
        # gives a local Jacobian. A sinusoidal basis constrains smoothness.
        dim=min(7,L)
        delta=.133 if h==0 else .074
        bump=np.zeros((2*dim,m,L))
        for j in range(dim):
            bump[2*j,:,j]=-delta
            bump[2*j+1,:,j]=delta
        q=(ar@x)+bump
        rows=base_curve(p,s,np.tile(u,len(q)),q.reshape((-1,L)))
        ans=examine(n,rows,264).reshape(len(q),m,-1)
        # Limit derivatives when a sample crossed an oscillation threshold.
        y=decode(n,o)
        error=losses(n,y,g)[0]
        level=decode(n,ans)
        r=losses(n,level,g)-error[None]
        diff=r[1::2]-r[::2]
        a=np.abs(r[1::2]).sum(-1)
        b=np.abs(r[::2]).sum(-1)
        diff=np.where((a>2*b+2.)[...,None],-2*r[::2],diff)
        diff=np.where((b>2*a+2.)[...,None],2*r[1::2],diff)
        deriv=np.clip(diff/(2*delta),-9.,9.)
        # Linearized least squares step with curvature and movement cost.
        A=np.einsum('drf,rb->rfbd',deriv,ar).reshape(m*5,len(x)*dim)
        w=np.repeat(np.arange(1,len(x)+1)**1.04,dim)
        A=np.vstack([A,np.diag(w)*1.41,np.eye(len(w))*.8])
        rhs=np.r_[error.ravel(),w*x[:,:dim].ravel()*1.41,np.zeros(len(w))]
        dx=np.zeros_like(x)
        dx[:,:dim]=-np.linalg.lstsq(A,rhs,rcond=.001)[0].reshape(len(x),dim)
        trials=x+np.array([.49,1.,1.35])[:,None,None]*dx
        pred=render(n,s,p,trials,k)
        score=penalty(n,trials,pred,g)
        i=np.argmin(score)
        if score[i]<v:
            x=trials[i];v=score[i];o=pred[i:i+1]
            hist.append(log())
        if debug:print(h,'trial',score.round(3),'F',dev(n,o[0]).round(1),'L',db(o[0,:,1]).round(1),flush=True)
        if h>0 and score[i]>=v+.12:break
    return hist
def file(n,s):return dest/f'arc{n}-{s}.npz'
def run(tasks,workers=3):
    def work(pair):
        n,s=pair
        if file(n,s).exists() or not (dest/f'r{n}-2.npz').is_file():return
        p=fixed(n)
        track=optimize(n,s,p)
        x,o,v,g=track[-1]
        z=render(n,s,p,x[None],24,307)[0]
        d=dev(n,z)
        np.savez(file(n,s),x=x,o=o,g=g,v=v,z=z)
        print('%d %d %.3f→%.3f  cents %6.1f dB %4.1f maxrise %d'%(n,s,track[0][2],v,max(abs(d)),
              min(np.diff(db(z[:,1]))),max(z[:,5])),flush=True)
    with ThreadPoolExecutor(workers) as pool:list(pool.map(work,tasks))
if __name__=='__main__':
    first=[54,57,56,53,55,58,65,82]
    notes=[int(q) for q in sys.argv[1:]] or first+[n for n in order if n not in first]
    run([(n,s) for n in notes for s in [1,0]])

"""Apply a library of corrective movements at the instant the player feels
a stable but misplaced note. Read-only measurements never set a solver state."""
from sense import *
from ctypes import c_void_p,c_double,c_int
assay.tape.retry.argtypes=[c_void_p,c_int,c_int,c_int,c_int,c_void_p,c_int,c_double,c_int,c_void_p,c_int,c_void_p,c_void_p]
assay.tape.retry.restype=c_int
def respond(task,x,ms=122):
    m,n,a,d,gap,before,seed,effort,mot,air=task[:10]
    m,n,gap,before,seed=map(int,[m,n,gap,before,seed])
    pre=table([{**quickly(m,a,effort),'motion':mot,'air':air}])
    post=table([{**quickly(n,d,effort),'motion':mot,'air':air}])
    x=np.ascontiguousarray(x,dtype=float)
    assert x.shape==(len(x),8)
    t=np.arange(-46,ms,4);y=np.zeros((len(x),len(t),12),np.float32)
    u=np.zeros(5)
    ok=assay.tape.retry(pre.ctypes.data,m,before,gap,seed,post.ctypes.data,n,
        hz_of(n),ms,x.ctypes.data,len(x),y.ctypes.data,u.ctypes.data)
    if not ok:return t,y,u
    assert np.isfinite(y).all()
    return t,y.astype(float),u
def caseset():
    c=collect()
    z=np.load(dest/'fxA.npz')['x']
    return c[z[:,0,0]==0]
def scenarios():
    c=caseset()
    r=[]
    for i,row in enumerate(c):
        t,y,s=respond(row,np.array([[.14,47.,-.023,-.136,0.,0.,0.,0.]]))
        print(i,int(row[1]),row[3].round(2),int(s[0]),s[1],s[2],stats(t,y)[0].round(2))
        r.append(s)
    np.save(dest/'triggers.npy',r)
def score(t,y):
    a=stats(t,y);ok=(abs(a[:,0])<34.)&(a[:,1]>.19)&(a[:,2]>.912)
    bad_level=np.maximum(0.,-14.-a[:,4])
    return np.c_[ok,a[:,3],bad_level,a[:,0],a[:,1],a[:,2]]
bounds=np.array([[.022,23.,-.192,-.57,-.423,0.,-.169,-.083],
                 [.345,69.,.213,.173,.207,.88,.164,.068]])
width=np.array([.064,9.3,.073,.181,.141,.227,.051,.028])
def pilots(n=132,seed=3182):
    g=np.random.default_rng(seed)
    x=np.tile([.166,43.,-.023,-.168,-.055,.16,0.,0.],(n,1))+g.normal(size=(n,8))*width
    z=n//5
    x[:z,0]=np.linspace(.045,.306,z)
    x[:z,1:]=[44.,-.023,-.136,0.,0.,0.,0.]
    return np.clip(x,*bounds)
def trial(name='recover',workers=6,batch=132):
    x=pilots(batch)
    def job(item):
        i,task=item
        path=dest/f'{name}{i}.npz'
        if path.exists():return
        t,y,v=respond(task,x)
        r=score(t,y)
        np.savez(path,x=x,r=r,v=v,task=task)
        print(i,int(task[1]),round(task[3],2),int(v[1]),int(r[:,0].sum()),flush=True)
    with ThreadPoolExecutor(workers) as pool:list(pool.map(job,enumerate(caseset())))
def dataset(name='recover'):
    sources=[np.load(f) for f in sorted(dest.glob(name+'[0-9]*.npz'))]
    return sources[0]['x'],np.array([z['task'] for z in sources]),np.array([z['r'] for z in sources]),np.array([z['v'] for z in sources])
def rank(x,r):
    c=21.*(1.-r[:,:,0])+r[:,:,1]*.046+.19*r[:,:,2]+.034*np.clip(abs(r[:,:,3]),0.,65.)
    effort=np.mean(((x-[.138,39.,-.012,-.092,-.02,0.,0.,0.])/width)**2,axis=1)
    return .245*effort+c.mean(axis=0)
if __name__=='__main__':trial()

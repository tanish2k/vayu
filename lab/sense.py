"""Paired trials of delayed assistance. The reference and tactile response
share identical air, lip motion and hand tremor up to the first correction."""
from links import *
import runs
def reflex(task,levels=(0.,1.),ms=371,precise=False):
    m,n,a,d,gap,before,seed,effort,mot,air=task[:10]
    m,n,gap,before,seed=map(int,[m,n,gap,before,seed])
    get=standard if precise else quickly
    old={**get(m,a,effort),'motion':mot,'air':air}
    post={**get(n,d,effort),'motion':mot,'air':air}
    rows=[{**post,'reflex':q} for q in levels]
    t,(y,w)=assay.curve(old,rows,n,n,ms,seed,m,before+gap,gap,sense=True)
    v=rate(t,y)
    return t,y,v,w
def measure(t,y,v,w):
    def at(a):return rate(t[t<a],y[:,t<a])[:,0]
    return np.c_[v[:,:4],w,at(108),at(166),at(211),at(311)]
def assess(task,**kw):return measure(*reflex(task,**kw))
def tests(z,name='sensor',workers=5,**kw):
    path=dest/f'{name}.npz'
    with ThreadPoolExecutor(workers) as pool:r=np.array(list(pool.map(lambda q:assess(q,**kw),z)))
    np.savez(path,tasks=z,x=r)
    return r
def compare(r,z,rows=8):
    old=r[:,0,0]>0;new=r[:,-1,0]>0;flag=r[:,-1,4]>0
    print('N',len(old),'unresolved',sum(~old),'now',sum(~new),'recover',sum(~old&new),'harm',sum(old&~new),'actions',sum(flag),'unnecessary',sum(flag&old))
    for q,x in list(zip(z[flag|~old],r[flag|~old]))[:rows]:
        print('%2d>%2d %.2f>%.2f gap %3d'%(tuple(q[:5])),
            'cycles',int(x[-1,4]),'last',int(x[-1,6]),'ms',round(x[0,1]),'>',round(x[-1,1]),'ok',x[-1,[10,11,12,13,0]].astype(int))
def focused():
    z=result('first')
    q=z[z[:,10]<1]
    r=tests(q,'focusA')
    compare(r,q,22)
def challenge(name='sensor',count=33,workers=6,seed=39311,**kw):
    z=np.array([q for n in range(52,83) for q in cases(n,count,seed,'across')])
    a=tests(z,name,workers,**kw)
    compare(a,z)
if __name__=='__main__':focused()
def collect():
    z=result('first')
    v=z[z[:,10]==0,:10]
    q=np.load(dest/'mech1.npz')
    v=np.vstack([v,q['tasks'][q['x'][:,0,0]==0,:10]])
    return v
def margins():
    v=collect()
    levels=np.arange(0,1.01,.091)
    r=tests(v,'fxA',levels=levels,workers=5)
    for q,y in zip(v,r):
        if y[0,0]:continue
        n=int(q[1]);p=quickly(n,q[3],q[7]);a=p['hz']/hz_of(n)
        print('%2d>%2d old%4.2f new%4.2f w%.3f err %4.0f '%(int(q[0]),n,*q[2:4],a,y[0,1]),
              ''.join('1' if s else '.' for s in y[:,0]),flush=True)
def replay(task,feedback=1.,hold=595):
    m,n,a,d,gap,before,seed,effort,mot,air=task[:10]
    m,n,gap,before,seed=map(int,[m,n,gap,before,seed])
    first=table([{**quickly(m,a,effort),'motion':mot,'air':air}])[0]
    second=table([{**quickly(n,d,effort),'motion':mot,'air':air,'reflex':feedback}])[0]
    at=before+gap
    x=np.empty((at+hold+241,len(keys)))
    x[:at]=first;x[at:]=second
    x[before:at,0]=0.;x[at+hold:,0]=0.
    events=np.full(len(x),-999,np.int32)
    events[0]=m;events[before]=0;events[at]=n;events[at+hold]=0
    return at,*live_render(x,events,seed)
def compare_ear(name='mech2',target=True,tag='checks'):
    q=np.load(dest/f'{name}.npz')
    u=q['x']
    v=q['tasks'][(u[:,0,0]==float(target))&(u[:,1,4]>0)]
    out=[]
    for j,r in enumerate(v):
        for mode in (0.,1.):
            at,y,z=replay(r,mode)
            y=y[max(0,48*(at-113)):(at+658)*48]
            y[-2131:]*=np.linspace(1.,0.,2131)[:,None]
            y[:964]*=np.linspace(0.,1.,964)[:,None]
            if not mode:pair=y
            else:
                y=np.vstack([pair,y])
                out.append(.604*y/abs(y).max())
        print(j,*r[:2].astype(int),round(r[3],2),flush=True)
    sf.write(cache/f'{tag}.wav',np.vstack(out),fs)

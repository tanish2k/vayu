"""Refine late pressure, opening and stiffness for a sustained release."""
from sustain import *
def evaluate(n,st,x,duration=None,effort=1.,motion=0):
    duration=duration or [499,357,235][st]
    w,y=watch(n,st,x,duration,effort,motion)
    ref=np.interp(w,[0,.085,.21,.38,.53,.65,.75,.89,1.05],
               [0,-.6,-2.9,-6.3,-10.,-15.,-23.,-41.,-63.])
    # At very quick releases the homogenous response of the air column is
    # still audible long after the player stops injecting power.
    if duration<300:ref=np.maximum(ref,np.interp(w,[.0,.17,.4,.56,.69,.82,1.13],[0,-1.8,-5.9,-9.,-15.,-24.,-51.]))
    pitch=y[:,:,0]
    a=y[:,:,1];h=y[:,:,2]
    # A weak upward drift is typical as the player supports the final sound.
    diff=abs(pitch-np.clip(w,0,1)*12.)
    active=np.clip((np.minimum(h,a)+26)/16,0.,1.)*(w>.04)
    shift=(np.minimum(diff,100)*active).sum(1)/np.maximum(1,active.sum(1))
    uneven=np.maximum(0.,np.abs(np.diff(pitch,axis=1))-4.)
    rough=np.max(uneven*active[:,1:],axis=1)
    high=np.max(diff*active,axis=1)
    ap=np.maximum(-39.,a);target=np.maximum(-39.,ref)
    residual=np.minimum(abs(ap-target)**1.32,60.)
    edge=np.maximum(0.,np.diff(ap,axis=1)-.71)
    bump=np.max(edge*active[:,1:],axis=1)
    wgt=np.interp(w,[-.1,.04,.22,.64,.86,1.12],[0.,.65,1.1,1.2,.28,.06])
    envelope=(residual*wgt).sum(1)/np.sum(wgt)
    extra=np.clip(shift-.9,0,15)*.34+np.clip(high-7,0,35)*.18+np.clip(rough-5,0,21)*.15
    deviation=np.mean(((x-nominal)/width)**2,axis=1)
    return envelope*.922+bump*.83+extra+.26*deviation
def adapt(n,st,batch=55,iters=6):
    g=np.random.default_rng(55111+st*201+n)
    src=recipe(n,st)['settings']
    old=np.array([src[k] for k in fields])
    def new(size):return g.normal(size=(size,len(old)))
    z=np.clip(old+new(batch)*width*.315,*bounds);z[0]=old;z[1]=nominal
    keep=19
    group=[]
    for i in range(iters):
        score=evaluate(n,st,z)
        if i==0:first=score[0]
        group.extend(list(zip(score,z)))
        group=sorted(group,key=lambda a:a[0])[:keep]
        x=np.array([a[1] for a in group])
        ids=(g.random((3,batch))**1.52*len(x)).astype(int)
        z=x[ids[0]]+(x[ids[1]]-x[ids[2]])*g.uniform(.14,.79,(batch,1))
        q=np.exp(-2.3*i/(iters-1))
        z=np.clip(z+width*new(batch)*(.184*q+0.009)*g.uniform(.16,1.43,(batch,1)),*bounds)
    x=np.vstack([old]+[a[1] for a in group])
    cost=[np.r_[first,[a[0] for a in group]]]
    for duration,scale in [(183,1.),([549,452,345][st],.963),([521,372,260][st],1.043)]:
        cost.append(evaluate(n,st,x,duration,scale,.29))
    cost=np.array(cost)
    weighted=np.array([.55,.09,.18,.18])@cost+.18*cost.max(0)
    m=weighted.argmin()
    print('%d.%d  %.2f -> %.2f (%d)'%(n,st,weighted[0],weighted[m],m),flush=True)
    return n,st,dict(zip(fields,x[m].round(6))),weighted[0],weighted[m]
def run(target):
    seq=[(n,st) for n in range(52,83) for st in range(3)]
    out=[]
    with ThreadPoolExecutor(8) as pool:
        for res in pool.map(lambda item:adapt(*item),seq):
            out.append(res)
            Path(target).write_text(json.dumps([r[:3] for r in out],indent=1))
    print('Median objective',np.median(np.array([v[-2:] for v in out]),axis=0),flush=True)
if __name__=='__main__':run('lab/cache/release-2.json')

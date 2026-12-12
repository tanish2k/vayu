"""Find a release along a fixed sound-producing branch by direct simulation."""
from assay import *
# Muscle changes, fractional except for the aperture and forward posture.
params_end=['taper','endHzA','endHzB','endGapA','endGapB','endStretch','endLean','endQ']
initial=np.array([.413,.039,.026,-.039,-.021,.024,.08,.056])
width=np.array([.438,.057,.065,.084,.091,.077,.195,.203])
bounds=np.array([[-.839,-.169,-.201,-.386,-.362,-.195,-.543,-.464],
                  [.99,.206,.23,.179,.211,.244,.62,.454]])
def movement(x):return dict(zip(params_end,x))
def assess(n,s,pose,x,dur=None,effort=1.,motion=.096,seed=770,before=309):
    dur=dur or int([498,361,227][s])
    b={**pose,'pressure':pose['pressure']*effort,'release':dur,
        'hz':pose['hz']*(1.+pose.get('flex',0.)*(effort-1.)),
        'vibrato':.022*motion,'motion':motion}
    t,y=finish(n,s,[movement(row) for row in x],ms=dur+48,before=before,seed=seed,posture=b)
    return t/dur,y
def score_end(n,s,x,t,a,stats=False):
    ref=(t>-.174)&(t<0)
    p=a[:,:,0]
    signal=a[:,:,2]-np.median(a[:,ref,2],axis=1,keepdims=True)
    cup=a[:,:,3]-np.median(a[:,ref,3],axis=1,keepdims=True)
    energy=a[:,:,4]
    # Aiming for a steady decrescendo about 0.43 times the length of the
    # command from -3 to -20 dB. The room has its own tail.
    goal=np.interp(t,[-1.,.0,.156,.314,.479,.59,.688,.778,.868,1.01],
                       [0.,0.,-.73,-2.88,-6.14,-9.18,-14.2,-24.,-42.,-66.])
    importance=np.interp(t,[.0,.142,.376,.73,.89,1.],[0.,.64,1.11,1.,.316,.076])
    # More weight near the end of the playable tone, before the room takes over.
    L=np.maximum
    s0=L(signal,-37.)
    edge=abs(s0-L(goal,-37.))
    env=(np.minimum(60.,edge**1.279)*importance).sum(1)/importance.sum()
    wanted=np.clip(t,0.,.86)*10.
    audible=np.clip((np.minimum(signal,cup)+29.)/17.,0.,1.)*(t>.04)
    lack=np.maximum(0.,.145-energy)*audible
    cents=abs(p-wanted)
    med=(np.minimum(cents,121.)*audible).sum(1)/np.maximum(1.,audible.sum(1))
    peak=(np.minimum(cents,188.)*audible).max(1)
    rough=(np.maximum(0.,abs(np.diff(p,axis=1))-1.6)*audible[:,1:]).max(1)
    late=np.max(s0*(t>.712)-45.*(t<=.712),axis=1)
    growth=np.max(np.maximum(0.,np.diff(s0,axis=1)-.29) * (t[1:]>.03),axis=1)
    lift=np.maximum(0.,(signal[:,t>.04]).max(1)-.841)
    tilt=np.mean(((x-initial)/width)**2,axis=1)
    z=.95*env+.282*np.minimum(med,42.)+.15*np.clip(peak-7.,0.,85.)
    z+=.106*np.clip(rough-2.1,0.,53.)+.327*np.maximum(0.,late+14.)
    z+=.461*growth+1.145*lift+1.29*tilt+31.*lack.max(1)
    if stats:return np.c_[z,env,med,peak,rough,growth,late,lift,tilt]
    return z
def population(n,s,p,ms=None,batch=50,cnt=5,seed=653221):
    g=np.random.default_rng(seed+n*7+s)
    z=np.clip(initial+width*g.standard_normal((batch,len(width))),*bounds)
    z[0]=initial;z[1]=np.zeros(len(width))
    bank=[];x=[];log=[]
    for j in range(cnt):
        t,y=assess(n,s,p,z,ms)
        v=score_end(n,s,z,t,y,True)
        x.extend(z);bank.extend(v[:,0]);log.extend(v)
        ids=np.argsort(bank)[:14]
        pool=np.array(x)[ids]
        a,b,c=(g.random((3,batch))**1.4*len(pool)).astype(int)
        q=1.-j/(cnt-1)
        z=pool[a]+(pool[c]-pool[b])*g.uniform(.0,.68,(batch,1))
        z=np.clip(z+width*(.195*q**2+.032)*g.normal(size=z.shape),*bounds)
        if __name__=='__main__':print('cycle',j,'best',np.round(log[ids[0]],2),flush=True)
    ids=np.argsort(bank)
    return np.array(x)[ids],np.array(log)[ids]
def test(n,s):
    p=pose(n,s)
    x,sc=population(n,s,p,ms=341,batch=35,cnt=6)
    print(np.round(x[0],4),np.round(sc[0],3))
    np.savez(cache/f'end{n}-{s}.npz',x=x,sc=sc)
    t,a=finish(n,s,[movement(x[0])],posture=p,before=694)
    report(t,a,step=14)
if __name__=='__main__':test(58,0)

"""Search contact preparation and the first seconds of air-column feedback."""
from assay import *
from firmer import picked
params_in=['beginP','beginSag','beginGap','beginHz','beginQ','beginStretch','beginLean']
width=np.array([.18,.132,.098,.071,.161,.075,.17])
bounds=np.array([[.104,-.391,-.192,-.14,-.444,-.162,-.51],
                 [1.04,.29,.282,.181,.402,.20,.543]])
def initial(s):
    return np.array([[.537,-.027,-.008,.049,.051,.041,.051],
        [.625,-.023,-.018,.025,.013,.018,.06],
        [.741,.036,-.009,.008,.004,.003,.026]][s])
def movement(x):return dict(**dict(zip(params_in,x)),voiceOn=1.)
def assess(n,s,p,x,attack=None,effort=1.,motion=.11,seed=770,before=54):
    dur=attack or int(p['attack'])
    b={**p,'pressure':p['pressure']*effort,'attack':dur,'voiceOn':1.,
        'hz':p['hz']*(1.+p.get('flex',0.)*(effort-1.)),'vibrato':.121*motion,'motion':motion}
    t,y=start(n,s,[movement(row) for row in x],ms=dur+136+round(p.get('leadIn',0)),
        before=before,seed=seed,posture=b)
    return t,y
def score_on(n,s,x,t,a,dur,stats=False):
    f=hz_of(n)
    # Quiet breath takes more time to speak. Increase the support of
    # the target growth interval for a deliberate attack.
    offset=10.+max(0.,58.-n)*.7
    u=np.maximum(0.,(t-offset)/dur)
    ref=np.interp(u,[0.,.1,.23,.41,.643,.801,1.,1.22,1.61,2.05],
                    [-48.,-38.,-27.,-15.,-8.,-4.5,-2.,-.633,0.,0.])
    if dur<98:
        ref=np.interp(u,[0.,.214,.391,.626,.961,1.24,1.65,2.1],
                    [-44.,-33.,-24.,-15.,-7.,-2.,-.38,0.])
    w=np.interp(u,[0.,.12,.3,.72,1.02,1.4,1.77,2.28],[.08,.19,.49,1.,1.,.735,.393,.148])
    p=a[:,:,0]
    gain=np.median(a[:,-12:,2],axis=1)
    signal=a[:,:,2]-gain[:,None]
    cup=a[:,:,3]-np.median(a[:,-12:,3],axis=1,keepdims=True)
    energy=a[:,:,4]
    enderr=abs(np.median(p[:,-9:],axis=1))
    audible=np.clip((np.minimum(signal,cup)+26.)/16.,0.,1.)*(t>6.)
    incoherent=np.maximum(0.,.228-energy)*audible
    # Permit a small breath scoop and local pitch excursions in weak sound.
    desired=np.interp(u,[0,.38,.76,1.3],[-17.,-8.,-2.,0.])
    detune=abs(p-desired[None,:])
    high=(np.minimum(detune,175.)*audible).max(1)
    pitch=(np.minimum(detune,157.)*audible).sum(1)/np.maximum(1.,audible.sum(1))
    movement=np.clip((np.diff(signal,axis=1)-7.7),0.,12.)*audible[:,1:]
    wobble=np.minimum(np.maximum(0.,signal-1.88),10.).max(1)
    extra=np.minimum(np.maximum(0.,np.maximum(signal,-42)-np.maximum(-42,ref)-10.),13.)
    error=np.minimum(abs(np.maximum(signal,-33)-np.maximum(ref,-33))**1.21,50.)
    envelope=np.sum(w*error,axis=1)/w.sum()
    shape=np.mean(((x-initial(s))/width)**2,axis=1)
    late=(np.std(signal[:,-10:],axis=1)+np.minimum(39.,np.abs(db(target(n,s)[2])-gain)))
    z=.725*envelope+.166*np.minimum(pitch,64.)+.094*np.maximum(0.,high-14.)+.99*wobble
    z+=.5*extra.max(1)+.203*movement.max(1)+.68*shape+53.*incoherent.max(1)
    z+=.391*late+np.clip(enderr-7.,0.,125.)*.49+193.*np.maximum(0.,.272-np.median(energy[:,-11:],axis=1))
    if stats:return np.c_[z,envelope,pitch,high,wobble,shape,late,enderr]
    return z
def population(n,s,p,batch=38,cnt=5,seed=195):
    g=np.random.default_rng(seed+n*7+s)
    start=initial(s)
    z=np.clip(start+width*g.standard_normal((batch,len(width))),*bounds)
    z[0]=start;z[1]=np.zeros(len(width))
    bank=[];x=[];log=[]
    for j in range(cnt):
        t,a=assess(n,s,p,z)
        v=score_on(n,s,z,t,a,p['attack'],True)
        x.extend(z);bank.extend(v[:,0]);log.extend(v)
        ids=np.argsort(bank)[:13]
        pool=np.array(x)[ids]
        a,b,c=(g.random((3,batch))**1.62*len(pool)).astype(int)
        q=1.-j/max(1,cnt-1)
        z=pool[a]+(pool[c]-pool[b])*g.uniform(.0,.768,(batch,1))
        z=np.clip(z+width*(.233*q**2+.033)*g.normal(size=z.shape),*bounds)
        if __name__=='__main__':print('cycle',j,'best',np.round(log[ids[0]],2),flush=True)
    ids=np.argsort(bank)
    return np.array(x)[ids],np.array(log)[ids]
def test(n,s):
    p=picked(n,s)
    x,sc=population(n,s,p,batch=36,cnt=5)
    print(np.round(x[0],4),np.round(sc[0],3))
    np.savez(cache/f'first{n}-{s}.npz',x=x,sc=sc)
    t,a=start(n,s,[movement(x[0])],posture=p,before=111)
    report(t,a,step=5)
if __name__=='__main__':test(58,0)

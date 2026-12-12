"""An individual player's emboûchure across the trumpet range.
Search one continuous family of shapes, keeping the anatomy shared. Target
resonances live only on this side of the synthesis / evaluation boundary.
"""
from atelier import *
from dataclasses import dataclass
dest=cache/'craft'
dest.mkdir(exist_ok=True)
order=[58,65,70,77,82,52,74,62,54,55,56,57,53,59,60,61,63,64,66,67,68,69,71,72,73,75,76,78,79,80,81]
def posture(n,s):
    p=typical(n,s)
    f=hz_of(n)
    u=(n-58)/12.;high=max(0.,n-74)/8.
    return {**p,'hz':(.893+.053*high+.02*u)*f,'pressure':p['pressure']*[1.,1.016,1.04][s],
        'gap':[-.017,-.046,-.071][s]+.012*u,'arch':.097-.033*u,
        'width':12.73-2.17*u+.38*(s-1),'thick':1.84-.214*u,'lean':1.118-.146*u,
        'depth':6.13-.953*u,'pivot':.986-.052*u,'stretch':1.116,'roll':.842,
        'quality':4.64+.32*u,'weight':1.086-.199*u,'contact':1.38,
        'axialMass':3.29-.244*u,'recruit':3.42,'channelArea':.927,'contraction':.823,
        'asym':.108,'mouth':51.-7.08*u,'tongue':.604+.128*u+.013*(s-1),
        'glottis':30.+s*9.8,'tonguePlace':.354+.061*u,'rimForce':7.16+3.71*u+1.52*s}
names=['hz','pressure','gap','lean','width','pivot','stretch','quality','weight','arch','contact','thick','roll','axialMass','tongue','glottis']
sel=[list(map(keys.__getitem__,plan(58,0)[1])).index(k) for k in names]
slots=[keys.index(k) for k in names]
def space(n,st):
    mid,ix,sg,lo,hi=plan(n,st)
    mid=table([posture(n,st)])[0]
    x=mid[slots]
    width=np.array([hz_of(n)*.103,x[1]*.196,.122,.278,1.147,.142,.087,.762,.147,
        .085,.462,.188,.111,1.11,.051,6.7])
    wide=np.minimum(x+width*2.7,hi[sel]);narrow=np.maximum(x-width*2.7,lo[sel])
    return mid,x,width,narrow,wide
def build(n,st,z):
    mid=table([posture(n,st)])[0]
    a=np.tile(mid,(len(z),1));a[:,slots]=z
    return a
def evalRows(n,st,z,ms=247,**options):
    a=build(n,st,z)
    for k,v in options.items():a[:,keys.index(k)]=v
    return quick(n,a,ms)
def cost(n,st,z,o,fine=.5):
    mid,x,w,lo,hi=space(n,st)
    a=build(n,st,z)
    v=score_fit(n,st,a[:,plan(n,st)[1]],o,fine)
    d=(z-x)/w
    penalty=np.mean(d*d*np.r_[.61,.81,.64,.78,1.,1.,1.,1.,1.,1.,1.15,1.45,1.48,1.53,1.72,1.51],axis=1)
    v+=1.17*penalty
    v+=.125*plus(0,o[:,5]-106)
    v+=26*plus(0.,o[:,3]-[.225,.321,.394][st])
    v+=np.abs(np.log(np.clip(o[:,3]/target(n,st)[3],.4,3.)))*.61
    v+=.25*plus(0.,(o[:,9]-157.))
    v+=4.*plus(0.,(.016-o[:,4])) if st==0 else 0.
    return v
def load(n,st,prefix='p'):
    d=np.load(dest/f'{prefix}{n}-{st}.npz')
    return d['x'],d['o'],d['v']
def draft(n,st,g,count=250):
    mid,x,w,lo,hi=space(n,st)
    candidates=[]
    for k in sorted(anchors,key=lambda k:abs(k-n)):
        if not (store/f'a{k}-{st}.npz').is_file() or abs(k-n)>4:continue
        # Start near a few poses from the exploratory, variable anatomy.
        points=np.load(store/f'a{k}-{st}.npz')['x'][::4,sel]
        _,center,width,*_=space(k,st)
        candidates += [x+(points-center)*(w/width)*h for h in [.46,.876]]
        if len(candidates)>=4:break
    for k in (n-1,n+1,n-2,n+2):
        if not (dest/f'p{k}-{st}.npz').exists():continue
        points=load(k,st)[0][::3]
        _,center,width,*_=space(k,st)
        candidates.extend([x+(points-center)*(w/width)*.924])
    gen=qmc.Sobol(len(x),seed=int(g.integers(1,2**31)))
    sample=ndtri(gen.random_base2(9))
    sample[:,11:]*=.644
    sample[:,4:11]*=.83
    m=max(88,count-sum(len(a) for a in candidates))
    return np.clip(np.vstack([x,x+w*sample[:m],*candidates]),lo,hi)
def rank(n,st,x,o,w,count,kappa=1.):
    v=cost(n,st,x,o,kappa)
    ids=np.argsort(v)
    chosen=[]
    for i in ids[:min(310,len(ids))]:
        if chosen and np.min(np.mean(np.abs(x[chosen]-x[i])/w,axis=-1))<.047:continue
        if v[i]>500:break
        chosen.append(i)
        if len(chosen)>=count:break
    if len(chosen)<count:chosen+=(list(ids[:count-len(chosen)]))
    return x[chosen],o[chosen],v[chosen]
def refine(n,st,g,x,o,rounds=6,pool=56,ms=247):
    _,center,w,lo,hi=space(n,st)
    f=hz_of(n)
    for j in range(rounds):
        t=j/(rounds-1)
        prev,resp,v=rank(n,st,x,o,w,19,.15+t*.77)
        a,b=(len(prev)*(g.random((2,pool))**1.94)).astype(int)
        fold=g.random((pool,1))**2*.623
        fold[:pool//3]=0
        # Include parents moved together toward a common anatomical centre.
        z=prev[a]*(1.-fold)+prev[b]*fold
        z+=(center-z)*g.random((pool,1))**5*.158
        noise=w*(.313-.249*t)*g.normal(size=z.shape)
        noise[:,:1]*=.62;noise[:,11:]*=.577
        noise[:pool//4]*=.094
        z+=noise
        delta=1.-((1.-fold[:,0])*resp[a,0]+fold[:,0]*resp[b,0])/f
        z[:,0]+=np.clip(delta,-.038,.038)*g.uniform(.84,6.83,pool)*z[:,0]
        z=np.clip(z,lo,hi)
        x=np.r_[x,z];o=np.r_[o,evalRows(n,st,z,ms)]
    return rank(n,st,x,o,w,46)
def initial(n,st):
    g=np.random.default_rng(29611+n*19+st*739)
    x=draft(n,st,g)
    o=evalRows(n,st,x)
    x,o,v=refine(n,st,g,x,o)
    np.savez(dest/f'p{n}-{st}.npz',x=x,o=o,v=v)
    return x,o,v
def conduct(prefix='p',routine=initial):
    t=time.perf_counter()
    for n in order:
        for st in [0,1,2]:
            if (dest/f'{prefix}{n}-{st}.npz').is_file():continue
            x,o,v=routine(n,st)
            print('%d s / %d %s %.2f'%(round(time.perf_counter()-t),n,styles[st],v[0]),end=' ')
            glance(n,o[:1]);sys.stdout.flush()
if __name__=='__main__' and 'range' in sys.argv:conduct()

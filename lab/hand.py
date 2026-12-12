"""Fit an airy live onset to the first tube, using coupled rim pressure."""
from articulation import *
from ctypes import CDLL,c_void_p,c_int
from scipy.stats.qmc import Sobol
from time import perf_counter
lib=CDLL('build/hand.dylib')
lib.blow.argtypes=(c_void_p,c_int,c_int,c_int,c_int,c_void_p,c_void_p)
lib.blow.restype=c_int
keys=list(params)
def run(ms=689,on=44,off=-1,seed=73691,full=False,patch='line',**kw):
    body={**definitions()[patch],**kw}
    x=np.array([body.get(k,v) for k,v in params.items()],dtype=np.float64)
    out=np.empty((ms,16))
    y=np.empty((ms*48,3),dtype='float32') if full else None
    i=lib.blow(x.ctypes.data,ms,on,off,seed,out.ctypes.data,y.ctypes.data if full else None)
    if i:raise ValueError('Divergence after '+str(i))
    return (out,y) if full else out
def env(a):
    z=lambda x:smooth(x,5.)
    return np.sqrt(np.maximum(0.,z(a[:,1])-z(a[:,0])**2))
def db(x):return 10.*np.log10(x+1.e-15)
def tone(y,goal=234):
    # one millisecond steps with 19 ms Hann support
    w=np.hanning(19)
    n=len(y)//48
    z=(np.exp(2j*np.pi*goal/fs*np.arange(n*48))*y[:48*n]).reshape(-1,48).mean(1)
    m=np.convolve(z,w/w.sum(),'same')
    d=np.angle(m[1:]*m[:-1].conj())*(1000/(2*np.pi))
    return abs(m)*np.sqrt(2.),np.r_[0.,d]
default=dict(grip=1.,coordinate=1.,attack=356,release=697,leadIn=83,
      voiceOn=.87,shaping=.894,tonguing=.176,beginGap=.125,beginP=.518,
      beginSag=-.076,beginLean=.052,endLean=.114,endQ=.073,endHzA=-.003,
      endHzB=-.046,endGapA=.091,endGapB=.046,air=1.043,rimForce=7.35)
axes=dict(beginP=(.22,.926),beginSag=(-.39,.181),beginGap=(-.137,.236),
    beginHz=(-.147,.118),beginQ=(-.194,.266),beginStretch=(-.16,.131),beginLean=(-.41,.44))
def attempt(p,seed=73691,base=None):
    a,y=run(full=True,seed=seed,**{**default,**(base or {}),**p})
    cup=env(a);partial,dev=tone(y[:,0])
    level=db(smooth(a[:,7],11.))
    mouth=smooth(a[:,5],6.)
    final=np.median(cup[-108:-24])
    finalP=np.median(mouth[-108:-24])
    if not 420<final<1790:return np.full(17,900.)
    def first(thresh):
        m=np.flatnonzero(partial[44:-58]>thresh*final)
        return m[0] if len(m) else 577
    t2,t10,t33,t50,t80=[first(x) for x in (.028,.10,.33,.50,.80)]
    notes=slice(44+t10,44+t80)
    peak=level[-133:-21].mean()
    start=level[64:113].max()
    early=level[133:202].max()
    gate=slice(max(45,44+t10-23),44+t80+36)
    # Reject other resonances or isolated short pulses masquerading as a rise.
    extraneous=np.maximum(0.,cup**2-partial**2)**.5
    pair=np.percentile(abs(dev[notes]),85) if t80>t10 else 92.
    out=np.array([t2,t10,t33,t50,t80,t80-t10,
        np.std(np.diff(partial[gate])),peak,level.max()-peak,start,early,
        np.max(extraneous[gate]/final),
        np.percentile(partial[gate]/final,15),pair,
        mouth[44+t50]/finalP,mouth[44+t50-110]/finalP,np.min(level[44+t10:44+t80+1])-peak])
    return out
def merit(x):
    t2,t10,t33,t50,t80,rise,roll,core,accent,start,early,extra,lo,d,p,q,floor=x.T
    terms=np.stack([(t2-147)/58,(t10-208)/43,(t50-301)/45,(t80-384)/48,(rise-176)/39,
      (t33-t10-84.)/27.,(t80-t50-73.)/21.,np.maximum(0.,roll-5.3)/3.,
      np.maximum(0.,accent-2.)/1.1,(start+54)/6.,(early+43)/7.4,
      np.maximum(0.,extra-.34)/.066,(lo-.123)/.071,
      np.maximum(0.,d-5.)/1.85,(p-.777)/.11,(q-.467)/.17,(floor+19.)/5.])
    return np.sum(np.sqrt(1.+terms**2)-1.,axis=0)
def gen(k=12):
    x=Sobol(len(axes),scramble=True,seed=4256).random_base2(k)
    a,b=np.array(list(axes.values())).T
    return np.round(a+(b-a)*x,6)
def pose(v):return dict(zip(axes,v))
def check(group,seeds=(73691,),bases=({},)):
    definitions()
    rows=[]
    for base in bases:
      for seed in seeds:
        with ThreadPoolExecutor(7) as pool:
            rows.append(np.array(list(pool.map(lambda p:attempt(pose(p),seed,base),group))))
    return np.asarray(rows)
def run_all(k=12):
    s=perf_counter();a=gen(k)
    blocks=[]
    for i,x in enumerate(np.array_split(a,16)):
        m=check(x)[0]
        blocks.append(m)
        print(i,round(perf_counter()-s,2),float(merit(m).min()),flush=True)
    m=np.vstack(blocks)
    ids=merit(m).argsort()
    np.savez('build/reach.npz',p=a[ids],data=m[ids])
    ids=ids[:171]
    repeat=check(a[ids],(31,78219,68213),({},dict(pressure=1890),dict(pressure=2590)))
    cost=np.asarray([merit(row) for row in repeat])
    ix=(np.median(cost,axis=0)+.25*np.quantile(cost,.93,axis=0)).argsort()
    np.savez('build/held.npz',p=a[ids[ix]],data=repeat[:,ix],cost=cost[:,ix])
    print(cost[:,ix[:5]],a[ids[ix[:4]]])
if __name__=='__main__':run_all(int(sys.argv[1]) if sys.argv[1:] else 12)

def live(**options):
    return {**default,**dict(beginP=.885607,beginSag=-.136926,beginGap=-.006501,beginHz=.099103,
        beginQ=.246939,beginStretch=-.0925,beginLean=.05015),**options}
def trial_play(opts=None,seconds=6.32,seed=83813,name='hand1'):
    y,z,t=strike(seconds=seconds,seed=seed,**live(**(opts or {})))
    sf.write('lab/cache/'+name+'.wav',y,fs,subtype="PCM_24")
    return y,z,t

"""Calibrate physical gestures, never the pitch of a sound source.
Targets are observation summaries. The outputs are steady muscle settings."""
from trumpet import *
from reference import hz_of
from ctypes import c_double
import json,sys,time
tab=[7,5,6,3,1,2,0,7,5,6,3,1,2,0,6,3,1,2,0,3,1,2,0,1,2,0,6,3,1,2,0]
keys=list(params)
ctl=['hz','pressure','gap','lean','width','thick','quality','weight','asym','depth','arch','stretch','pivot','contact','mouth','tongue']
ix=[keys.index(k) for k in ctl]
dll=CDLL('build/fit.dylib')
dll.examine.argtypes=(c_void_p,c_int,c_int,c_double,c_void_p)
dll.examine.restype=None
def fingering(note):
    m=tab[note-52]
    return dict(valve1=m&1,valve2=(m>>1)&1,valve3=(m>>2)&1,loop3=276+{5:23,7:45}.get(m,0))
def simparams(note):
    return {**params,**brass,**fingering(note),'motion':0,'air':.32,'vibrato':0,'room':0}
def matrix(note,z):
    a=np.tile(np.array(list(simparams(note).values()),dtype=float),(len(z),1))
    a[:,ix]=z
    return a
def observe(note,z,ms=260):
    a=matrix(note,z);out=np.zeros((len(a),38))
    if len(a):dll.examine(a.ctypes.data,len(a),ms,hz_of(note),out.ctypes.data)
    return out
def packed(p):return np.array([p[k] for k in ctl])
def named(z):return dict(zip(ctl,z))
def prior(note,style=1):
    f=hz_of(note);t=np.clip((note-58)/24,0,1)
    # Frequency of the tissue on its own, subglottal pressure and shape.
    press=(1870+4900*t+440*(note-52)/30)*[.86,1.22,1.7][style]
    x=np.array([f*(.89+.03*t),press,.04-.025*t,1.13-.22*t,9.6-3.2*t,1.89-.6*t,4.05,1.05-.32*t,.095,4.4-1.0*t,.205-.14*t,1.15,.67,.88,50-15*t,.54+.31*t])
    width=np.array([f*.08,press*.16,.117-.061*t,.29,1.22,.31,.70,.176,.046,.47,.151-.084*t,.12,.182,.44,9,.135])
    return x,width
def clip(note,z,style=1):
    f=hz_of(note);x,w=prior(note,style)
    lo=[.57*f,.56*x[1],-.36,.32,4.1,.8,2,.56,.02,2.6,0,.78,.25,.22,20,.18]
    hi=[1.21*f,min(12500,1.45*x[1]),.38,2.2,13.5,2.92,6.2,1.7,.24,6,.85,1.48,1.14,2.6,85,.98]
    return np.clip(z,lo,hi)
def target(note,style):
    raw=json.loads(Path('lab/cache/iowa.json').read_text())
    rows=[v for v in raw if abs(v['note']-note)<2 and ['pp','mf','ff'][style]==v['dynamic']]
    if not rows:return target(note,1 if style!=1 else 0)
    h=np.median([v['h'] for v in rows],axis=0)
    # Warm close playing. Keep a somewhat stronger low end than the anechoic mic.
    freq=hz_of(note)*np.arange(1,len(h)+1)
    h=h+np.clip(8*np.log2(910/freq),0,10)
    h=h-np.max(h)
    cog=np.median([v['centroid'] for v in rows])*.91
    return h,cog
def score_batch(note,z,o,style,model=None,last=False):
    base,span=prior(note,style)
    h,cog=model or target(note,style)
    f=hz_of(note)
    ref=np.maximum(h[:14],-46)
    importance=np.array([2.,1.9,1.6,1.6,1.55,1.33,1.2,1,.93,.83,.77,.72,.52,.44])*np.clip((ref+52)/25,.12,1)
    err=abs(np.maximum(o[:,12:26],-46)-ref)
    spec=(err*importance).sum(1)/importance.sum()
    cents=1200*np.log2(np.maximum(.01,o[:,0])/f)
    st=abs(cents)*(.17 if last else .036)
    # Penalise unstable, breath-wasting, slow, or nonperiodic candidates.
    t=np.clip((note-58)/24,0,1)
    flow=.127+.015*style
    volume=[.163,.43,.98][style]*2**((note-58)/22)
    v=spec+.006*abs(o[:,2]-cog)+st+4*abs(o[:,10]-1)
    v+=.30*np.mean(((z-base)/span)**2,axis=1)+.025*np.maximum(o[:,5]-75,0)
    v+=np.maximum(0.,o[:,9]-123)*.074+.00075*np.maximum(0.,-o[:,7]-9500)
    v+=.89*abs(o[:,36])+.95*abs(db(o[:,1]/volume))/4.5+9*abs(o[:,3]-flow)
    v+=16*np.maximum(0,.041-o[:,3])+1.3*np.maximum(0,.10-o[:,4])
    v+=250*np.maximum(0,.90-o[:,10])+15*np.maximum(0,abs(o[:,36])-1.)
    v[o[:,0]<50]=1e4
    return v
def display(note,z,o,style):
    cents=1200*np.log2(o[0]/hz_of(note)) if o[0] else 999
    print('%2d %d %6.1f %+5.1fc lip %.1f P%4.0f %4.0fHz %+.1fdB %3.0fms %.3fL/s'%(note,style,o[0],cents,z[0],z[1],o[2],db(o[1]),o[5],o[3]),np.round(o[12:21]).astype(int),flush=True)
def fit(note,style=1,n=256,loops=5,save='fit',seed=17):
    g=np.random.default_rng(seed+note*7+style*282)
    base,span=prior(note,style)
    judge=target(note,style)
    def rand(n):return g.normal(size=(n,len(base)))
    z=clip(note,base+rand(n)*span,style)
    pool=np.empty((0,len(base)+38))
    for i in range(loops):
        out=observe(note,z)
        pool=np.r_[pool,np.c_[z,out]]
        scores=score_batch(note,pool[:,:len(base)],pool[:,len(base):],style,judge)
        pool=pool[np.argsort(scores)[:max(30,n//6)]]
        parents=pool[(g.random(n)**1.7*len(pool)).astype(int),:len(base)]
        z=clip(note,parents+rand(n)*span*(.52*(1-i/loops)+.075),style)
    # Fine tuning. Simulate a family with slightly different lip stiffness.
    pool=pool[:22]
    z=np.repeat(pool[:,:len(base)],11,axis=0)
    z[:,0]*=np.tile(np.linspace(.952,1.048,11),len(pool))
    out=observe(note,z,335)
    trims=z.copy();trims[:,0]*=1.008
    h=observe(note,trims,335)
    slope=(h[:,0]-out[:,0])/(trims[:,0]-z[:,0])
    corr=(hz_of(note)-out[:,0])/np.maximum(slope,.065)
    trims[:,0]=z[:,0]+np.clip(corr,-.022*z[:,0],.022*z[:,0])
    b=observe(note,trims,335)
    z=np.r_[z,trims];out=np.r_[out,b]
    scores=score_batch(note,z,out,style,judge,True)
    indices=np.argsort(scores)
    keep=[]
    for j in indices:
        if any(np.mean(((z[j]-z[k])/span)**2)<.0004 for k in keep):continue
        keep.append(j)
        if len(keep)>=28:break
    j=keep[0]; display(note,z[j],out[j],style)
    r=Path('lab/cache')/save
    r.mkdir(exist_ok=True)
    np.savez(r/f'{note}-{style}.npz',params=z[keep],metrics=out[keep],scores=scores[keep])
    return z[j]
if __name__=='__main__':
    demos=[(int(i),1) for i in sys.argv[1:]] or [(i,1) for i in [52,56,58,60,65,70,75,82]]
    with ThreadPoolExecutor(8) as pool:list(pool.map(lambda pair:fit(*pair),demos))

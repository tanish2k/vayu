"""Pressure, embouchure, colour and register search. This changes only physical targets."""
from velvet import *
from functools import lru_cache
from numpy import maximum as plus
cache=Path('lab/cache')
store=cache/'trials-bb'
store.mkdir(exist_ok=True)
anchors=[58,65,70,77,82,52,62,74,55,68,79,60,72,64,75,54,81]
styles=['pp','mf','ff']
def db(v):return 20.*np.log10(np.clip(v,1.e-10,1.e7))
def cents(v):return 1200.*np.log2(np.clip(v,.02,8.))
@lru_cache(2)
def corpus(name):return json.loads((cache/(name+'.json')).read_text())
def example(name,n,st):
    data=[s for s in corpus(name) if s['dynamic']==styles[st] and s['note']>=51]
    w=np.array([np.exp(-.33*(s['note']-n)**2) for s in data])
    w=w/w.sum()
    return np.dot(w,np.array([s['h'] for s in data])),w@np.array([s['centroid'] for s in data])
@lru_cache(128)
def target(n,st):
    f=hz_of(n);octaves=(n-58)/12.
    w=[.831,.61,.664][st]
    a,u=example('iowa',n,st)
    b,v=example('sol',n,st)
    # Below the lowest C trumpet sample interpolate its spectrum in frequency.
    if n<54:b=np.interp(np.arange(1,len(b)+1)*f/hz_of(54),np.arange(1,len(b)+1),b)
    h=a*(1.-w)+b*w;h-=h.max()
    # The 24-harmonic centroid is a limited-band comparison, particularly low down.
    cog=min(1820.+.59*f,(1.-w)*u+w*v)
    if n<63 and st==2:cog*=.86
    rms=[.151,.54,1.53][st]*2**(octaves*[.905,.801,.628][st])
    flow=[.116,.169,.221][st]*2**(-octaves*.22)
    return h,cog,rms,flow

def typical(n,st):
    v=base(n,st)
    f=hz_of(n);u=(n-58)/12.
    # Tightening the lips changes their suspended mass and contact.
    tight=[.95,1.,1.02][st]
    pressure=[1920.,3130.,5090.][st]*2**(u*[.862,.807,.676][st])
    if n<58:pressure+=(58-n)*[59,88,97][st]
    return {**v,'hz':f*(.979+.014*u),'pressure':min(11620.,pressure),
        'gap':[.0,-.031,-.061][st]+.019*u,'arch':.128-.024*u,
        'width':(11.68-1.83*u)*tight,'stretch':1.103-.011*u,'pivot':.943,
        'weight':1.173-.213*u,'channelArea':.863,'roll':.883,'contact':1.351,
        'thick':1.77-.194*u,'lean':1.126-.127*u,'quality':4.436,
        'axialMass':3.67,'depth':5.89-.89*u,'contraction':.824,'recruit':3.07,
        'asym':.097,'rimForce':7.03+3.67*u+1.46*st,'tonguePlace':.358+.071*u,
        'glottis':30.+st*9.,'air':.455,'room':0.,'motion':0.,'vibrato':0.}
def plan(n,st):
    ref,ix,sg,lo,hi=limit(n,st)
    mid=table([typical(n,st)])[0]
    x=mid[ix]
    sg[0]=x[0]*.112
    lo[1]=x[1]*.63;hi[1]=min(x[1]*1.548,12300.);sg[1]=x[1]*.212
    sg[9]=.119
    sg[20]=.103;sg[21]=.106
    return mid,ix,sg,lo,hi

def score_fit(n,st,x,o,fine=.22,guide=None):
    mid,ix,sg,lo,hi=plan(n,st)
    h,cog,rms,flow=target(n,st)
    f=hz_of(n)
    # Match the shape as well as the spectral centre of mass. Loud notes
    # include weaker harmonics further up the series.
    limit=np.array([-41.,-42.,-41.])[st]
    desired=plus(h,limit);got=plus(o[:,12:30],limit)
    w=(.39+1./(.44+.163*np.arange(len(h))))*np.clip((desired-limit+6)/18,.324,1)
    spec=np.mean(np.abs(got-desired)*w,axis=-1)/w.mean()
    center=abs(db(o[:,2]/cog))
    level=abs(db(o[:,1]/rms))
    distance=abs(cents(o[:,0]/f))
    timbre=spec+.584*center+.337*level
    v=timbre+.45*abs(db(o[:,3]/flow))+.076*plus(0,o[:,5]-[86.,71.,63.][st])
    v+=.039*plus(0,o[:,9]-134.)+.00031*plus(0,-o[:,7]-8800.)
    v+=73*plus(0.,.965-o[:,10])+80*plus(0.,o[:,10]-1.034)
    v+=.85*abs(o[:,36])+4.3*plus(0.,abs(o[:,36])-1.06)
    v+=.48*np.mean(((x-mid[ix])/sg)**2,axis=1)
    v+=.22*np.abs((x[:,1]-mid[ix][1])/sg[1])
    v+=.012*plus(0,340.-o[:,8])+.081*plus(0.,[4.,10.,14.][st]-100.*o[:,4])
    v+=.082*plus(0.,100*o[:,4]-43.)
    v+=(.046+.145*fine)*distance+.138*plus(0,distance-39.)
    if guide is not None:
        v+=1.62*np.mean(np.abs((x-guide)/sg),axis=-1)
    v[(o[:,0]<80)|(~np.isfinite(v))]=1.e5
    return v
def champion(n,st,ms=255,cycles=5,count=52,seed=152,total=256,save=True):
    mid,ix,sg,lo,hi=plan(n,st)
    def measure(z):
        a=np.tile(mid,(len(z),1));a[:,ix]=z
        return quick(n,a,ms)
    g=np.random.default_rng(seed+n+st*392)
    random=qmc.Sobol(len(ix),seed=seed+12*n+st*21)
    x=np.clip(mid[ix]+sg*ndtri(random.random(total)),lo,hi)
    o=measure(x)
    path=cache/f'vt{n}-{st}.npz'
    if path.is_file():
        d=np.load(path)
        x=np.r_[x,d['x'][:,ix]];o=np.r_[o,d['o']]
    for j in range(cycles):
        fine=j/max(1,cycles-1)
        merits=score_fit(n,st,x,o,fine)
        nd=np.argsort(merits)[:31]
        k=nd[(len(nd)*g.random(count)**2.15).astype(int)]
        l=nd[(len(nd)*g.random(count)**1.48).astype(int)]
        blend=g.random((count,1))**2*.53
        blend[:count//4]=0.
        z=x[k]+blend*(x[l]-x[k])
        # Move the free lip frequency toward the current slot. This is
        # a search heuristic and cannot tune an audio signal in the engine.
        err=np.clip(1.-o[k,0]/hz_of(n),-.041,.041)
        z[:,0]+=z[:,0]*err*(1.-blend[:,0])*g.uniform(1.1,6.,count)
        noise=g.normal(0,(.32-.242*fine),size=z.shape)*sg
        noise[:count//4]*=.086
        noise[:,0]*=.586
        z=np.clip(z+noise,lo,hi)
        x=np.r_[x,z];o=np.r_[o,measure(z)]
    v=score_fit(n,st,x,o,1.)
    ids=np.argsort(v)[:48]
    if save:np.savez(store/f'a{n}-{st}.npz',x=x[ids],o=o[ids],v=v[ids])
    return x[ids],o[ids],v[ids]
def main():
    t=time.perf_counter()
    for n in anchors:
        for st in [1,0,2]:
            if (store/f'a{n}-{st}.npz').is_file():continue
            x,o,v=champion(n,st)
            print('%d s / %d %s %.2f'%(round(time.perf_counter()-t),n,styles[st],v[0]),end=' ')
            glance(n,o[:1])
if __name__=='__main__' and 'anchors' in sys.argv:main()

def best(n,st,j=0,where=store):
    d=np.load(where/f'a{n}-{st}.npz')
    mid,ix,*_=plan(n,st)
    mid[ix]=d['x'][j]
    return dict(zip(keys,mid))
def excerpt(n=58,st=0,j=0,seed=37,t=1.633,lead=.122,tail=.55,**kw):
    from touch import action
    patch={**best(n,st,j),'motion':.761,'room':.33,'vibrato':.114,'air':.837,'aim':22.,
           'distance':.914,'gain':.153,**kw}
    x=score(t+tail,**patch)
    x[:int(lead*1000),keys.index('pressure')]=0
    x[round(t*1000):,keys.index('pressure')]=0
    return action(x,[(lead,t,n)],st,seed=seed,**kw)
def listen(rows,file='trybb',**kw):
    from measure import row,summary
    def solo(t):
        y,z=excerpt(*t,**kw)
        return y,z
    with ThreadPoolExecutor(6) as pool:takes=list(pool.map(solo,rows))
    out=[]
    for a,(y,z) in zip(rows,takes):
        peak=np.max(abs(y))
        print(a,'peak',round(float(peak),3),row(summary(y.mean(1).astype(float),fs)))
        out.append(y*(.68/max(.00001,peak)))
    sf.write(cache/(file+'.wav'),np.concatenate(out),fs,subtype='PCM_24')
    return takes

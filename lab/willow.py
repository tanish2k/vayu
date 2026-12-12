"""Design an original cylindrical two-register woodwind with a vent
and 18 chromatic holes. Upper notes use a small opening of the first tone
hole or the dedicated register key. All pitches are concert pitches."""
from reed import *
from touch import live_render,feel
import json
mouth={**cane,'caneArea':140,'caneHz':2050.,'throat':5.44,'quality':3.33,'width':14.1,'gain':.302,'aim':67,'vibrato':.026,'motion':.66,'air':.95}
stock=layout([43,134.8,148.1,162.2,177.3,191.8,207.4,224.3,241.7,259.6,279.3,299.4,321.3,343.7,367.2,392.4,419.1,447.2,478.3,525.4])
stock={**mouth,**stock,'vent0':1.55,'holes':1,'horn':0}
def simple(n,st=1,amt=1):
    r=(n-50)/18.
    h=(n-69)/13.
    pads=finger(n,stock)
    if 69<=n<=74:
        pads.update(lift0=0.,lift1=.133-(n-69)*.009)
    elif n>74:
        pads['lift0']=np.interp(n,[75,76,77,79,82],[.38,.44,.57,.89,.97])
    ht=n>=69
    u=(st-1)
    delta=np.interp(n,[50,62,68,69,72,74,76,79,82],[0,.02,-.036,.015,.045,.118,.074,.12,.237])
    force=.388+delta-u*.025
    # The player can control the effective gap in addition to bracing the reed.
    gap=[.236,.437,.635][st]-(.026+.043*h if ht else 0.)
    fraction=[.575,.654,.781][st]+(.085 if ht else .0)
    if ht and st==0:fraction=.728
    gap=max(.118,gap*amt)
    pressure=gap*11500*(1+.54*(force-.4))*fraction
    return {**pads,'pressure':pressure,'jaw':force,'gap':gap+.52*(force-.4),
            'tongue':.45+.14*(h if ht else r)+.09*ht,'vibrato':.031,'air':1.02}
def single(n,st=1,amt=1,seed=243519,duration=.62,pose=simple,**over):
    p={**pose(n,st,amt),**over}
    return synth(score(duration,**p),seed=seed,diag=True)
def metrics(y,z):
    y=y.mean(1).astype(float)
    a,d=spectrum(y,fs)
    f=pitch(a,d)
    pc=z[:,4].std()
    if pc<14 or f<1:return np.array([0,db(y.std()),pc,0,0,0,0,0,0,0,0])
    h=db(np.interp(np.arange(1,7)*f/d,np.arange(len(a)),a)/max(a))
    w=np.arange(len(a))*d
    c=(w@np.square(a))/np.sum(np.square(a))
    band=db(np.linalg.norm(a[w>4000])/np.linalg.norm(a))
    return np.array([f,db(y.std()),pc,c,band,*h])
def runone(job):
    n,st,amt,seed,duration,pose,over=job
    y,z=single(n,st,amt,seed,duration,pose,**over)
    return metrics(y[-7660:],z[-7660:])
def trials(ns=range(50,83),styles=range(3),amt=1.,seed=243519,duration=.62,pose=simple,quiet=False,**over):
    arr=[(n,st,amt,seed,duration,pose,over) for n in ns for st in styles]
    with ThreadPoolExecutor(8) as pool:data=np.array(list(pool.map(runone,arr))).reshape(len(ns),len(styles),-1)
    if not quiet:
        print('n     cents    dB  cup rms   CoG   upper   H2   H3')
        for n,can in zip(ns,data):
            print('%d '%n+' | '.join('%6d %4.0f %5d %5d %4.0f %4d %4d'%(round(cents(n,d[0])),*d[1:5],int(d[6]),int(d[7])) for d in can))
    return data
if __name__=='__main__':trials()

measured={'flexion':1,'caneK':6.64,'caneHz':1666.,'caneArea':83.,'quality':3.44,'facing':1.2558}
def flex(n,st=1,amt=1.):
    p={**simple(n,st,1.),**measured}
    # Effective force applied by the lower lip changes with register.
    alt=n>=69
    g=[.443,.674,.935][st]*amt
    ratio=[.626,.644,.709][st] if not alt else [.784,.824,.871][st]
    p['pressure']=g*p['caneK']*1e3*ratio*(1.+.54*(p['jaw']-.4))
    p['gap']=g+.52*(p['jaw']-.4)
    return p
def brief(ns=range(50,83),styles=range(3),pose=flex,**over):
    a=trials(ns,styles,pose=pose,quiet=True,**over)
    print('note     cents   dB  center   H2 H3')
    for n,ds in zip(ns,a):
        print(n,' '.join('  %5d %3d %5d %3d %3d'%(round(cents(n,d[0])),round(d[1]),int(d[3]),int(d[6]),int(d[7])) for d in ds))
    return a
def listen(ns,st=1,pose=flex,amt=1.,dur=.41,tail=.458,**over):
    a=np.vstack([score(dur,**{**pose(n,st,amt),**over}) for n in ns])
    pad=np.tile(a[-1,:],(round(1000*tail),1));pad[:,0]=0
    return study('birch',np.vstack([a,pad]))

def natural(n,st=1,amt=1.,length=None):
    alt=n>=69
    p={**simple(n,st,1.),**measured}
    tone=(n-69)/13.
    if alt:
        g=[.416,.599,.806][st]-tone*[.046,.129,.169][st]
        ratio=[.741,.794,.831][st]
        if n in (73,74,75,76):g+=.043
        if n>=79:ratio+=.043
        if n==74:p.update(lift1=.128)
    else:
        g=[.436,.651,.928][st]
        ratio=[.565,.616,.684][st]
    g*=amt
    p['pressure']=g*6640.*ratio*(1.+.54*(p['jaw']-.4))
    p['gap']=g+.52*(p['jaw']-.4)
    if length is not None:
        p['pressure']*=(25/length)**4
        p['freeSpan']=length
    return p
def design(loops=4):
    notes=range(50,83)
    span=np.full((len(notes),3),25.)
    gradient=np.zeros_like(span)
    old=None
    for step in range(loops+1):
        def pose(n,st,amt):return natural(n,st,amt,span[n-50,st])
        m=trials(notes,pose=pose,quiet=True,motion=0,vibrato=0,duration=.57)
        dev=cents(np.array(notes)[:,None],m[:,:,0])
        ok=np.abs(dev)<110
        print('step',step,'err',np.round(np.percentile(abs(dev[ok]),[50,90,100]),2),'fail',[(i+50,int(j),round(dev[i,j])) for i,j in np.argwhere(~ok)],flush=True)
        if step==loops:break
        if old is None:
            gradient[:]=np.interp(notes,[50,68,69,82],[-6,-12,-10,-13])[:,None]
        else:
            f=np.abs(span-was)>.025
            dg=(dev-old)/np.where(f,span-was,1)
            gradient=np.where(f&ok&(dg<0),np.clip(dg,-26.,-4.),gradient)
        old=dev.copy();was=span.copy()
        span=np.clip(span-.90*np.where(ok,dev,0.)/gradient,21.5,28.2)
    np.savetxt('build/rack.txt',span,fmt='%.5f')
    print('span',np.round(span,3),'err',dev.round(1))
    return span

def table():
    return np.loadtxt('build/rack.txt')
def calibrate(span,n,style,amt=1):
    p=natural(n,style,1.,span[n-50,style])
    # A live breath gesture combines blowing pressure and jaw opening.
    p['pressure']*=amt
    return p
def register_test(r,levels=(.86,.94,1.,1.07,1.14),seed=62311,dur=.62):
    for amt in levels:
        a=trials(range(50,83),pose=lambda n,s,w:calibrate(r,n,s,amt),duration=dur,seed=seed,quiet=True)
        dev=cents(np.arange(50,83)[:,None],a[:,:,0])
        fail=(np.abs(dev)>35)|(a[:,:,1]<-51)
        print('effort',amt,'err',np.round(np.percentile(abs(dev),[50,95]),2),'fail',[(int(i)+50,int(j),round(dev[i,j]),round(a[i,j,1])) for i,j in np.argwhere(fail)],flush=True)
def export(r):
    body={k:float(v) for k,v in {**stock,**measured}.items()}
    rows=[]
    for st in range(3):
        part=[]
        for n in range(50,83):
            p=calibrate(r,n,st,1.)
            for k in list(p.keys()):
                if k in body and k not in ('jaw','tongue','pressure','gap','freeSpan') and p[k]==body[k]:del p[k]
            part.append({k:round(float(v),8) for k,v in p.items()})
        rows.append(part)
    Path('data/willow.json').write_text(json.dumps({'body':body,'notes':rows},separators=(',',':')))

def read():
    return json.loads(Path('data/willow.json').read_text())
willow=read() if Path('data/willow.json').exists() else {}
def pose(n,s=1,amt=1.):
    j={**willow['body'],**willow['notes'][s][n-50],**feel[s]}
    j['pressure']*=amt
    return j
def play_seq(ns,s=1,amt=1.,seed=1497,dur=.422,tail=.719,gap=0,**over):
    d=int(round(dur*1000))
    tail=int(round(tail*1000))
    e=np.full(len(ns)*d+tail,-999,np.int32)
    x=np.empty((len(e),len(params)))
    for j,n in enumerate(ns):
        p=pose(n,s,amt)
        x[j*d:(j+1)*d]=score(.001,**{**p,**over})[0]
        e[j*d]=n
        if gap:
            e[(j+1)*d-gap]=0
            x[(j+1)*d-gap:(j+1)*d,0]=0
    if tail:
        x[-tail:]=x[-tail-1]
        x[-tail:,0]=0
        if not gap:e[-tail]=0
    return live_render(x,e,seed)
def audition(ns,st=1,**over):
    y,z=play_seq(ns,st,**over)
    print('rms',db(y.std()),'peak',abs(y).max(),'L',z[-1,12])
    sf.write('lab/cache/limb.wav',y,fs,subtype='PCM_24')
    return y,z
def slopes(x,n,k=1.25):
    # Estimate growth of the fundamental over a moving Fourier window.
    f=concert(n)
    N=int(k*fs/f)
    t=np.arange(len(x))
    dem=x*np.exp(-2j*np.pi*t*f/fs)
    cum=np.cumsum(dem)
    a=db(np.abs(cum[N:]-cum[:-N])*2/N)
    dt=np.arange(len(a))/fs
    return dt+N*.5/fs,a
def arrival(y,z,n,on=.6):
    dt,s=slopes(z[:,4],n)
    peak=np.median(s[(dt>.34)&(dt<on)])
    k=int(on*fs)
    if np.ptp(s[0:k])<5:return np.array([0]*5)
    last=np.argmax(s>=peak-6)
    earlier=np.where(s[:last]<peak-36)[0]
    start=earlier[-1] if len(earlier) else 0
    hold=np.where(s[k:]>=peak-6)[0]
    end=k+(hold[-1] if len(hold) else 0)
    stop=np.where(s[end:]<peak-36)[0]
    finish=end+(stop[0] if len(stop) else len(s)-end-1)
    return np.array([dt[last]*1000.,30*fs/max(1,last-start),1000*(dt[end]-on),30*fs/max(1,finish-end),z[start:last,3].mean() if start<last else 0.])
def evaluate(job):
    n,s,amt,seed,over=job
    y,z=play_seq([n],s,amt,seed=seed,dur=.61,tail=.69,**over)
    a=metrics(y[16800:28800],z[16800:28800])
    return np.r_[n,s,cents(n,a[0]),a[1],arrival(y,z,n,.61),abs(y).max()]
def validation(ns=range(50,83),styles=range(3),amt=1.,seed=41167,**over):
    with ThreadPoolExecutor(8) as pool:data=np.array(list(pool.map(evaluate,[(n,s,amt,seed,over) for s in styles for n in ns])))
    for s in styles:
        x=data[data[:,1]==s]
        f=(abs(x[:,2])>35)|(x[:,3]<-51)
        print('style',s,'bad',x[f,:4].round(1).tolist())
        print('err dB rise slope decay slope mouth peak',np.round(np.percentile(x[~f,2:],[10,50,90],axis=0),2))
    return data

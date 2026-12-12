"""Search under constraints on both pressure and motion, without a pitch servo."""
from session import *
from ctypes import c_double
from concurrent.futures import ThreadPoolExecutor
from scipy.stats.qmc import Sobol
from scipy.signal import find_peaks
from measure import db,pitch,spectrum
from etudes import warm,copper
from time import perf_counter
import sys,json
lib2=CDLL('build/surface.dylib')
lib2.audition.argtypes=(c_void_p,c_int,c_double,c_double,c_int,c_void_p,c_void_p)
lib2.audition.restype=c_int
def runpose(par,soft=1900,loud=2780,duration=.682,stride=6):
    x=np.array([par.get(k,v) for k,v in params.items()],float)
    rows=round(duration*96000/stride)
    a=np.zeros((rows,16),np.float32)
    q=np.zeros(6)
    j=lib2.audition(x.ctypes.data,rows*stride,soft,loud,stride,a.ctypes.data,q.ctypes.data)
    return a if not j else None,q
common=dict(tissue=1,airway=1,fieldModel=1,intake=62,glottis=32,corner=.135)
axes=dict(length=(1010,1085),radius=(5.65,8.48),cup=(1.18,2.62),throat=(1.78,2.81),
          neck=(4.,12.),hz=(183.,279.),gap=(-.135,.28),lean=(.62,1.91),width=(6.2,11.9),
          thick=(1.33,2.73),depth=(3.15,5.25),pivot=(.54,1.03),
          stretch=(.76,1.34),roll=(.62,1.14),axialMass=(1.45,5.8),recruit=(.32,4.5),
          quality=(2.45,5.2),weight=(.73,1.58),contact=(.4,1.45),asym=(.09,.32),
          arch=(.006,.294),wet=(.28,1.13),contraction=(.69,.99),channelArea=(.56,1.24),
          glottis=(18.,56.),mouth=(30.,58.),tongue=(.29,.79),tonguePlace=(.21,.75))
def configurations(k=12,axes=axes,seed=518):
    V=Sobol(len(axes),scramble=True,seed=seed).random_base2(k)
    s,t=np.array(list(axes.values())).T
    return [{**common,**dict(zip(axes,p))} for p in np.round(s+(t-s)*V,6)]
def analyse(x,s=16000):
    y=x.astype(float)
    p=y[:,2]
    rms=np.std(p)
    if rms<65:return
    a,df=spectrum(p,s)
    f=np.argmax(a[12:])*df+12*df
    if not 164<f<330:return
    k=round(f/df)
    l,m,r=np.log(a[k-1:k+2]+1e-15)
    f+=.5*df*(l-r)/(l+r-2*m)
    w=np.hanning(len(p))
    q=(np.exp(-2j*np.pi*f*np.arange(len(y))/s)*w/(.5*w.sum()))@y
    G=np.angle(q/q[2],deg=True)
    E=abs(q)
    b,dbin=spectrum(y[:,0],s)
    h=db(np.interp(f*np.arange(1,15),np.arange(len(b))*dbin,b)/(E[0]+1e-9))
    if not np.isfinite(h).all() or E[0]<.004 or h.max()>5:return
    rr=np.average(np.arange(len(b))*dbin,weights=b*b)
    return np.r_[f,db(E[0]),rr,rms,y[:,7].mean(),(y[:,3]<0).mean(),
                 E[[3,4,5,6,8]],G[[3,4,5,6,8]],np.ptp(y[:,4]),y[:,3].max(),h[1:]]
def test(p):
    a,q=runpose(p)
    if a is None:return
    f=analyse(a[-3056:])
    if f is None:return
    g=analyse(a[2600:5390])
    if g is None:return
    return np.r_[g,f,q]
def candidates(group,file,workers=8):
    start=perf_counter()
    rows=[];cfg=[]
    with ThreadPoolExecutor(workers) as pool:
        for i,x in enumerate(pool.map(test,group)):
            if x is not None:cfg.append(i);rows.append(x)
            if (i+1)%512==0:print(file,i+1,len(rows),round(perf_counter()-start,2),flush=True)
    np.savez('build/'+file+'.npz',cfg=np.array(cfg),rows=np.array(rows),poses=json.dumps(group))
if __name__=='__main__':candidates(configurations(int(sys.argv[1])),sys.argv[2])

def unpack(file):
    a=np.load('build/'+file+'.npz')
    group=json.loads(a['poses'].item())
    return [group[j] for j in a['cfg']],a['rows']

def residual(v,center=235.,timbre=0.,phase=5.):
    # Two pressure levels. The initial goals for the spectrum have a
    # tolerance about the cylinder clip. Use the order and proportions of
    # the motion as additional soft constraints, not exact brass targets.
    mod=lambda d: (d+180)%360-180
    m=np.array(v).reshape(-1,68)
    u,w=m[:,:31].T,m[:,31:62].T
    def score(x,j):
        f,db1,c,pm,q,t,h,A,B,s,flow,z,top,bottom,sw,total,travel,g=x[:18]
        rh0=[-14,-24,-28,-31,-33,-35,-40,-41,-40,-44,-46,-48,-50]
        rh1=[-8,-15,-18,-23,-26,-30,-36,-35,-35,-37,-39,-40,-42]
        goal=np.array([rh0,rh1][j])[:,None]+timbre
        harmonics=.67*(np.maximum(x[18:],-48.)-goal)/np.r_[4,5,6,6,7,7,8,9,9,10,11,11,12][:,None]
        return np.vstack([(f-center+(.75-j*1.7))/3.75,(db1-(-26+6*j))/4.2,(c-(269+j*55+timbre*6.))/45.,
                          (pm-(940+770*j))/680,(q-.107-.046*j)/.095,(t-.085-.076*j)/.119,
                          (np.minimum(g,.42)-.42)/.18,(np.maximum(g,2)-2)/.72,
                          .69*(.5*A/h-.46)/.23,.6*(.5*B/h-.34)/.23,
                          (np.maximum(travel,1.96)-1.96)/1.05,
                          mod(z+11)/24.,mod(top-63)/33.,mod(bottom-22)/39.,
                          mod(top-bottom-35)/25.,mod(sw-126)/33.,.87*mod(total-phase)/35.,
                          (np.minimum(.47,s/flow)-.47)/.4,harmonics])
    return np.vstack((score(u,0),score(w,1),(w[0]-u[0]-1.4)/2.75,(w[1]-u[1]-5.85)/2.25,
                      (w[2]-u[2]-45)/36.,(w[5]-u[5]-.055)/.084)).T
def merit(a,**kw):
    r=residual(a,**kw)
    return np.sum(np.sqrt(1.+r*r)-1.,1)
def describe(group,a,top=8,**kw):
    m=merit(a,**kw)
    ix=np.argsort(m)
    for j in ix[:top]:
        print('%4d %5.2f'%(j,m[j]),'  '.join(('%5.1f %3d %3d %4.2f %4.2f %3d %3d %3d %3d %3d H %3d %3d %3d'%tuple(a[j,t+np.r_[0:3,4,5,11:16,18:21]])) for t in [0,31]))
    print(group[ix[0]])
    return ix

"""Small-signal measurement of the actual audio operator for cup and throat.
The backbore in the comparison is estimated. Jackson & Scavone's Fig. 3
gives only the front 15 mm. Use a common cone in both models.
"""
from trumpet import *
from scipy.optimize import least_squares
import boundary
rho,c,rate=1.176,346.2,96_000
lib.isolate.argtypes=(c_void_p,c_int,c_void_p,c_void_p)
lib.isolate.restype=None
mid=dict(cup=1.445,profileCup=1,rimRadius=8.35,throat=1.83,neck=5.)
def document():
    import pymupdf
    with pymupdf.open('lab/cache/jackson.pdf') as d:
        s=d[8].get_drawings()
    a={}
    for i,name in [(38,'TMM'),(41,'FEM'),(42,'Observed')]:
        x,y=np.array([list(u[1]) for u in s[i]['items']]).T
        a[name]=(12000*(x-109.35)/183,(102.57-y)*50/28.27)
    return a
def observe(kw=mid,n=22400,nn=96000):
    p=score(.001,**kw)
    a=np.zeros((2,n,2),float)
    profile=np.zeros((17,2),float)
    lib.isolate(p.ctypes.data,n,a.ctypes.data,profile.ctypes.data)
    return profile,np.fft.rfft(a,nn,axis=1)[:,:nn//8+1].transpose(0,2,1)
def chain(f,x,r,load=None,loss=1.):
    """Conical TMM from short cylinders, viscothermal functions at each midpoint."""
    w=2j*np.pi*f[None,:]
    lengths=np.diff(x)[:,None]
    a=.5*(r[1:]+r[:-1])[:,None]
    A=np.pi*a**2
    b,g=boundary.response(a,f[None,:])
    Z=rho*(w+loss*(8.*boundary.visc/a**2+b))/A
    Y=A*(w+loss*g)/(rho*c*c)
    tan=np.tanh(lengths*np.sqrt(Z*Y))
    z=np.sqrt(Z/Y)
    h=np.full(len(f),1.e14+0j) if load is None else load
    for v,t in zip(z[::-1],tan[::-1]):
        h=v*(h+v*t)/(v+h*t)
    return h
def shank(f,length=65.,end=4.56,start=1.83,curve=.0,loss=1.):
    t=np.linspace(0.,1.,66)
    x=t*length*.001
    r=.001*(start+(end-start)*(t-curve*t*(1.-t)))
    return chain(f,x,r,loss=loss)
def mount(z,fields,scale):
    R=(z-scale)/(z+scale)
    (Z,t),(h,r)=fields
    return scale*(Z+h*t*R/(1.-r*R))
def points(f,db):
    i=find_peaks(db,prominence=4,distance=int(800/np.mean(np.diff(f))))[0]
    j=find_peaks(-db,prominence=4,distance=int(800/np.mean(np.diff(f))))[0]
    i=i[f[i]>800]
    return f[i],f[j],db[i],db[j]
def show(q):
    print('              first five peaks           first five dips')
    for name,(f,z) in q.items():
        i,j,a,b=points(f,z)
        print('%10s'%name,*[' '.join('%4d'%round(k) for k in p[:5]) for p in (i,j)],'Peak',a[:5].round(1))
def compare(kw=mid,length=65.,end=4.56,curve=0.):
    z=rho*c/(np.pi*kw['throat']**2*.000001)
    ref=rho*c/(np.pi*kw['rimRadius']**2*.000001)
    profile,field=observe(kw)
    f=np.arange(60,12001)
    a=shank(f,length,end,kw['throat'],curve)
    b=mount(a,field[:,:,f],z)
    p=profile.T
    x=np.linspace(0,p[0,-1],102)
    direct=chain(f,x,np.interp(x,p[0],p[1]),a)
    _,lump=observe({**kw,'profileCup':0,'neck':kw['neck']+4.})
    h=mount(a,lump[:,:,f],z)
    return {name:(f,db(abs(v)/ref)) for name,v in [('Distributed',b),('Analytic',direct),('Lumped',h)]}

def recover(kw=mid):
    # Backbore inferred from three low resonances of their *calculation*.
    # Keep the high resonances and observed curve separate.
    z=rho*c/(np.pi*kw['throat']**2*.000001)
    _,field=observe(kw)
    target=points(*document()['TMM'])
    pref=np.r_[target[0][:3],target[1][:3]]
    def response(x,h):
        aff=shank(h,*x[:2],kw['throat'],x[2])
        j=np.minimum(h.astype(int),11999)
        a=field[:,:,j]
        return abs(mount(aff,a+(field[:,:,j+1]-a)*(h-j),z)/1.e8)
    def measure(x):
        h=pref.copy()
        for step in (36,14,6,2,1):
            a=response(x,(h[:,None]+np.array([-step,0,step])).reshape(-1)).reshape(len(h),3)
            up,e,down=(a**np.array([-2.,-2.,-2.,2.,2.,2.])[:,None]).T
            h+=np.clip(.5*(up-down)/np.maximum(up-2*e+down,1.e-11),-1.95,1.95)*step
        return h
    def goal(x):
        return np.r_[(measure(x)-pref)/[9,12,18,14,22,29],(x-[68,4.56,0.])/[2, .36, .33]]
    a=least_squares(goal,[68.2,4.5,0.],diff_step=.002,bounds=([65,3.85,-.7],[71.,5.15,.7]),max_nfev=40)
    print(a.x,a.fun.round(2))
    return a.x

if __name__=='__main__':
    show({**document(),**compare(mid,*recover())})

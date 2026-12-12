from intake import *
import sys
from ctypes import c_double
from concurrent.futures import ThreadPoolExecutor
from scipy.stats import qmc
from scipy.ndimage import gaussian_filter1d
mod=CDLL('build/inspire.dylib')
mod.predict.argtypes=(c_void_p,c_int,c_void_p)
mod.predict.restype=None
def predict(p):
    p=np.ascontiguousarray(p,dtype=np.float64).reshape(-1,10)
    out=np.empty((len(p),1823))
    mod.predict(p.ctypes.data,len(p),out.ctypes.data)
    return out[:,:3],out[:,3:].reshape(-1,260,7)
freq=np.arange(1,261)*40.
def norm(p):
    return p/np.maximum(1.e-22,p.sum(-1,keepdims=True))
B=np.array([(freq>=a)&(freq<b) for a,b in zip(bands,bands[1:])],float).T
# Reference from median Iowa pauses. The absolute score is not perceptual.
target=np.array([-24.3,-15.1,-16.,-10.3,-2.5,-9.8,-11.8,-15.8,-19.2,-27.4])
def display(X):
    q=norm(X);h=10*np.log10(q@B+1e-16);center=q@freq
    peak=freq[np.argmax(gaussian_filter1d(X,.9,axis=-1),axis=-1)]
    return np.c_[10*np.log10(X.sum(-1)+1e-16),center,peak,h]
def estimate(p,show=False):
    p=np.atleast_2d(p)
    info,h=predict(p[:,:10])
    Q=info[:,0]*1e-3
    vel=Q[:,None]/(np.column_stack([p[:,1],info[:,1],p[:,0]])*1e-6)
    width=np.column_stack([.754*np.sqrt(p[:,1]),.619*np.sqrt(info[:,1]),p[:,10]])*.001
    strouhal=np.stack([.39+0.*Q,.56+0.*Q,p[:,11]],axis=1)
    freq0=np.maximum(430.,strouhal*vel/(width+.00015))
    onset=np.clip((vel*width/1.56e-5-560.)/1950.,0.,1.)
    power=.588*(vel**2)*(onset**2)*(3.-2.*onset)
    PSD=norm((1.+(freq[None,None,:]/freq0[:,:,None])**2)**(-2))*(power[:,:,None]**2)
    weight=p[:,12:19]
    q=h.transpose((0,2,1))*PSD[:,[0,1,2,2,2,2,2]]*weight[:,:,None]**2
    # 0.384 LP at 96 kHz and 0.007 HP at 48 kHz.
    rev=1./(1.+(freq/7220.)**2)/(1.+(53./freq)**2)
    q*=rev
    z=q.sum(axis=1)
    if show:
        print('litres, mm^2, source',info.round(2))
        print('peaks, bands',display(q[0]).round(1))
        print('all',display(z).round(1))
        print('mouth speed, diameter and cutoff',vel.round(1),width.round(5),freq0.round(1))
    return z
old=[78,145,54,.28,170,.5,1,3.5,1.58,550,7.38,.36,.083,.093,0,0,0,0,.097]
def search(job):
    p=job
    q=estimate(p)
    y=display(q)
    e=np.abs(y[:,3:]-target)
    weights=np.array([.69,.91,.99,1.2,1.85,1.2,.8,.95,.86,.53])
    cost=(e*weights).mean(1)+.0026*np.abs(y[:,1]-1628)+.0028*np.abs(y[:,2]-1530)+.077*np.abs(y[:,0]+53.)
    j=np.argsort(cost)[:8]
    return cost[j],p[j],y[j]
def scan(power=15):
    lo=np.array([25,104,35,.05,148,.09,.71,2.7,.72,540,1.75,.16,.029,.035,0,0,0,0,.01])
    hi=np.array([115,229,77,.89,186,.95,1.67,7.2,1.66,640,8.1,.48,.13,.15,.06,.055,.07,.078,.044])
    d=qmc.Sobol(len(lo),seed=438).random_base2(power)
    p=lo+d*(hi-lo)
    # Model one main obstacle behind the slot. Remove all but one of the
    # candidate loading sites for each trial.
    h=p[:,14:18];j=np.argmax(h,axis=1)
    h[np.arange(4)!=j[:,None]]=0.
    with ThreadPoolExecutor(7) as pool:
        r=list(pool.map(search,np.array_split(p,len(p)//100)))
    c,b,y=[np.concatenate(k) for k in zip(*r)]
    s=np.argsort(c)
    np.savez('build/aspiration.npz',cost=c[s],params=b[s],measure=y[s])
    for j in s[:6]:print('%4.2f'%c[j],b[j].round(3),y[j].round(1))
if __name__=='__main__':
    estimate(old,True)
    scan(int(sys.argv[1]) if len(sys.argv)>1 else 14)

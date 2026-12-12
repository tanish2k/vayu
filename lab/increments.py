"""Measure a small-signal Jacobian of lip, tract and hand movement. Keep
both signs at each point to reject transitions into other bore resonances."""
from leap import *
from ctypes import c_void_p,c_int,CDLL
probe=CDLL('build/increments.dylib')
probe.increments.argtypes=[c_void_p,c_int,c_int,c_int,c_int,c_void_p,c_int,c_void_p]
probe.increments.restype=None
scales=dict(pressure=.025,hz=.011,gap=.015,lean=.022,tongue=.025,rimForce=.27,quality=.07,stretch=.015,glottis=1.87,width=.13,aim=3.,distance=.024)
def change(n,d,seed=76594,ms=204,**kw):
    p={**standard(n,d),'motion':0.,'air':.18,'vibrato':0.,'sway':0.,'reflex':0.,**kw}
    rows=[p]
    for k,r in scales.items():
        if k in ('pressure','hz'):r*=p[k]
        rows.extend([{**p,k:p[k]+sign*r} for sign in [-1,1]])
    a=table(rows)
    y=np.zeros((len(rows),48*ms,2),np.float32)
    probe.increments(a.ctypes.data,n,seed,369,ms,a.ctypes.data,len(a),y.ctypes.data)
    return y.astype(float)
def observe(n,x):
    # Phase and levels refer to the final 70 ms. Only use this observer
    # near the intended resonance. Check coherence before using the slope.
    w=48*70;f=hz_of(n)
    y=x[:,-w:,0]
    z=x[:,-w:,1]
    phase=np.exp(-2j*np.pi*f/fs*np.arange(w))
    v=phase*z
    env=np.hanning(w)
    pitch=v@env
    z=z-np.mean(z,axis=1,keepdims=True)
    fraction=2*abs(pitch/env.sum())**2/np.mean(z**2,axis=1)
    h=np.hanning(w*2//3)
    f1=v[:,:len(h)]@h;f2=v[:,-len(h):]@h
    freq=f+np.angle(f2*f1.conj())*fs/(w-len(h))/(2*np.pi)
    detune=cents(freq/f)
    grid=np.arange(w//2+1)*fs/w
    mag=abs(np.fft.rfft(y*env))**2
    power=mag.sum(1)
    centroid=(mag@grid)/power
    return np.c_[detune,10.*np.log10(power),db(centroid),db(np.std(z,axis=1)),fraction]
def solve(n,d):
    x=change(n,d)
    a=observe(n,x)
    dy=(a[2::2]-a[1::2])*.5
    q=np.abs((a[2::2]+a[1::2])*.5-a[:1])
    return a[0],dy,q,a
def study(levels=4,name='motor',workers=4):
    def job(n):
        path=dest/f'{name}-{n}.npz'
        if path.exists():return
        d=np.linspace(0.,2.,levels+1)
        a,b,c,u=map(np.array,zip(*(solve(n,k) for k in d)))
        np.savez(path,d=d,a=a,b=b,c=c,u=u,keys=list(scales),scales=list(scales.values()))
        print(n,'max nonlin %.2f min core %.2f'%(c[:,:,0].max(),u[:,:,4].min()),flush=True)
    with ThreadPoolExecutor(workers) as pool:list(pool.map(job,order))
if __name__=='__main__':study(workers=3)

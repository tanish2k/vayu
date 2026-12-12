"""Compare real and generated tone envelopes, phase and fluctuations.

The analysis follows the harmonic comb over time. No samples or filters from
a recording are transferred to the player. Levels are relative to the core.
"""
from touch import *
from scipy.signal import resample_poly, hilbert, butter, sosfilt
from scipy.ndimage import gaussian_filter1d, uniform_filter1d, median_filter
from measure import load
from functools import lru_cache
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
cache=Path('lab/cache')
def examples(name):
    data=json.loads((cache/(name+'.json')).read_text())
    return {(r['note'],['pp','mf','ff'].index(r['dynamic'])):r for r in data if r['dynamic'] in ['pp','mf','ff']}
@lru_cache(20)
def filedata(path):
    return load(path)
def reference(n,st,source):
    v=examples(source).get((n,st))
    if v is None:return
    path=cache/v['file'] if source=='iowa' else cache/'Brass/Trumpet_C/ordinario'/v['file']
    y,s=filedata(path)
    y=y[max(0,round((v['begin']-.21)*s)):min(len(y),round((v['end']+.35)*s))]
    if s!=fs:y=resample_poly(y,fs//np.gcd(s,fs),s//np.gcd(s,fs))
    return y
def bench(n=58,st=0,seed=7223,**kw):
    seq=[(.24,2.88,n)]
    x=performance(seq,st,1.,motion=.59,air=.9,vibrato=.077,room=.36,gain=.137)
    y,z=action(x,seq,st,seed=seed,**kw)
    return y.mean(1).astype(float)
def db(x):
    return 20*np.log10(np.maximum(x,1e-10))
def trace(y,f0,curve=False):
    # Demodulate and smooth over about three periods. Obtain the fundamental
    # phase from each strong partial, with more weight on the first harmonics.
    fsig=np.arange(len(y))/fs
    tau=round(2*fs/f0)
    hop=round(fs*.002)
    cycles=fsig[::hop]
    nmax=min(16,int(8900/f0))
    window=np.hanning(2*tau+1)
    w=window/window.sum()
    idx=np.arange(-tau,tau+1)
    basis=(2*w*np.exp((-2j*np.pi*f0/fs)*np.outer(np.arange(1,nmax+1),idx))).T
    block=np.lib.stride_tricks.sliding_window_view(np.pad(y,(tau,tau)),len(w))[::hop]
    a=block@basis
    energy=abs(a)**2
    harm=np.arange(1,nmax+1)
    d=np.angle(a[1:]*a[:-1].conj()*np.exp(-2j*np.pi*f0*hop/fs*harm))/(2*np.pi*hop/fs*harm)
    weights=np.sqrt(energy[1:]*energy[:-1])/harm**.45
    # Downweight phase slips in very weak partials or far from nominal pitch.
    weights*=np.exp(-.5*(d/(.048*f0))**2)
    freq=f0+(d*weights).sum(1)/np.maximum(1e-18,weights.sum(1))
    freq=np.r_[freq,freq[-1]]
    power=(block**2)@w
    brightness=freq*(energy@harm)/np.maximum(1.e-16,energy.sum(1))
    level=db(np.sqrt(power))
    if curve:return cycles,level,freq,brightness,energy
    success=level>np.percentile(level,90)-6
    base=np.median(level[success])
    level-=base
    center=np.flatnonzero(success)
    left,right=center[[0,-1]]
    interval=slice(round(.85*left+.15*right),round(.20*left+.80*right))
    def reach(y,lev):
        x=np.flatnonzero(y>lev)
        return 2*x[0] if len(x) else 10000
    # Time in ms from first -30 to first -3 dB and the analogous end.
    times=[reach(level,k) for k in [-40,-25,-18,-9,-3]]
    falls=[reach(level[::-1],k) for k in [-40,-25,-18,-9,-3]]
    # Fit a short local harmonic sum using a fractional-period Hann window.
    # Modal movement and incoherent noise both contribute to the residual.
    select=np.arange(len(freq))[interval][::10]
    hertz=median_filter(freq,5)[select]
    coeff=a[select]
    local=block[select]
    # Cancellations for a nearly sinusoidal tone make a single relative
    # residual hard to interpret. Report lower and upper bands separately.
    def power_in(x,lo,hi):
        filt=sosfilt(butter(4,(lo,hi),fs=fs,output='sos',btype='bandpass'),x)
        # Upsampled by the lag interpolator for the phase cancellation.
        i=select[:,None]*hop+np.arange(-hop,hop)
        shift=fs/hertz[:,None]
        t=i-shift
        import scipy.ndimage as nd
        lag=nd.map_coordinates(filt,[t],order=3)
        val=filt[i]
        power=np.sum(val**2)
        return db(np.sqrt(np.sum((lag-val)**2)*.5/power)),db(np.sqrt(np.mean(val**2)))-base
    low,rlo=power_in(y,140,1900)
    high,rhi=power_in(y,2100,7600)
    lf=1200*np.log2(np.maximum(freq[interval]/f0,.5))
    la=level[interval];lc=db(np.maximum(brightness[interval],1))
    def diff(x,k=15):return np.std(x-gaussian_filter1d(x,k))
    def rough(x):
        return np.sqrt(np.mean(np.diff(gaussian_filter1d(x,1.5),2)**2))
    return dict(attack=times[-1]-times[1],rise=times[-1]-times[2],release=falls[-1]-falls[1],
        hz=np.median(freq[interval]),centroid=np.median(brightness[interval]),high=rhi,
        lowN=low,highN=high,sdF=np.std(lf),fastF=diff(lf),sdA=np.std(la),fastA=diff(la),sdC=np.std(lc),
        fastC=diff(lc),jitter=rough(lf),shimmer=rough(la),breath=times[-2]-times[0])
def sample(n,st,mode='live',**kw):
    y=bench(n,st,**kw) if mode=='live' else reference(n,st,mode)
    return trace(y,hz_of(n)) if y is not None else None
def chunk(st,mode,notes=range(55,77,2),**kw):
    with ThreadPoolExecutor(max_workers=5) as pool:
        results=[x for x in pool.map(lambda n:sample(n,st,mode,**kw),notes) if x]
    return {k:np.median([r[k] for r in results]) for k in results[0]}
def show(r,header=False):
    if header:print('          '+' '.join(k[-7:].rjust(7) for k in r))
    return ' '.join((('%7.3f'%x) if abs(x)<1 else ('%7.2f'%x) if abs(x)<20 else ('%7.1f'%x)) for x in r.values())
if __name__=='__main__':
    data={}
    for st in range(3):
        for mode in ('iowa','sol','live'):
            r=chunk(st,mode)
            print(f'{st} {mode:6s} ',show(r,not st and mode=='iowa'),flush=True)
            data[mode+str(st)]=r
    Path('build/texture.json').write_text(json.dumps(data,default=float,indent=2)+'\n')

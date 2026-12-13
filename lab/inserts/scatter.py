"""Convert the long raw field to the same pressure, flux and radiation ports as kernel.ts."""
from pathlib import Path
import numpy as np
from numpy.polynomial.legendre import legvander

fs=96000.
def fade(x): return .5+.5*np.cos(np.pi*np.clip(x,0,1))
def scatter(data,N=8192,*,projection=False):
    c,rho=346.2,1.176
    w=np.arange(1+N//2)*2*np.pi/N
    f=w/(2*np.pi)
    L=int(data['L'])
    waves=data['waves']
    # 24 leading samples of zero-phase decimation as in kernel.ts. Taper
    # the last 12 ms and roll off unresolved spatial modes.
    a=waves*fade((np.arange(waves.shape[-1])+1248-waves.shape[-1])/1160)
    m=np.fft.rfft(a,n=N,axis=1)*np.exp(24j*w)
    lp=fade((f-.211)/.113)
    start,end=7.5,9.31
    join=start+(end-start)*.625
    a0=join**2
    r=m[0]*lp
    pr=1+r;qr=end**2*(1-r)
    cw,sw=np.cos(w),1j*np.sin(w)
    flux=np.pi*1.e-6/(rho*c)
    out=np.zeros((64,len(w)),np.complex128)
    for k in range(11,-1,-1):
        area=(join+(end-start)*(k+.5)/32)**2
        pr,qr=cw*pr+sw*qr/area,cw*qr+sw*pr*area
        if k%3==0:
            out[26+k//3]=pr*lp
            out[44+k//3]=pr
            out[48+k//3]=qr*flux
    trans=2/(pr+qr/a0)
    if projection:
        return trans*lp*np.exp(24j*w)
    out[0]=pr*trans-1
    leg=legvander(np.cos(np.linspace(0,np.pi,25)),L-1)
    out[1:26]=(leg@m[3:3+L])*(lp*trans*np.exp(1j*w*float(data['R'])*fs/c))
    out[30:42]=m[3+L:15+L]*lp
    out[42:44]=m[1:3]*lp
    out[52:64]=m[L+15:L+27]*lp
    out[26:]*=trans
    return np.fft.irfft(out,n=N,axis=1)

if __name__=='__main__':
    import sys
    folder=Path(sys.argv[1])
    for name in sys.argv[2:]:
        v=scatter(np.load(folder/(name+'.waves.npz')))
        np.save(folder/(name+'.impulse'),v)
        from scipy.signal import find_peaks
        f=np.arange(16385)*fs/32768
        sp=np.fft.rfft(v[0],32768)
        print(name,'reflection',abs(sp[:4096]).max(),'DC',sp[0])
        for channel in [0,1]:
            for a,b in [(384,1050),(1100,3800)]:
                y=v[channel,a:b]
                x=abs(np.fft.rfft(y*np.hanning(len(y)),32768))
                p=find_peaks(x[:4096])[0];p=p[np.argsort(x[p])[::-1]][:7]
                print(channel,a,*['%d:%.2g'%(f[i],x[i]) for i in p])

"""Identify shared, stable air resonances. Bound the COMPLETE return at
all frequencies after converting the coefficients to the actual float
format of Bell::Cavity, including the delayed part of every resonance.
"""
from pathlib import Path
import json
import numpy as np
from scipy.signal import resample_poly
from scipy.linalg import hankel

fs=96000
modes=48
delay=320
tail=640
length=448
channels=64
meter=2*np.pi*(7.5+.625*(9.31-7.5))**2*1e-6/(1.176*346.2)

def basis(z,x):
    a=z[None,:]**np.asarray(x)[:,None]
    return np.c_[a.real,a.imag]

def identify(h,rank=162,rows=392):
    # ESPRIT on a low-pass observation of the reflection, the on-axis
    # and 52.5-degree sound and the pressure inside the aperture.
    a=h[[0,1,8,41],:4900]*np.array([1,48,36,.18])[:,None]
    a=resample_poly(a,1,3,axis=1,window=('kaiser',12.))[:,118:]
    X=np.hstack([hankel(v[:rows],v[rows-1:]) for v in a])
    _,Q=np.linalg.eigh(X@X.T)
    Q=Q[:,-rank:]
    shift=np.linalg.lstsq(Q[:-1],Q[1:],rcond=None)[0]
    z=np.linalg.eigvals(shift)
    z=z[(np.angle(z)>.002)&(np.abs(z)>.931)&(np.abs(z)<1.)]**(1/3)
    z=z[np.angle(z)*fs/(2*np.pi)<12800]
    # Rigid walls have no viscous or structural losses. Regularize very
    # high Q estimates whose decay is poorly observed in this window.
    cap=np.exp(-np.maximum(1/(.042*fs),np.angle(z)/(2*140)))
    z=z*np.minimum(1,cap/abs(z))
    def fit(z):
        a=basis(z,np.arange(32,4624))
        return np.linalg.lstsq(a,h[:,delay+32:delay+4624].T,rcond=1.e-6)[0].T
    if len(z)>modes:
        mag=np.hypot(*np.split(fit(z),2,axis=1))
        sig=(mag[0]+40*mag[1]+25*mag[8]+.08*mag[41])/np.sqrt(1.-abs(z)**2)
        z=z[np.argsort(-sig)[:modes]]
    z=z[np.argsort(np.angle(z))].astype('c8').astype('c16')
    assert 0<len(z)<=modes and abs(z).max()<1
    return z,fit(z)

def pack(h,z,u):
    # Overlap the measured and recursive responses to avoid a sharp
    # splice. The near-zero late part of the remainder can be discarded.
    def early(x,m,n):
        v=x[:,:n].copy()
        v[:,delay:]-=m@basis(z,np.arange(n-delay)).T
        w=np.clip((np.arange(n)-n+80)/79,0,1)
        v*=.5+.5*np.cos(np.pi*w)
        s=1/(1-z)
        dc=v.sum(1)+m@np.r_[s.real,s.imag]
        return v,dc
    r,dc=early(h[:1],u[:1],tail)
    r[0]+=(-1-dc[0])*(1-np.cos(2*np.pi*np.arange(tail)/tail))/tail
    p,dc=early(h[1:],u[1:],length)
    p+=((np.r_[np.zeros(42),meter,np.zeros(4),np.full(16,meter)]-dc)/length)[:,None]*(1-np.cos(2*np.pi*np.arange(length)/length))
    return r[0],p

def bound(r,z,w,N=1048576):
    # Interpolate the complex transfer function between FFT points.
    # Linear interpolation error is at most delta^2 max |H''| / 8.
    # Bound the omitted geometric tail separately by its absolute sum.
    q=abs(z)
    b=1/(1-q)
    m=np.hypot(*np.split(w,2))
    mass=delay**2*b+2*delay*q*b**2+q*(1+q)*b**3
    moment=m@mass+abs(r)@(np.arange(len(r),dtype=float)**2)
    # Sum explicitly to a point at which even an in-phase remainder
    # is negligible, bounding that uncomputed part below.
    steps=min(N-delay,round(38./-np.log(q.max()))+1)
    y=np.zeros(N);y[:len(r)]=r
    for j in range(0,steps,4096):
        y[delay+j:delay+min(steps,j+4096)]+=basis(z,np.arange(j,min(steps,j+4096)))@w
    peak=abs(np.fft.rfft(y)).max()
    addition=(2*np.pi/N)**2*moment/8 + m@(b*q**steps)
    return peak,addition

def passive(r,z,w):
    # Alternate projection onto the unit disk and the representable
    # subspace. Use all FIR samples plus the fixed stable directions
    # of the tail. Only the wave going back to the lips closes a loop.
    N=65536
    B=basis(z,np.arange(N-delay))
    # A diminishing mode must not acquire a huge residue to cancel
    # its very small tail. Regularization protects the finite overlap.
    C=B[tail-delay:]
    P=np.linalg.solve(C.T@C+3.*np.eye(B.shape[1]),C.T)
    for i in range(46):
        y=np.zeros(N);y[:tail]=r;y[delay:]+=B@w
        s=np.fft.rfft(y)
        if i==0:raw=abs(s).max()
        if abs(s).max()<.9994:break
        correction=np.fft.irfft(s*(np.minimum(1.,.99875/np.maximum(abs(s),1e-12))-1.))
        dw=P@correction[tail:]
        w+=dw
        r+=correction[:tail]
        r[delay:]-=B[:tail-delay]@dw
    r=r.astype('f4').astype('f8');w=w.astype('f4').astype('f8')
    peak,err=bound(r,z,w)
    scale=min(1.,.99955/(peak+err))
    r=(r*scale).astype('f4').astype('f8');w=(w*scale).astype('f4').astype('f8')
    peak,err=bound(r,z,w)
    assert peak+err<.9999
    return r,w,dict(raw=raw,scale=scale,peak=peak,margin=err,bound=peak+err)

def compile_impulse(h):
    z,u=identify(h)
    r,p=pack(h,z,u)
    r,u[0],result=passive(r,z,u[0].copy())
    coeff=np.zeros((1+channels,2,modes),dtype='<f4')
    coeff[0,0,:len(z)]=z.real; coeff[0,1,:len(z)]=z.imag
    coeff[1:,:,:len(z)]=u.reshape(channels,2,-1)
    k=np.r_[r,p.ravel(),coeff.ravel()].astype('<f4')
    assert len(k)==28864+6240 and np.all(np.isfinite(k))
    result.update(pairs=len(z),resonances=(np.angle(z)*fs/(2*np.pi)).tolist(),lifetime_ms=(-1000/(np.log(abs(z))*fs)).tolist())
    return k,result

if __name__=='__main__':
    import sys
    folder=Path(sys.argv[1])
    for name in sys.argv[2:]:
        h=np.load(folder/(name+'.impulse.npy'))
        out,report=compile_impulse(h)
        out.tofile(folder/(name+'.bank'))
        (folder/(name+'.report')).write_text(json.dumps(report,indent=2))
        print(name,report['pairs'],*(k+' %.6g'%report[k] for k in ['raw','scale','peak','margin','bound']),flush=True)

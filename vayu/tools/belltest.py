"""Compare candidate turned bells at constant upstream dimensions.
Impulse analysis uses 96 kHz, Pa s / m^3 at input. Options set main-slide
displacement in mm, not total length correction.
"""
import json
import numpy as np
from pathlib import Path
from scipy.signal import find_peaks
from ctypes import CDLL,c_void_p,c_int
root=Path(__file__).resolve().parents[2]
work=root/'build/vayu'
library=CDLL(str(work/'input.dylib'))
drive=library.admittance
drive.argtypes=[c_void_p,c_int,c_int,c_void_p,c_void_p,c_int]
drive.restype=c_int
controls=json.loads((root/'engine/controls.json').read_text())
nominal={p['name']:p['init'] for p in controls}
nominal.update(json.loads((root/'data/concert.json').read_text())['body'])
nominal.update(loop1=175.8,loop2=88.5,loop3=285.55,warp=0.)
def db(x):return 20*np.log10(np.maximum(1e-14,abs(x)))
def impulse(name='fixed',seat=.3,n=56000,**values):
    p=nominal.copy()
    gap=p['length']-261*346.2/96-40
    p.update(length=p['length']+2.*seat,station=1.-(1.-p['station'])*gap/(gap+2.*seat))
    k=None
    if name!='fixed':
        path=work/('turn-'+name)
        bank=np.fromfile(path.with_suffix('.dat'),'<f4')
        k=bank.ctypes.data
        meta=json.loads((work/('turn-'+name+'-report.json')).read_text())
        for i,r in enumerate(meta['profile']):p[f'b{5+i}']=r
    assert set(values)<=set(p)
    p.update(values)
    settings=np.ascontiguousarray(list(p.values()),dtype=float)
    t=np.zeros((n,4),dtype='float32')
    status=drive(settings.ctypes.data,len(settings),n,t.ctypes.data,k,len(bank) if k else 0)
    assert status==0,status
    return t
def spectra(*args,**kw):
    y=impulse(*args,**kw)
    g=np.fft.rfft(y.astype(float),axis=0,n=max(96000,len(y)))[:2000]
    return np.arange(1,len(g)),*g[1:].T
def peaks(*args,**kw):
    f,p,b,u,a=spectra(*args,**kw)
    z=abs(p)*1.e-6
    i=find_peaks(db(z),prominence=.68)[0][:16]
    v=z**-2
    # Quadratic at the minimum of inverse power.
    s=.5*(v[i-1]+v[i+1])-v[i]
    u0=.25*(v[i-1]-v[i+1])/s
    fp=f[i]+u0
    mp=(v[i]-s*u0*u0)**-.5
    return fp,mp,np.interp(fp,f,db(b/p)),np.interp(fp,f,db(a/p))
def labplots():
    # Extract statistical comparisons from a second instrument. Different
    # excitation, wall material and mouthpiece. Compare trends only.
    from axial import reference
    f,z,b,p=reference()
    idx=find_peaks(z,distance=95,prominence=1.)[0][:14]
    return f[idx],10**(.05*z[idx]),b[idx],p[idx]
def compare(name,ref,**kw):
    fp,mp,b,v=peaks(name,**kw)
    r,z,a,y=ref
    j=min(10,len(fp),len(r))
    print(name,'Hz',fp[1:j].round(1))
    print(' cents',np.round(1200*np.log2(fp[1:j]/r[1:j]),2))
    print('   MΩ ',mp[1:j].round(1),'dB',b[1:j].round(1))
    print('dB rms', np.round(np.mean((db(mp[1:j]/z[1:j]))**2)**.5,2),np.round(np.mean((b[1:j]-a[1:j])**2)**.5,2))
if __name__=='__main__':
    import sys
    ref=peaks()
    if '--data' in sys.argv:
        f,z,a,b=labplots()
        ref=np.r_[80.,f],np.r_[1.,z],np.r_[0.,a],np.r_[0.,b]
        print('Measured',f[:9].round(1),z[:9].round(1),a[:9].round(1))
    for name in sys.argv[1:]:
        if name.startswith('--'):continue
        problem=name.split(':')
        compare(problem[0],ref,seat=float(problem[1]) if len(problem)>1 else .3)

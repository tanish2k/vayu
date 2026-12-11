from ctypes import CDLL, c_void_p, c_int,c_uint32
import numpy as np, re
from scipy.interpolate import PchipInterpolator
import soundfile as sf
from measure import analyze, summary, row
from pathlib import Path
lib=CDLL('build/session.dylib')
fs=48000
lib.run.argtypes=(c_void_p,c_int,c_void_p,c_void_p,c_uint32)
lib.run.restype=None
params={name.strip():float(v) for name,v in re.findall(r'PARAM\((\w+),\s*([^,]+)',Path('lib/Controls.def').read_text())}
def score(time,**kwargs):
    n=round(time*1000)
    out=np.empty((n,len(params)))
    assert set(kwargs)<=set(params),set(kwargs)-set(params)
    for i,(k,d) in enumerate(params.items()):
        v=kwargs.get(k,d)
        if isinstance(v,(float,int,np.number)):out[:,i]=v
        elif isinstance(v,np.ndarray) and v.shape==(n,):out[:,i]=v
        else:
            a,b=np.array(v).T
            out[:,i]=PchipInterpolator(a,b)(np.clip(np.arange(n)*.001,a[0],a[-1]))
    return out
def synth(x,seed=45363,diag=False):
    x=np.ascontiguousarray(x,dtype=np.float64)
    assert x.shape[1]==len(params)
    y=np.zeros((len(x)*48,2),np.float32)
    z=np.zeros((len(y),16),np.float32) if diag else None
    lib.run(x.ctypes.data,len(x),y.ctypes.data,z.ctypes.data if diag else None,seed)
    if not np.all(np.isfinite(y)):raise ValueError('nonfinite audio')
    return (y,z) if diag else y
def study(name,x,seed=45363):
    y,z=synth(x,seed,True)
    sf.write('lab/cache/'+name+'.wav',y,fs,subtype='PCM_24')
    a=y.mean(1).astype(float)
    print(name,row(summary(a,fs)),'peak',round(float(abs(y).max()),3),'L',round(float(z[-1,12]),2))
    return a,z
def phases(y,z,step=.25):
    print('time rms  f0    center noise   Pm   PcupAC   gap  L/s')
    for i in range(0,len(y)-int(step*fs)+1,int(step*fs)):
        a=y[i:i+int(step*fs)]
        m=list(analyze(a,fs))
        d=z[i:i+int(step*fs)]
        print('%4.2f %4.0f %5.0f %4.0f %4.0f %5.0f %6.0f %6.3f %5.3f'%(i/fs,20*np.log10(np.std(a)+1e-12),*[np.median([f[k] for f in m]) if m else 0 for k in ['f','centroid','noise']],d[:,3].mean(),d[:,4].std(),d[:,5].mean(),d[:,9].mean()))
def first(**over):
    x=dict(
        inhale=[(.02,0),(.22,.53),(.42,.67),(.71,.16),(.85,0)],
        pressure=[(.88,0),(1.06,860),(1.24,1520),(1.61,2110),(2.13,2320),(2.91,2090),(3.48,2140),(4.75,2670),(5.28,2310),(5.92,2140),(6.8,1740),(7.24,1060),(7.84,0)],
        hz=[(0,221),(1.05,219),(1.67,234),(2.56,235),(3.56,228),(4.86,233),(5.55,236),(6.58,230),(7.44,215)],
        gap=[(0,.65),(.94,.5),(1.25,.134),(1.52,.032),(2.1,.048),(3.5,.021),(5.1,.072),(6.13,.081),(6.9,.18),(7.45,.58)],
        tongue=[(0,.41),(1.1,.55),(3.4,.38),(4.9,.66),(6.9,.42)],
        vibrato=[(0,0),(2,.016),(3.5,.088),(4.8,.047),(5.65,.194),(6.55,.12),(7.4,0)],
        room=.32,air=.85,motion=.83,gain=2.7)
    return score(8.6,**{**x,**over})
if __name__=='__main__':
    y,z=study('first',first())
    phases(y,z)

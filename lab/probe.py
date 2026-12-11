from ctypes import CDLL, c_void_p, c_int
import numpy as np
from scipy.signal import find_peaks
from concurrent.futures import ThreadPoolExecutor
import soundfile as sf
from measure import analyze, summary, row
from pathlib import Path
lib=CDLL('build/probe.dylib')
fs=96000
for fn in (lib.probe,lib.impedance):
    fn.argtypes=(c_void_p,c_int,c_void_p)
    fn.restype=None
def params(length=1.065,radius=6.,cup=1.45,throat=1.86,neck=15,loss=1,mouth=47,tongue=.55,hz=225,gap=.06,lean=1.,width=7.,thick=2.,Q=3.,weight=1.,asym=.10,depth=4.,air=2600,rise=.08,fall=.12,tail=.08):
    return np.array(list(locals().values()),dtype=np.float64)
def render(seconds=1,imp=False,**kw):
    p=params(**kw)
    x=np.zeros((round(fs*seconds),2 if imp else 14),np.float32)
    (lib.impedance if imp else lib.probe)(p.ctypes.data,len(x),x.ctypes.data)
    return x
def resonances(**kw):
    x=render(seconds=1,imp=True,**kw)
    z=abs(np.fft.rfft(x[:,0]))/1e6
    i=find_peaks(z[:2000],prominence=.5)[0]
    return list(zip(i,np.round(z[i],1)))
def test(kw):
    x=render(seconds=.6,tail=0,fall=.001,**kw)[-14400:]
    y=x[:,0]
    if not np.isfinite(x).all(): return 'nan'
    a=abs(np.fft.rfft(y*np.hanning(len(y)),n=fs))[:2500]
    f=a[40:].argmax()+40
    if np.std(y)<1e-4: return '-'
    return '%d/%.0f'%(f,20*np.log10(np.std(y)))
def chart(x,y,xs,ys,**kw):
    with ThreadPoolExecutor(8) as pool:
        print(y,x,xs)
        for v in ys:
            print('%6.2f'%v,' '.join('%8s'%i for i in pool.map(test,[{**kw,x:u,y:v} for u in xs])))
def save(name='audio',seconds=2,**kw):
    x=render(seconds,**kw)
    y=x[:,0].astype(float)
    print(row(summary(y[::2],fs//2)))
    mid=x[len(x)//2:len(x)*2//3]
    print('rad Pc Pm in jet sw gap v x y x2 y2 Uth air')
    for m in (np.min,np.mean,np.max,np.std):print(m.__name__,np.round(m(mid,axis=0),3))
    sf.write('lab/cache/'+name+'.wav',y/max(1e-7,np.max(np.abs(y)))*.81,fs)
    return x
if __name__=='__main__':
    print(resonances())
    chart('hz','air',list(range(140,351,15)),[1000,1600,2000,2500,3000,4000,5500])
    save()

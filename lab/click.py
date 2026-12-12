"""Valve noise measurements from short reference and synthesized clips."""
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import find_peaks
from scipy.ndimage import uniform_filter1d,gaussian_filter1d
def features(x,s,npeaks=8):
    y=x-np.mean(x)
    w=np.sqrt(np.maximum(0,gaussian_filter1d(y*y,s*.00045)))
    attacks=find_peaks(w,height=w.max()*.18,distance=int(.016*s))[0]
    t=np.arange(len(y))/s*1000
    fft=abs(np.fft.rfft(y,n=65536))**2
    f=np.fft.rfftfreq(65536,1/s)
    mean=np.average(f,weights=fft)
    a=10*np.log10(gaussian_filter1d(fft,18/(f[1]-f[0]))+1.e-18)
    peak=find_peaks(a,distance=int(96/f[1]))[0]
    peaks=peak[a[peak].argsort()[::-1][:npeaks]]
    limits=[50,350,700,1200,1800,2500,3800,5400,7500,10000,15000]
    db=lambda z:10*np.log10(np.maximum(z,1e-13))
    bands=[db(np.sum(fft[(f>l)&(f<=r)])/np.sum(fft)) for l,r in zip(limits[:-1],limits[1:])]
    durations=[]
    for j in attacks:
        z=w[j:j+int(.03*s)]
        durations.append((round(t[j],1),round(20*np.log10(w[j]/w.max())),int((z>w[j]*.25).sum()/s*1.e3)))
    return dict(time=durations,bands=np.round(bands,1),centroid=round(mean),peaks=f[peaks].round().astype(int))
def summarize(name,y,s):
    z=features(y,s)
    print(name,z['centroid'],z['peaks'],z['bands'],[(int(t),a,b) for t,a,b in z['time'][:11]])
if __name__=='__main__':
    for path in sorted(Path('lab/cache').glob('valve*.mp3')):
        y,s=sf.read(path)
        summarize(path.stem,y,s)
def simulation(response=1.,noise=.47):
    from trumpet import score,brass,synth,fs
    t=np.arange(1720)*.001
    hit=lambda a,b:((t>a)&(t<b)).astype(float)
    v={**brass,'hardware':noise,'pressure':0.,'gain':1.,'room':.16,'aim':4.,
        'motion':0,'vibrato':0,'actionTime':response,'valve1':hit(.125,.29)+hit(.98,1.24),
        'valve2':hit(.44,.56)+hit(1.,1.28),'valve3':hit(.706,.83)+hit(1.02,1.38)}
    y,z=synth(score(1.72,**v),diag=True)
    x=y.mean(1)
    print('peak',round(float(abs(x).max()),6),'RMS',round(float(x.std()),7),'first hit',np.round(20*np.log10(x[6000:8400].std()+1.e-10),1),'dB re 1 Pa')
    if abs(x).max()>0:
        summarize('generated',x,fs)
        sf.write('lab/cache/keys.wav',x/abs(x).max()*.42,fs)
    return y,z

def wood(st=1,noise=.47,notes=(58,59,58,60,56,55,54,50,68,69,62,53)):
    from willow import pose,score,synth,fs
    p=np.vstack([score(.178,**{**pose(n,st),'pressure':0.,'hardware':noise,'gain':1.,'room':.13,'motion':0.,'vibrato':0.}) for n in notes])
    y,z=synth(p,diag=True)
    a=y.mean(1).astype(float)
    if abs(a).max():
        sf.write('lab/cache/pads.wav',a*.46/abs(a).max(),fs)
        summarize('all',a,fs)
        for i in [1,2,4,6,len(notes)-2]:
            seg=slice(round(i*.178*fs),round((i*.178+.026)*fs))
            b=a[seg]
            print('onset to',notes[i], 'max %.5f Pa RMS %.5f Pa pneumatic %.5f'%(abs(b).max(),b.std(),z[seg,0].std()))
            summarize('click',b,fs)
    return a,z

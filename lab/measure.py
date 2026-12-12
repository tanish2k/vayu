"""Independent waveform measurements. Never used by the instrument."""
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal import find_peaks, butter, sosfilt
from scipy.ndimage import uniform_filter1d as uniform
import sys, json
db=lambda x:20*np.log10(np.maximum(x,1e-9))
def load(name):
    y,s=sf.read(name,always_2d=True,dtype='float64')
    return sosfilt(butter(2,45,fs=s,btype='highpass',output='sos'),y.mean(1)),s
def notes(y,s,split=-28):
    env=np.sqrt(np.maximum(0,uniform(y*y,int(s*.025))))
    thr=env.max()*10**(split/20)
    a=np.where(np.diff((env>thr).astype(int),prepend=0,append=0))[0]
    if len(a)==0: return []
    chunks=[]
    for i,j in a.reshape(-1,2):
        if chunks and i-chunks[-1][1] < .085*s: chunks[-1]=(chunks[-1][0],j)
        elif j-i>.01*s: chunks.append((i,j))
    return [(i/s,j/s) for i,j in chunks if j-i>.2*s]
def spectrum(frame,s):
    w=np.hanning(len(frame))
    n=1<<(len(frame)*4-1).bit_length()
    a=np.abs(np.fft.rfft(frame*w,n=n))*2/w.sum()
    return a,s/n
def pitch(a,df):
    lo=max(1,int(50/df))
    peaks=find_peaks(a,height=.055*a[lo:].max(),distance=max(1,int(38/df)))[0]
    peaks=peaks[(peaks>=lo)&(peaks*df<6000)]
    if not len(peaks): return 0.
    logs=np.log(a[peaks[:,None]+[-1,0,1]]+1e-12)
    off=.5*(logs[:,0]-logs[:,2])/(logs[:,0]+logs[:,2]-2*logs[:,1]+1e-15)
    f=(peaks+off)*df
    # Vote using the full set of spectral peaks. With a strong even series,
    # simply adding up the first few predicted harmonics can choose 2*f0.
    # No prior from a note label, played pitch or fingering enters this test.
    order=np.argsort(-a[peaks])[:18]
    cands=(f[order,None]/np.arange(1,11)).ravel()
    cands=cands[(cands>45)&(cands<2000)]
    if not len(cands):return 0.
    harm=np.maximum(1.,np.round(f[None,:]/cands[:,None]))
    error=(f[None,:]-cands[:,None]*harm)/np.maximum(1.78*df,.025*cands[:,None]+.0025*f[None,:])
    weight=a[peaks]**1.34
    score=np.sum(np.maximum(0.,1.-.4*error**2)*weight[None,:]/harm**.19,axis=1)
    j=np.argmax(score)
    close=np.abs(error[j])<1.93
    return np.average(f[close]/harm[j,close],weights=a[peaks[close]]**2) if np.any(close) else cands[j]
def analyze(y,s,duration=.102,hop=.022):
    n=int(s*duration)
    for i in range(0,len(y)-n+1,int(hop*s)):
        x=y[i:i+n]
        rms=np.std(x)
        if rms<1e-9:continue
        a,df=spectrum(x,s)
        f0=pitch(a,df)
        if not f0: continue
        freq=np.arange(len(a))*df
        ds=np.abs(freq-np.round(freq/f0)*f0)
        harm=np.arange(1,19)*f0
        amp=np.interp(harm,freq,a,right=0)
        E=a*a
        sel=(freq>80)&(freq<10000)
        noise=sel&(ds>max(2/duration,.12*f0))
        yield dict(t=(i+n/2)/s,f=f0,rms=db(rms),centroid=np.sum(freq*E)/np.sum(E),
                   noise=db(np.sqrt(np.sum(E[noise])/np.sum(E[sel])+1e-20)),
                   band=db(np.sqrt(np.sum(E[(freq>4000)&sel])/np.sum(E[sel])+1e-20)),
                   h=db(amp/np.max(amp+1e-12)))
def summary(y,s):
    frames=list(analyze(y,s))
    if not frames:return {}
    peak=max(f['rms'] for f in frames)
    core=[f for f in frames if f['rms']>peak-10]
    m={k:np.median([f[k] for f in core],axis=0) for k in core[0]}
    f=np.array([f['f'] for f in core])
    m['sd']=np.std(1200*np.log2(f[np.abs(f-m['f'])<.1*m['f']]/m['f']))
    a=db(np.sqrt(np.maximum(0,uniform(y*y,int(.012*s)))))
    for key,env in [('rise',a),('fall',a[::-1])]:
        m[key]=1e3*((env>m['rms']-1).argmax()-(env>m['rms']-20).argmax())/s
    return m
def row(m):
    if not m: return '–'
    return ('%6.1f %4.1f %5.1f %4.0f %4.0f %4.0f %4.0f %4.0f '%tuple(m[k] for k in 'f sd rms centroid noise band rise fall'.split()))+' '.join('%3d'%round(h) for h in m['h'][:12])
if __name__=='__main__':
    for nm in sys.argv[1:]:
        y,s=load(nm)
        print(Path(nm).name,'start end  Hz   cents   dB  CoG  NHR >4k   up down   H1–12 dB rel')
        ns=notes(y,s,split=-34)
        if Path(nm).name=='110cm.wav':ns=[(.01,.49),(.62,.9),(1.32,1.51),(2.01,2.79)]
        for i,j in ns:
            print(f'{i:6.2f}–{j:5.2f}',row(summary(y[round(i*s):round(j*s)],s)))

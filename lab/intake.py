"""Estimate the acoustic colour and envelope of breaths around actual notes."""
import grain
from session import *
from scipy.signal import find_peaks, butter, sosfiltfilt, welch
from scipy.ndimage import gaussian_filter1d as smooth
from measure import db
import json
bands=np.array([80,330,620,980,1300,1700,2200,3020,4000,6000,10800])
def features(a,s=fs):
    sos=butter(3,[75,11500],btype='bandpass',fs=s,output='sos')
    a=sosfiltfilt(sos,a.astype(float))
    N=int(.01*s)
    env=a[:len(a)//N*N].reshape(-1,N).std(-1)
    level=smooth(env,2.3)
    peak=np.argmax(level)
    core=level[peak]
    keep=np.flatnonzero(level>core*.35)
    i=max(0,(peak-11)*N);j=(peak+12)*N
    f,p=welch(a[i:j],fs=s,nperseg=min(round(.035*s),len(a[i:j])),noverlap=None)
    g=np.array([np.sum(p[(f>lo)&(f<=hi)]) for lo,hi in zip(bands,bands[1:])])
    q=smooth(p,.96)
    floor=np.percentile(env,17)
    sd=np.std(db(env[keep]/level[keep]))
    return np.r_[db(core),db(core/floor),len(keep)*10.,peak*10,sd,f@p/p.sum(),f[q.argmax()],10*np.log10(g/g.sum())]
def recorded(printall=False):
    res=[]
    i=0;bank=[]
    for b in grain.library('iowa'):
        t=b['begin']
        if t<2.42:continue
        x,s=grain.tex.filedata(grain.cache/b['file'])
        v=x[int((t-2.42)*s):int((t-.08)*s)]
        f=features(v,s)
        if 7<f[1]<56 and 125<f[2]<1100 and 750<f[5]<2950:
            res.append([b['note'],f[0]-b['rms'],*f])
            if printall:print(i,b['dynamic'],b['note'],'r',round(f[0]-b['rms']),f.round(1))
            i+=1
            peak=int(s*f[3]/1000)
            arc=v[max(0,peak-int(.50*s)):peak+int(.54*s)]
            bank.extend(arc*.35/np.max(abs(arc)))
            bank.extend(np.zeros(int(.12*s)))
    if printall:sf.write(grain.cache/'inspiration.wav',bank,s)
    f=np.array(res)
    print(len(f),'recorded distributions')
    print(np.round(np.percentile(f,[10,50,90],axis=0),1))
    return f
def breath(size=78,name='',seed=1639,**kw):
    x=score(1.26,**{**dict(airway=1,glottis=33,air=1.,mouth=42,tongue=.51,intake=size,
            inhale=[(.018,0),(.14,.32),(.30,.64),(.41,.76),(.56,.8),(.74,.51),(.95,0)],gain=1.),**kw})
    y,z=synth(x,seed,diag=True)
    a=y.mean(1)
    if name:sf.write(grain.cache/(name+'.wav'),y*(.39/max(1.e-8,np.max(abs(y)))),fs)
    return features(a),z
def test(label='',**kw):
    for j,size in enumerate((28,43,62,78,104,135)):
        f,z=breath(size,label+str(j) if label else '',**kw)
        print(' %3d %.2fL'%(size,z[-1,12]-z[0,12]),f.round(1))
if __name__=='__main__':recorded();test()

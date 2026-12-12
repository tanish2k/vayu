"""Small-signal design by impulse testing, with held-out leadpipes and fingerings."""
import concurrent.futures as fut
from pathlib import Path
from scipy.optimize import least_squares
from scipy.signal import find_peaks
import time,json,sys
import numpy as np
import pignotti as dp
from trumpet import score,brass,lib
from session import params

base=dict(profileCup=1,neck=5,cup=1.445,throat=1.83,b0=1.83,b1=3.155,b2=3.957,b3=5.50,lining=1,loop1=179,loop2=87,loop3=285)
abc=[dict(venturi=4.64,leadQuarter=f,b3=g,leadTip=h) for f,g,h in [
    (4.64,4.64,4.64),(5.45,5.50,6.0),(5.,5.50,5.7)]]
base={**brass,**base,**abc[2], 'fieldModel':1.}
def tour():
    import pymupdf
    with pymupdf.open('lab/cache/three26.pdf') as d:
        s=d[4].get_drawings()
    peaks=[]
    for j in [272,281,290]:
        x,y=np.array([list(t[1]) for i in range(j,j-8,-1) for t in s[i]['items']]).T
        f=200+(x-342.18649)*1200/(506.05649-342.18649)
        z=10**((203.944-y)/49.34)
        ii=find_peaks(z,prominence=5,distance=143)[0][:10]
        peaks.append(np.array([f[ii],z[ii]]))
    return np.array(peaks)
hz=96000
cents=dp.cents
def trace(p,frames=25344,N=192000):
    cfg=score(.001,**{**p,'warp':0})
    x=np.zeros((frames,2),np.float32)
    lib.sweep(cfg.ctypes.data,frames,x.ctypes.data)
    power=abs(np.fft.rfft(x[:,0].astype(float),n=N)[:N//55])**2*1.e-12
    i=find_peaks(power**.5,prominence=2,distance=int(N*38/hz))[0][:11]
    a,b,d=1/power[np.stack([i-1,i,i+1])]
    s=.5*(a-d);u=s/np.maximum(1.e-14,(a-2*b+d))
    return np.array([(i+u)*hz/N,1/np.sqrt(b-.5*s*u)])
def par(rows):
    with fut.ThreadPoolExecutor(7) as pool:
        return np.stack(list(pool.map(trace,rows)))
def compare(p):
    a=tour()
    r=par([{**p,**k} for k in abc])[:,:,1:]
    for j,name in enumerate('ABC'):
        print(name,'Hz measured',a[j,0].round(1),'MΩ',a[j,1].round(1))
        print('  predicted',r[j,0].round(1),'MΩ',r[j,1].round(1))
        if j<2:
            print('shift error (cents)',np.round(cents(r[j,0]/r[2,0])-cents(a[j,0]/a[2,0]),1))
    return r,a
if __name__=='__main__' and len(sys.argv)==1:compare(base)

prior={'length':(1350.,16,1315,1388),'cup':(1.447,.167,1.14,1.88),
    'neck':(4.9,1.1,3.,10.),'throat':(1.844,.093,1.69,2.09),
    'b1':(3.137,.26,2.54,3.89),'b2':(4.09,.26,3.7,4.65),
    'receiver':(2.12,1.03,.1,4.3),'b4':(6.05,.275,5.82,6.68),
    'b5':(7.24,.52,6.,8.45),'loss':(1.05,.129,.82,1.4)}
def rebuild(x):
    p={**base,**dict(zip(prior,x))}
    p['b0']=p['throat']
    return p
def store(p,name):
    Path(f'lab/cache/{name}.json').write_text(json.dumps(p,indent=2)+'\n')
def restore(name='r3'):return json.loads(Path(f'lab/cache/{name}.json').read_text())
def fitC():
    f,z=tour()[2]
    mid,w,lo,hi=np.array(list(prior.values())).T
    k=0
    def error(x):
        nonlocal k
        p=rebuild(x)
        freq,mag=trace(p)[:,1:]
        k+=1
        r=np.r_[cents(freq/f)/[8,8,8,8,8,9,11,16,20,21],
            (20*np.log10(mag/z))/1.22,.61*(x-mid)/w]
        if k%33==1:print(k,round(np.linalg.norm(r),2),x.round(3),flush=True)
        return r
    raw=least_squares(error,mid,bounds=(lo,hi),diff_step=.00009,x_scale=w,ftol=3e-6,max_nfev=23)
    p=rebuild(raw.x)
    print(raw.message,raw.fun.round(2));compare(p);store(p,'r3')
    return p
def vrows(t,p,show=False):
    a=par([{**p,**dp.pistons(i)} for i in range(8)])[:,0,:]
    e=dp.error(a,t)
    if show:
        print('RMS cents all vs single vs untrained',
            *[np.round(np.mean(e[idx,1:8]**2)**.5,2) for idx in [np.arange(1,8),[1,2,4],[3,5,6,7]]])
        dp.chart(e[:,None])
    return a,e
def fitLoops(p,name='r4'):
    t=np.load('lab/cache/omega.npy')[:,0]
    vrows(t,p,True)
    def loops(y):return dict(zip(('loop1','loop2','loop3'),y))
    k=[1,2,4]
    # The three single-valve experiments. No pair or triple reaches the fit.
    def error(x):
        a=par([{**p,**loops(x),**dp.pistons(i)} for i in [0]+k])[:,0,:]
        return (dp.error(a,t[[0]+k])[1:,1:8]/np.r_[1.45,1.22,1,1,1,1,1.25]).ravel()
    a=least_squares(error,[179,87,285],xtol=1.e-4,diff_step=.001)
    b={**p,**loops(a.x)}
    print('Fitted',a.x.round(3))
    vrows(t,b,True);store(b,name)
    return b
if __name__=='__main__' and len(sys.argv)>1:
    if sys.argv[1]=='fit':
        p=fitC()
        fitLoops(p)

def fitBach():
    # This instrument was measured with the main tuning slide pushed in.
    # Different bell, leadpipe and mouthpiece. Use the open sweep for
    # shape, and the three one-valve sweeps to identify effective lengths.
    t=np.load('lab/cache/omega.npy')
    extras={'leadQuarter':(5.055,.213,4.64,5.52),'b3':(5.411,.22,5.,5.69),
            'leadTip':(5.716,.175,5.4,6.0)}
    dims={**prior,'length':(1324,13,1290,1355),'loss':(1.15,.09,1.,1.33),
        'cup':(1.35,.18,.95,1.91),**extras}
    mid,w,lo,hi=np.array(list(dims.values())).T
    def rebuild(x):
        p={**base,**dict(zip(dims,x))}
        p['b0']=p['throat']
        return p
    f,z=t[0,:2]
    def error(x):
        p=rebuild(x)
        a,b=trace(p)
        return np.r_[cents(a/f)/[25,5,5,5,5,5,5,6,9,10,11],
            20*np.log10(b/b[1]/(z/z[1]))/5.,.8*(x-mid)/w]
    fit=least_squares(error,mid,bounds=(lo,hi),diff_step=.0001,x_scale=w,ftol=7e-6,max_nfev=24)
    p=rebuild(fit.x)
    print('Open shape',fit.x.round(3),fit.fun.round(1))
    store(p,'omega-open')
    return fitLoops(p,'omega')
if __name__=='__main__' and 'bach' in sys.argv:fitBach()

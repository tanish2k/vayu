"""Estimate pressure between partials and compare with distant noise floors.
These data are for evaluation. The instrument has no access to a recording.
"""
import texture as tex
from measure import load,notes,db,pitch,spectrum
from play import hz_of
from session import fs
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy.signal.windows import blackmanharris
from scipy.signal import resample_poly
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
import json,sys
cache=Path('lab/cache')
bands=np.array([100,475,950,1900,3800,7600,12400])
@lru_cache(16)
def library(file):
    return json.loads((cache/(file+'.json')).read_text())
def example(n,st,name='iowa',**over):
    if name=='live':return tex.bench(n,st,**over)
    if name=='willow':
        import willow
        return willow.play_seq([n],st,dur=2.94,tail=.5,**over)[0].mean(1)
    if name=='line':
        return sf.read(next(Path('demos').glob('0%d*'%(st+1))))[0].mean(1)
    if name=='pipe':
        a,s=load(cache/'110cm.wav')
        a=resample_poly(a,fs//np.gcd(fs,s),s//np.gcd(fs,s))
        b,e=[(.005,.53),(.96,1.30),(1.32,1.52),(2.,2.59)][st]
        return a[int(b*fs):int(e*fs)]
    r=next((r for r in library(name) if r['note']==n and r['dynamic']==['pp','mf','ff'][st]),None)
    if r is None:return
    path={'sol':'Brass/Trumpet_C','solreed':'Winds/Clarinet_Bb','solfl':'Winds/Flute',
        'solsax':'Winds/Sax_Alto','solob':'Winds/Oboe','solbn':'Winds/Bassoon'}
    if name=='iowa':f=cache/r['file']
    else:f=cache/path[name]/'ordinario'/r['file']
    y,s=tex.filedata(f)
    y=y[max(0,int((r['begin']-.32)*s)):int((r['end']+.28)*s)]
    if s!=fs:y=resample_poly(y,fs//np.gcd(fs,s),s//np.gcd(fs,s))
    return y
@lru_cache(14)
def background(path):
    y,s=tex.filedata(path)
    frames=len(y)//s*10
    if frames<2:return np.zeros(len(bands)-1)
    # 20th percentile band energy over .1 s frames skips digital zero in
    # the Iowa files and estimates background during the musical rests.
    a=y[:frames*(s//10)].reshape(frames,-1)
    f=np.fft.rfftfreq(a.shape[1],1/s)
    w=blackmanharris(a.shape[1])
    power=abs(np.fft.rfft(w*a))**2*2./(len(w)*np.sum(w*w))
    return np.array([np.percentile(power[:,(f>=lo)&(f<hi)].sum(-1),20) for lo,hi in zip(bands,bands[1:])])
def center(y):
    block=len(y)//480
    g=y[:block*480].reshape(block,-1).std(axis=-1)
    a,b=np.flatnonzero(g>g.max()*.37)[[0,-1]]
    return slice(round(480*(a+.18*(b-a))),round(480*(a+.81*(b-a))))
def measure(y,fs=fs):
    # Identify the local pitch without relying on any known target. Exclude
    # four Blackman-Harris bins and allow for phase noise at high orders.
    x=y[center(y)]
    N=round(.086*fs)
    if len(x)<N:return
    frames=np.lib.stride_tricks.sliding_window_view(x,N)[::round(fs*.049)]
    w=blackmanharris(N)
    p=np.abs(np.fft.rfft(frames*w))**2*(2./(N*np.sum(w*w)))
    f=np.arange(p.shape[1])*fs/N
    f0=np.array([pitch(*spectrum(v,fs)) for v in frames])
    valid=(f0>120)&(p.sum(-1)>np.max(p.sum(-1))*.025)
    f0=f0[valid,None];p=p[valid]
    if not len(f0):return
    difference=abs(f[None,:]-f0*np.round(f[None,:]/f0))
    guard=np.maximum(.225*f0,3.85*fs/N+.0022*f[None,:])
    gap=difference>np.minimum(guard,.405*f0)
    total=np.sum(p[:,f>90],axis=1)
    norm=np.mean(total)
    energies=[]
    for a,b in zip(bands,bands[1:]):
        sel=(f>=a)&(f<b)
        mask=gap[:,sel]
        q=p[:,sel]
        num=mask.sum(1)
        power=np.sum(q*mask,axis=1)*sel.sum()/np.maximum(num,1)
        energies.append([q.sum(1).mean(),power.mean()])
    e=np.array(energies).T
    bin_db=10*np.log10(1e-18+e/norm)
    partials=(f0*np.arange(1,12)*N/fs).round().astype(int)
    high=p[np.arange(len(p))[:,None],np.minimum(partials,p.shape[1]-1)]
    h=10*np.log10(1e-16+high/high.max(axis=1)[:,None])
    return dict(hz=np.median(f0),db=10*np.log10(norm),energy=bin_db[0],residual=bin_db[1],harm=np.median(h,0),spread=h.std(0))
def single(job):
    n,st,name,over=job
    y=example(n,st,name,**over)
    if y is None:return
    out=measure(y)
    if not out:return
    if name=='iowa':
        r=tex.examples(name)[(n,st)]
        f=cache/r['file']
        out.update(floor=10*np.log10(background(f)+1.e-16)-out['db'])
    return out
def group(keys,st,name,**kw):
    with ThreadPoolExecutor(6) as p:r=[k for k in p.map(single,[(n,st,name,kw) for n in keys]) if k]
    if not r:return {}
    return {k:np.median([q[k] for q in r],axis=0) for k in r[0]}
def formatrow(res,key):
    return ' '.join('%3d'%round(i) for i in res[key]) if key in res else ''
def compare(keys=range(55,78,2),modes=('iowa','sol','live'),styles=(0,1,2),**kw):
    print('             Band energy               Between harmonics         Room floor (Iowa)')
    data={}
    for st in styles:
        for md in modes:
            r=group(keys,st,md,**kw)
            if not r:continue
            data[md+str(st)]=r
            print('%-9s %d'%(md,st),*(formatrow(r,k)+'  ' for k in ('energy','residual','floor')),flush=True)
    return data
if __name__=='__main__':
    data=compare(modes=('iowa','sol','live','solreed','willow'))
    data.update(compare(keys=[58],modes=('line',),styles=(0,1)))
    data.update(compare(keys=[58],modes=('pipe',),styles=(0,1,2,3)))
    Path('build/grain.json').write_text(json.dumps(data,default=lambda x:x.tolist(),indent=2)+'\n')

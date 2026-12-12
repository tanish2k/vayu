"""Concert-pitch workbench for a B-flat trumpet with the distributed player."""
import time,json,sys
import numpy as np
from pathlib import Path
from session import params,synth,score,fs,sf
from train import tab,hz_of,dll
from concurrent.futures import ThreadPoolExecutor
keys=list(params)
start=json.loads(Path('data/players.json').read_text())[0]
body=dict(horn=1,length=1351.,radius=5.825,cup=1.446,throat=1.86,neck=4.65,
    b0=1.86,b1=3.37,b2=4.20,b3=5.36,b4=6.075,b5=7.5,venturi=4.64,
    leadQuarter=4.76,leadTip=5.63,receiver=2.13,loss=1.127,loop1=177,loop2=90,
    loop3=286,station=.84,gain=.161,profileCup=1,lining=1,fieldModel=1)
player={**start,**body,'rimForce':8.,'coordinate':1,'grip':1,
    'air':.48,'room':0.,'motion':0.,'vibrato':0.,'pressure':2230.}
def holes(note):
    h=tab[note-52]
    return dict(valve1=h&1,valve2=h>>1&1,valve3=h>>2&1)
def base(note,st=1):
    f=hz_of(note);u=np.log2(f/233.)
    return {**player,**holes(note),'hz':f*.935,
        'pressure':(1.+.106*u)*f*[7.56,10.9,15.1][st],'rimForce':7.7+3.7*u+st*1.1,
        'glottis':32+st*8,'gap':.024-.03*u,'width':10.63-1.8*u,'arch':.143-.047*u,
        'depth':5.88-.95*u,'thick':1.9-.23*u,'lean':1.12-.106*u,
        'mouth':49-7*u,'tongue':.597+.127*u,'weight':1.151-.189*u}
def table(rows):
    return np.array([[p.get(k,v) for k,v in params.items()] for p in rows],dtype=np.float64)
def examine(n,arr,ms=284):
    obs=np.zeros((len(arr),38),float)
    if len(arr):dll.examine(arr.ctypes.data,len(arr),ms,hz_of(n),obs.ctypes.data)
    return obs
def quick(note,x,ms=280):
    if not isinstance(x,np.ndarray):x=table(x)
    with ThreadPoolExecutor(7) as pool:
        return np.vstack(list(pool.map(lambda u:examine(note,u,ms),np.array_split(x,7))))
def glance(n,o):
    f=hz_of(n)
    for row in o:
        if row[0]<20: print('   ---');continue
        print(('%4.1f %4dc rms %.2f cg %4d flow %.3f shut %.2f onset %dms /%.0fPa max %.0f'%(row[0],round(1200*np.log2(row[0]/f)),row[1],row[2],row[3],row[4],row[5],row[11],row[8])),np.round(row[12:20]).astype(int))

from scipy.stats import qmc
from scipy.special import ndtri
def limit(n,st):
    f=hz_of(n);u=np.log2(f/233.)
    p=base(n,st);hz=p['hz'];press=p['pressure'];rim=p['rimForce']
    spec=dict(hz=(.61*f,.088*f,1.27*f),pressure=(press*.60,.203*press,min(12300.,press*1.62)),
        gap=(-.332,.109,.35),lean=(.32,.322,2.14),arch=(.005,.112,.671),
        thick=(.85,.312,2.96),width=(5.27,1.744,14.85),depth=(3.05,.89,6.87),
        pivot=(.44,.188,1.23),stretch=(.84,.126,1.484),roll=(.645,.132,1.306),
        axialMass=(1.54,1.41,7.15),recruit=(.51,1.87,7.49),quality=(2.08,.89,6.41),
        weight=(.57,.196,1.79),contact=(.49,.47,2.83),asym=(.028,.061,.25),
        channelArea=(.455,.226,1.4),contraction=(.626,.101,.961),
        mouth=(27.,8.51,73.),tongue=(.29,.118,.944),tonguePlace=(.14,.119,.758),
        glottis=(19.,10.,89.),rimForce=(max(3.48,rim-3.95),1.66,rim+4.69))
    lo,span,hi=np.array(list(spec.values())).T
    index=np.array([keys.index(k) for k in spec])
    ref=table([p])[0]
    return ref,index,span,lo,hi
def trial(n,st,count=256,seed=38,ms=275):
    ref,ix,span,lo,hi=limit(n,st)
    g=qmc.Sobol(len(ix),seed=seed+34*n+st*19)
    a=np.tile(ref,(count,1))
    a[:,ix]=np.clip(ref[ix]+span*ndtri(g.random(count)),lo,hi)
    return a,quick(n,a,ms)
def distribution(n,x,o):
    good=o[:,0]>0
    f=hz_of(n)
    t=good&(abs(o[:,0]/f-1)<.019)
    print(n,len(o),good.sum(),t.sum(), 'within 12c', (good&(abs(o[:,0]/f-1)<.007)).sum())
    if t.any():
        print('levels,centroid,flow,touch,delay,speed,pressure')
        print(np.percentile(o[t][:,[1,2,3,4,5,9,11]],[10,50,90],axis=0).round(3))
def pioneer():
    t0=time.perf_counter()
    for n in (58,65,70,77,82,52):
        for st in (1,0,2):
            x,o=trial(n,st)
            np.savez(f'lab/cache/vt{n}-{st}.npz',x=x,o=o)
            print('effort',st,'elapsed',round(time.perf_counter()-t0,2))
            distribution(n,x,o)
if __name__=='__main__' and 'pioneer' in sys.argv:pioneer()

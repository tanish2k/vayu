"""Single-reed measurements. Compare the onset and extinction thresholds,
aperture at rest, harmonic competition and the pressure of the return wave."""
from trumpet import *
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
cane=dict(source=1,flexion=0,length=519,radius=7.35,cup=5.18,throat=5.92,neck=13.2,mouth=46,
    caneK=11.5,caneHz=2250,caneArea=157,vena=.76,jaw=.4,tip=0,
    gap=.51,tongue=.58,quality=2.51,width=13.1,thick=.88,contact=.96,
    motion=.5,vibrato=.055,pressure=3480.,air=.78,room=.31,gain=1.)
def blow(dur=.64,seed=45673,**over):
    return synth(score(dur,**{**cane,**over}),seed,diag=True)
def inspect(arg):
    y,z=blow(**arg)
    c=z[-7680:,:]
    signal=c[:,0].astype(float)
    f=pitch(*spectrum(signal,fs)) if np.std(signal)>1.e-6 else 0
    return np.array([f,db(signal.std()),c[:,3].mean(),c[:,4].std(),c[:,5].min(),c[:,5].max(),
        c[:,9].mean(),abs(c[:,10]).max(),np.mean(c[:,5]<=0)])
from measure import spectrum
def series(pressures=np.arange(500,8001,500),**over):
    seq=[{**over,'pressure':p} for p in pressures]
    with ThreadPoolExecutor(8) as pool:data=np.array(list(pool.map(inspect,seq)))
    print('pressure, Hz, dB, oral, cup, low, high, air, speed, beat')
    for p,z in zip(pressures,data):print('%4d %5.1f %5.1f %4.0f %4.0f %6.3f %6.3f %6.3f %4.1f %4.2f'%(p,*z))
    return data
if __name__=='__main__':
    series(motion=0,vibrato=0)
    y,z=blow(2.)
    print('steady',row(summary(y.mean(1).astype(float),fs)))
    sf.write('lab/cache/reed.wav',y,fs)

def finger(n,board=None):
    high=n>=69
    k=int(n)-50-19*int(high)
    assert 0<=k<=18
    return {'horn':0,'holes':1,'length':500,**(board or {}),
            'lift0':float(high),**{f'lift{i}':float(i>=19-k) for i in range(1,19)}}
def concert(n):
    return 440*np.exp2((n-69)/12)
def cents(n,f):
    return 1200*np.log2(np.maximum(.01,f)/concert(n))
def results(ns=range(50,83),board=None,diagnose=False,**over):
    rows=np.array(ns)
    notes=[{**cane,**finger(n,board),**over} for n in rows]
    with ThreadPoolExecutor(8) as pool:
        data=np.array(list(pool.map(inspect,notes)))
        if diagnose:res=list(pool.map(lambda p:peaks(n=48000,**p),notes))
    print('note hz err rms pressure reedmin beat'+(' impedance' if diagnose else ''))
    for j,(i,z) in enumerate(zip(rows,data)):
        print('%2d %6.1f %6.0f %6.1f %6.0f %6.3f %5.2f'%(i,z[0],cents(i,z[0]),z[1],z[3],z[4],z[8]),
        ' '.join('%4d:%2.0f'%(f,a) for f,a in zip(*res[j][:2]) if a>2) if diagnose else '')
    return data

def layout(x,v=None,h=None):
    a={'length':x[-1]}
    for k,y in [('at',np.array(x[:-1])*100/x[-1]),('vent',v),('wall',h)]:
        if y is not None:a.update({k+str(i):float(z) for i,z in enumerate(y)})
    return a
basic=layout([99.,132.8,146.3,160.6,175.5,189.9,205.5,222.3,239.5,257.3,276.9,297.1,318.8,341.1,364.4,389.4,415.6,443.5,475.3,522.5])
def demo(notes,board=basic,step=.4,tail=.24,**kw):
    v={**cane,**kw}
    x=np.vstack([score(step,**{**finger(n,board),**v}) for n in notes]+[score(tail,**{**finger(notes[-1],board),**v,'pressure':0})])
    y,z=study('fingers',x)
    phases(y,z,step=step)
    return y,z

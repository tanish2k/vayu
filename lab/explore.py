from trumpet import *
import json,sys
def evaluate(kw):
    y,z=sim(.39,**kw)
    a=z[-7680:,0].astype(float)
    rms=np.std(a)
    if not .03<rms<4:return
    fft=abs(np.fft.rfft(a*np.hanning(len(a)),n=16384))
    f0=pitch(fft,48000/16384)
    if abs(f0-233)>14:return
    freq=np.arange(len(fft))*48000/16384
    h=db(np.interp(f0*np.arange(1,13),freq,fft)/fft.max())
    center=np.average(freq,weights=fft**2)
    q=z[-7680:,9].mean()
    if not .035<q<.54:return
    collide=(z[-7680:,5]<0).mean()
    time=np.argmax(np.std(z[:,0].reshape(-1,240),axis=1)>.4*rms)*5
    target=np.array([-18,-10,-10,-5,-1,0,-5,-10,-14,-19,-24,-28])
    cost=np.average(abs(np.maximum(h,-45)-target),weights=[2,2,1,1,1,2,1,1,1,1,.5,.3])
    cost+=.17*abs(f0-233)+.007*abs(center-1220)+2*abs(.13-q)+.003*abs(time-72)
    return dict(cost=round(float(cost),3),p=kw,f0=round(f0,2),rms=round(float(rms),4),h=list(np.round(h,1)),center=round(float(center)),q=round(float(q),3),closed=round(collide,3),onset=int(time))
def search(n,out,ranges={}):
    rng=np.random.default_rng(220)
    r=dict(pressure=(1800,5000),mouth=(20,80),tongue=(.15,.92),hz=(179,265),gap=(-.29,.25),lean=(.4,1.93),width=(4.8,11.9),thick=(.78,3.1),quality=(2.3,5.7),weight=(.6,1.47),asym=(.045,.24),depth=(3.2,5.2))
    r.update(ranges)
    p=[{k:round(rng.uniform(*b),4) for k,b in r.items()} for _ in range(n)]
    with ThreadPoolExecutor(8) as pool:
        a=[v for v in pool.map(evaluate,p) if v]
    a.sort(key=lambda u:u['cost'])
    Path('lab/cache/'+out+'.json').write_text(json.dumps(a,indent=1))
    print(len(a),'valid')
    print(np.percentile([v['center'] for v in a],[0,50,95,99,100]),a[0])
if __name__=='__main__':search(int(sys.argv[1]),sys.argv[2])

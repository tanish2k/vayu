"""Find candidate physical couplings with plausible spectra over a pressure range."""
from probe import *
from measure import pitch,db
import json
def evaluate(p):
    rows=[]
    for air in (2090,2850):
        x=render(.47,air=air,tail=0,fall=.001,**p)
        a=x[-15360:,0].astype(float)
        rms=np.std(a)
        if not .017<rms<.24: return
        fft=abs(np.fft.rfft(a*np.hanning(len(a)),n=65536))
        f0=pitch(fft,fs/65536)
        if abs(f0-235)>10:return
        freq=np.arange(len(fft))*fs/65536
        h=db(np.interp(f0*np.arange(1,13),freq,fft)/fft.max())
        center=np.average(freq,weights=fft**2)
        q=x[-15360:,4].mean()
        if not .055<q<.31:return
        collide=(x[-15360:,6]<0).mean()
        time=np.argmax(np.std(x[:43200,0].reshape(-1,480),axis=1)>.4*rms)
        rows.append([f0,rms,h,center,q,collide,time])
    a,b=rows
    target=np.array([0,-11,-16,-20,-25,-28,-33,-35,-38,-39,-40,-42])
    brighter=np.array([0,-8,-11,-15,-17,-22,-24,-28,-31,-32,-34,-36])
    cost=0
    for row,goal,co in zip(rows,(target,brighter),(275,355)):
        f,rms,h,center,q,t,time=row
        cost+=np.average(abs(np.maximum(h,-45)-goal),weights=[3,4,3,2,2,1.2,1,1,.6,.4,.4,.4])
        cost+=.45*abs(f-235)+.013*abs(center-co)+10*abs(.13-q)+5*abs(t-.11)+.03*abs(time-19)
    cost+=.7*abs((b[0]-a[0])-3)+2*abs(b[1]/a[1]-1.8)
    return dict(cost=float(cost),p=p,rows=[[float(f),float(r),list(np.round(h,2)),float(c),float(q),float(t),float(attack)] for f,r,h,c,q,t,attack in rows])
def search(n):
    rng=np.random.default_rng(893)
    ranges=dict(length=(1.041,1.097),radius=(5.7,8.2),cup=(.9,2.6),throat=(1.77,2.7),neck=(3.5,12.),mouth=(33,64),tongue=(.25,.8),hz=(221,249),gap=(-.075,.17),lean=(.91,1.69),width=(6.2,9.4),thick=(1.55,2.45),Q=(2.78,3.85),weight=(.85,1.28),asym=(.065,.185))
    p=[{k:round(rng.uniform(*r),5) for k,r in ranges.items()} for _ in range(n)]
    with ThreadPoolExecutor(8) as pool:
        a=[v for v in pool.map(evaluate,p) if v]
    a.sort(key=lambda u:u['cost'])
    Path('lab/cache/pipe.json').write_text(json.dumps(a[:100],indent=1))
    print(len(a),'valid',a[:2])
if __name__=='__main__':search(3600)

"""Ablations of the three paths for pressure noise upstream of the bell."""
from grain import *
from touch import action,performance
import etudes
def brief(n,st,dur=.87,**over):
    a=[(0,dur,n)]
    x=performance(a,st,1.,motion=.59,air=.9,vibrato=.077,room=.36,gain=.137)[:int(dur*1000)]
    y,z=action(x,a,st,seed=7223,**over)
    return y[int(fs*.175):].mean(1).astype(float)
def ablation(keys=(55,58,60,62,65,67,70,72,74,76,77),styles=(0,1,2),**kw):
    pose={**dict(airway=1,glottis=32,corner=.16),**kw}
    print('Options',kw,flush=True)
    rows=[]
    for st in styles:
        def probe(n):
            q=brief(n,st,**pose)
            a=measure(q)
            b=tex.trace(q,hz_of(n))
            return np.r_[a['residual'],[b[k] for k in ['lowN','highN','sdF','fastF','fastA','jitter','shimmer']]]
        with ThreadPoolExecutor(7) as p:v=np.vstack(list(p.map(probe,keys)))
        r=np.median(v,0)
        print(st,' '.join('%3d'%round(k) for k in r[:6]),' |',' '.join('%6.3f'%k for k in r[6:]),flush=True)
        rows.append(r)
    return np.array(rows)
def hear(quiet='aa',level=0,**kw):
    opt={**dict(airway=1,glottis=32,corner=.16),**kw}
    v=[(.13,.98,58),(1.43,2.42,60),(2.42,3.34,65),(3.34,4.24,67),(4.24,5.97,70)]
    x=performance(v,level,1.,motion=.62,air=.95,vibrato=.105,room=.38,gain=.19)
    y,z=action(x,v,level,**opt)
    sf.write(cache/(quiet+str(level)+'.wav'),y,fs,subtype='PCM_24')
    print(db(y.std()),abs(y).max(),z[-1,12])
    return y,z
if __name__=='__main__':
    print('silence 100 475 950 1900 3800 7600 | cycle residual low/high, sdF fastF fastA jitter shimmer')
    for e in [dict(airway=0),dict(shear=0,eddy=0),dict(eddy=0),dict(shear=0),dict(),dict(shear=.53,eddy=.67)]:
        ablation(**e)

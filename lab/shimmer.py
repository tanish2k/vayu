"""Measure threshold crossing and recovery over many takes of the same breath."""
from veil import *
import json
from scipy.ndimage import gaussian_filter1d

def ensemble():
    with open('data/embouchures.json') as f:return json.load(f)
def describe(y,z):
    audio=y.mean(1).astype(float)
    def rms(x):return x.reshape(-1,960).std(-1)
    cup=rms(z[:,4].astype(float))
    level=db(rms(audio))
    t=(np.arange(len(cup))+.5)/50.
    def window(a,b):return (t>=a)&(t<b)
    def avg(x):return gaussian_filter1d(x,1.8)
    active=(avg(cup)>75)&(avg(level)>-43)
    sounding=np.nonzero(active)[0]
    tones=[];peaks=[]
    for a in np.arange(2.,9.7,.176):
        if not active[window(a,a+.175)].any():continue
        mask=slice(round(fs*a),round(fs*(a+.175)))
        c=z[mask,4]
        if c.std()>85:
            freq=pitch(*spectrum(c,fs))
            if 100<freq<700:tones.append(freq)
    if not tones:tones=[0]
    return dict(on=t[sounding[0]] if len(sounding) else 0,
        off=t[sounding[-1]] if len(sounding) else 0,
        catch=np.sum((~active)&window(4.57,6.01))*.02,
        cuts=np.sum((~active)&(window(2.91,4.57)|window(6.01,8.96)))*.02,
        fmin=min(tones),fmax=max(tones),middle=np.median(tones),
        crest=max(avg(level)),soft=np.percentile(level[active],10) if active.any() else -100,
        gas=z[window(1.2,1.75).repeat(960),12].mean()-z[-1,12],
        peak=abs(y).max(), gap=z[:,5].max(),pre=max(avg(level)[window(0,1.1)]),
        hiss=max(avg(level)[window(10.3,11.6)]))
def repeat(numbers,repeat=16,base=4002,name='repeat',maker=None):
    rng=np.random.default_rng(base)
    seeds=[45363,*map(int,rng.integers(1,0x7fffffff,repeat-1))]
    bodies=ensemble()
    xb=[(i,veil(bodies[i],**lean_in(bodies[i])) if maker is None else maker(i,bodies[i])) for i in numbers]
    def trial(task):
        i,x,s=task
        y,z=synth(x,s,True)
        return dict(player=i,seed=s,**{k:round(float(v),4) for k,v in describe(y,z).items()})
    rows=[]
    with ThreadPoolExecutor(7) as pool:
        for v in pool.map(trial,[(i,x,s) for i,x in xb for s in seeds]):
            rows.append(v)
            if len(rows)%repeat==0:
                print(v['player'],','.join(k for k in v if k not in ('player','seed')),flush=True)
                print(np.percentile(np.array([list(a.values())[2:] for a in rows[-repeat:]]),[0,50,100],axis=0).round(2),flush=True)
                json.dump(rows,open('build/'+name+'.json','w'),indent=1)
    return rows
if __name__=='__main__':repeat([1,11,6,9,12],int(sys.argv[1]) if len(sys.argv)>1 else 24)

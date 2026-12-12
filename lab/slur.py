"""Probe the basins of attraction during transitions. Only physical targets change."""
from holdout import *
from functools import lru_cache
from itertools import product
# A short-lived overshoot in tension. A positive value acts in the direction
# of the slur. A negative gap is an anticipatory lip compression.
def steer(x,start,n,previous,profile):
    duration,tension,openness,power,seal,stretch=profile
    if duration<1 or n==previous:return
    j=round(start*1000)
    v=x[j:j+duration]
    t=np.linspace(0.,1.,len(v))
    weight=np.minimum(1.,(1-t)*2.1)
    w=weight**2*(3-2*weight)
    v[:,keys.index('hz')]*=1+np.sign(n-previous)*tension*w
    v[:,keys.index('gap')]+=openness*w
    v[:,keys.index('pressure')]*=1+power*w
    v[:,keys.index('seal')]+=seal*w
    v[:,keys.index('stretch')]*=1+stretch*w
@lru_cache(None)
def example(st,p,n,delta,effort,seed):
    t=.242+delta
    seq=[(0,t-delta,p),(t,t+.246,n)]
    return performance(seq,st,effort)[:round((t+.246)*1000)]
def trial(z):
    st,p,n,delta,effort,seed,options=z
    t=.242+delta
    x=example(st,p,n,delta,effort,seed).copy()
    steer(x,t,n,p,options)
    y,m=synth(x,seed,True)
    d=hz_of(n)
    start=round(t*fs)
    f=m[start:,0]
    a=hz(f[-5000:])
    b=hz(f[3160:7100])
    low=db(np.min([np.std(f[k:k+576]) for k in range(0,2880,288)]))
    ref=db(f[-4500:].std())
    return abs(1200*np.log2(max(.3,a)/d)),abs(1200*np.log2(max(.3,b)/d)),float(low-ref)
def validate(group,settings):
    with ThreadPoolExecutor(8) as pool:
        results=[]
        for op in settings:
            data=list(pool.map(trial,[(*v,op) for v in group]))
            a,b,c=np.array(data).T
            k1,k2=sum(a>35),sum(b>35)
            print(op,'fail',k1,'early',k2,'drop',round(np.median(c),1),'bad',[(group[j][1],group[j][2]) for j in np.where(a>35)[0][:5]],flush=True)
            results.append([op,k1,k2,np.median(c),data])
        return results
if __name__=='__main__':
    entries=json.load(open('lab/cache/rev1/holdout-v2.json'))
    for up in (False,True):
        group=[(st,p,n,d*.001,energy,791*ix+k*11+5) for ix,k,st,p,n,d,energy,early,err,amp,vol in entries if (n>p)==up and (abs(err)>35 or abs(early)>35)]
        print('up' if up else 'down',len(group))
        opt=[(0,0,0,0,0,0)]+[(t,q,0,0,0,0) for t,q in product([18,32,48],[.055,.105,.15,.205])]
        opt+=[(32,.117,g,a,s,h) for g,a,s,h in ((-.09,-.18,0.,0),(.075,.1,0.,0.),(-.135,0,.66,0),(.06,-.28,.22,0),(-.09,0,.23,.044 if up else -.044))]
        opt+=[(35,.06,g,0,0,h) for g,h in [(0,.065 if up else -.065),(-.09,.065 if up else -.065)]]
        res=validate(group,opt)
        Path('build/slur-'+str(up)+'.json').write_text(json.dumps([group,res],default=float))

def transient(x,notes,style,amp,params=(32,.105,48,.15,0),seed=3141):
    up,a,down,b,p=params
    for prev,note in zip(notes,notes[1:]):
        start,end,n=note
        interval=n-prev[2]
        if start-prev[1]>.048 or abs(interval)<2:continue
        target=(up,a,0,p,0,0) if interval>0 else (down,b,0,p,0,0)
        steer(x,start,n,prev[2],target)
    return synth(x,seed,diag=True)

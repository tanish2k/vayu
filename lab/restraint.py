"""How much of one sustained note comes from motion of the hand?"""
from modulation import *
def takes(n,s,controls,length=2.65,seeds=(57726,)):
    def play(q):
        i,j=q
        y=clip(n,s,seed=seeds[j],hold=round(length*1000),**controls[i])
        return y,spectral(y,n)
    with ThreadPoolExecutor(3) as pool:
        a=list(pool.map(play,[(i,j) for i in range(len(controls)) for j in range(len(seeds))]))
    return a
def rows(n,s,controls,name,seeds=(57726,)):
    a=takes(n,s,controls,3.031,seeds)
    line()
    for j,b in enumerate(controls):
        rows=a[j*len(seeds):(j+1)*len(seeds)]
        r=[k for y,k in rows if k]
        if r:print('%d  '%j,row({k:np.array([v[k] for v in r]) for k in r[0]},True))
    w=np.hstack([v[0] for v in a[::len(seeds)]])
    sf.write(cache/(name+'.wav'),w*.747/max(abs(w)),fs,subtype='PCM_24')
if __name__=='__main__':
    ch=[dict(motion=m,vibrato=u,shaping=b,air=a,shear=t) for m,u,b,a,t in [
        (.61,.082,.88,.935,1.),(.32,.048,.88,.91,.7),(.4,.025,.71,1.085,.76),
        (.48,.013,.68,.966,.76),(.4,.062,.8,1.061,.556),(.14,.035,.894,1.1,.68)]]
    rows(58,0,ch,'rests',seeds=(77742,1219,47717))

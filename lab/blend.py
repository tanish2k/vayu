"""Explore a continuous path across the three dynamics of one fingering.
Only the player changes. The acoustic system is fixed at the design geometry.
"""
from firmer import *
from scipy.interpolate import PchipInterpolator
from functools import lru_cache
def fixed(n,ids=(0,0,0)):
    pegs=[picked(n,s,j) for s,j in enumerate(ids)]
    base=table(pegs)
    for k in ['motion','vibrato','room','sway']:base[:,keys.index(k)]=0.
    base[:,keys.index('air')]=.635
    return base
def path(base,d):
    a=base.copy()
    a[:,0]=np.log(a[:,0])
    p=PchipInterpolator(np.arange(3.),a,axis=0)(d)
    p[:,0]=np.exp(p[:,0])
    return p
def example(n,den=10):
    p=fixed(n)
    x=path(p,np.arange(2*den+1)/den)
    y=examine(n,x,301)
    return x,y
def show(n,q):
    x,y=q
    err=dev(n,y)
    for k,m in [('hz',x[:,2]),('drive',x[:,0]),('pitch',err),('amp',db(y[:,1])),('colour',y[:,2]),('close',y[:,4])]:
        print(k,np.round(m,2 if k=='close' else 0).astype(float))
def prior_file(n):return dest/f'path{n}.npz'
def pilot(notes,workers=2):
    def work(n):
        if prior_file(n).exists() or not (dest/f'r{n}-2.npz').is_file():return
        x,y=example(n)
        np.savez(prior_file(n),x=x,y=y)
        print(n,'cents',np.round(np.clip(dev(n,y),-99,99)).astype(int),'rms',db(y[[0,10,20],1]).round(1),
            'onset',int(y[:,5].max()),flush=True)
    with ThreadPoolExecutor(workers) as pool:list(pool.map(work,notes))
if __name__=='__main__':pilot([int(n) for n in sys.argv[1:]] or order)

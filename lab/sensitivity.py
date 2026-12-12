"""Local sensitivity to movements of a player's muscles at a sustained pose.
Each parameter step starts from the same state with the same stream of noise.
"""
from firmer import *
from assay import curve
gestures=dict(pressure=.03,hz=.012,gap=.018,lean=.024,tongue=.027,rimForce=.37,quality=.072,stretch=.019,glottis=2.)
def small(p,k,v):
    return p[k]*(1.+v) if k in ['pressure','hz'] else p[k]+v
def sensitivity(n,s,j=0,before=491,ms=212,amp=1.,seed=173,**kw):
    p={**picked(n,s,j),'air':.16,'motion':0.,'vibrato':0.,'sway':0.,'room':.0,**kw}
    rows=[p]+[{**p,k:small(p,k,sign*dv*amp)} for k,dv in gestures.items() for sign in [-1.,1.]]
    t,a=curve(p,rows,n,-999,ms,seed,before=before)
    y=np.stack([a[:,:,0],a[:,:,2],db(a[:,:,10]),db(a[:,:,5]),db(a[:,:,6]),a[:,:,9]*100],axis=-1)
    central=y[0,-15:].mean(0)
    delta=y[1:]-y[0:1]
    slopes=(delta[1::2]-delta[::2])/(2*amp)
    changes=slopes[:,-15:].mean(1)
    error=abs(delta[1::2]+delta[::2]).mean(1)/(2*amp)
    return t,changes,error,slopes,central
def show(n,s,k=0,**kw):
    t,b,d,c,a=sensitivity(n,s,k,**kw)
    print('  3% pressure etc  cents    dB  high  flow   oral   shut   non-lin')
    for name,u,v in zip(gestures,b,d):
        print('%15s'%name,(' %6.3f'*6)%tuple(u),v[0].round(2))
def survey(notes,workers=2):
    def solve(item):
        n,s=item
        t,b,e,c,a=sensitivity(n,s)
        np.savez(dest/f'd{n}-{s}.npz',t=t,b=b,e=e,c=c,a=a)
        print(n,s,'base',a[:3].round(2),'cents',b[:,0].round(2),flush=True)
    items=[(n,s) for n in notes for s in range(3) if not (dest/f'd{n}-{s}.npz').exists() and (dest/f'r{n}-{s}.npz').exists()]
    with ThreadPoolExecutor(workers) as pool:list(pool.map(solve,items))
if __name__=='__main__':survey([int(a) for a in sys.argv[1:]] or order)

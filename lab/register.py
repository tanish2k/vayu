"""Restore the same state to compare motions at a register change."""
from willow import *
from ctypes import c_double
from scipy.stats import qmc
w=CDLL('build/wood.dylib')
w.hold.argtypes=(c_void_p,c_int,c_int,c_uint32);w.hold.restype=c_void_p
w.done.argtypes=(c_void_p,);w.done.restype=None
w.exchange.argtypes=(c_void_p,c_void_p,c_int,c_double,c_void_p,c_int,c_int,c_void_p);w.exchange.restype=None
class Challenge:
    def __init__(self,j,notes,seed=1532):
        self.cases=[]
        gen=np.random.default_rng(seed)
        def setup(args):
            a,b,amt,t,key=args
            p=score(.001,**pose(a,j,amt))
            ref=w.hold(p.ctypes.data,int(a),t,key)
            x=score(.001,**pose(b,j,amt))
            return a,b,ref,x,float(concert(b))
        jobs=[(a,b,float(gen.uniform(.923,1.102)),int(gen.integers(465,683)),int(gen.integers(100000))) for a,b in notes]
        with ThreadPoolExecutor(8) as pool:self.cases=list(pool.map(setup,jobs))
    def __del__(self):
        for _,_,ref,_,_ in self.cases:w.done(ref)
    def render(self,gestures,limit=203):
        assert limit<=360
        g=np.ascontiguousarray(gestures,dtype=np.float64)
        assert g.shape==(len(g),9)
        def run(c):
            first,b,ref,x,f=c
            result=np.empty((len(g),4))
            w.exchange(ref,x.ctypes.data,b,f,g.ctypes.data,len(g),limit,result.ctypes.data)
            return result
        with ThreadPoolExecutor(8) as pool:return np.array(list(pool.map(run,self.cases))).transpose(1,0,2)
def test():
    moves=[[10,20,8,0,0,0,0,0,0],[25,26,8,.68,.355,.13,0,0,0],
           [8,10,8,.94,.23,.09,0,0,0],[8,7,8,0,0,0,.96,0,0],
           [3,9,8,.73,.37,.11,.67,0,0],[5,12,9,.65,.3,.08,0,.815,0],
           [9,8,7,0,.68,.15,0,0,.12],[7,8,6,.85,.33,.062,0,0,-.074]]
    for st in range(3):
        jobs=[(69,50),(72,53),(74,55),(76,57),(79,60),(82,63),(72,67),(69,68),(71,61),(70,62),(79,64),(76,61),(78,55),(74,62),(81,50),(74,58)]
        results=Challenge(st,jobs).render(moves)
        print(st)
        for j,r in enumerate(results):print(j,np.round(r[:,0]).astype(int), round(np.median(r[:,1])))
if __name__=='__main__':test()

def candidates(st,seed,amt=256):
    # pulse span, release, tongue excursion, pressure reduction, gap,
    # lower jaw, tongue against reed, throat constriction, span
    lo=[1.,4.,3.,.03,-.23,-.08,0.,0.,-.12]
    hi=[29.,31.,28.,1.,.65,.22,1.,1.,.115]
    r=qmc.scale(qmc.Sobol(9,seed=seed).random(amt),lo,hi)
    r[1::2,6]=0.
    r[::3,7]=0.
    r[::7,6]=.99
    jobs=[(69,50),(72,53),(74,55),(75,56),(79,60),(82,63),(80,62),(73,58)]
    c=Challenge(st,jobs,seed)
    data=c.render(r,178)
    def score(a):
        t=a[:,:,0]
        err=np.sum(t>=178,axis=1)
        return np.mean(t,axis=1)+.65*np.max(t,axis=1)+61*err-9*np.log10(np.median(a[:,:,1],axis=1)+1.)
    loss=score(data)
    best=np.argsort(loss)[:16]
    print(st,'initial',r[best[0]].round(3),data[best[0],:,0].round(),flush=True)
    j2=[(n,n-19+k) for n in [69,73,77,79,82] for k in [0,1,3,5]]
    j2+=[(76,57),(72,50),(70,52),(75,58),(74,62),(78,64),(69,55),(75,50)]
    d2=Challenge(st,j2,seed+29).render(r[best],202)
    loss2=score(d2)
    for k in np.argsort(loss2)[:4]:
        print('  ',round(loss2[k]),r[best[k]].round(3),np.percentile(d2[k,:,0],[10,50,90,100]).round(),np.round(np.median(d2[k,:,1])),flush=True)
    np.savez('build/probe-wind'+str(st),r=r,data=data,loss=loss,best=best,d2=d2,loss2=loss2)
if __name__=='__main__' and 'search' in __import__('sys').argv:
    for s in [1,2,0]:candidates(s,3161+s)

def rule():
    actions=[
        [17,8,17,.30,.25,.11,.995,.64,0],
        [17,8,18,.10,.32,.17,1.,.0,0.],
        [17,7,14,.25,.15,.14,1.,.84,.015],
        [13,7,15,.2,.18,.09,1.,.38,0.],
        [11,9,13,.2,.17,.065,.99,.8,0.],
        [12,9,11,.19,.19,.08,.87,.71,0.],
        [12,10,11,.27,.18,.08,.96,.825,0.],
        [16,7,16,.28,.11,.12,1.,.86,.012],
        [14,9,14,.12,.21,.08,.97,.7,.038],
        [25,7,14,.08,.22,-.04,0.,.954,.06],
        [19,6,11,.23,.18,.0,0.,.953,.06],
        [12,6,11,.15,.09,.02,0.,.96,.06],
        [17,10,14,.26,.24,.06,.98,.567,.06],
        [15,10,12,.16,.17,.05,.99,.65,.05],
        [11,5,13,.10,.14,.1,.99,.82,.03],
        [14,10,18,.14,.24,.12,1.,.19,.02]]
    for st in [0,1,2]:
        jobs=[(j,j-19+k) for j in range(69,83) for k in [0,0,1,3,6]]
        jobs+=[(75,50),(81,52),(71,65),(78,64),(74,62),(69,68),(77,53),(82,50)]
        x=Challenge(st,jobs,seed=519+st).render(actions,164)
        np.savez('build/cross'+str(st),a=actions,r=x)
        print('start',st)
        for j,row in enumerate(x):
            print(j,int(sum(row[:,0]>149)),np.round(np.percentile(row[:,0],[50,95,100])).astype(int),round(np.median(row[:,1])),flush=True)

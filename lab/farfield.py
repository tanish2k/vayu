"""Resolution and angular checks on the independent bell model."""
from exterior import *
from concurrent.futures import ProcessPoolExecutor
import os,sys

def initialize(kwargs):
    global g
    g=Mesh(**kwargs)
def solve_one(f):
    q=g.solve(f)
    # Divide by the forward pressure at the entrance, unit m^3/s there.
    a=.5*(q.imped+rho*c/(pi*g.r[0]**2))
    return np.r_[q.reflection(g.r[0]),q.bell/a,q.far(np.arange(181))/a,q.efficiency()]
def record(file,f,threads=6,**kwargs):
    start=perf_counter()
    with ProcessPoolExecutor(threads,initializer=initialize,initargs=(kwargs,)) as p:
        rows=[]
        for vals in p.map(solve_one,f,chunksize=3):
            rows.append(vals)
            if len(rows)%100==0:print(len(rows),round(perf_counter()-start,2),flush=True)
    y=np.array(rows)
    print(file,len(f),'in',round(perf_counter()-start,2),'power error',abs(y[:,-1]-1).max(),flush=True)
    np.savez('build/'+file,f=f,reflection=y[:,0],bell=y[:,1],far=y[:,2:-1],**kwargs)
def read(file='ext15'):
    return np.load('build/'+file+'.npz')
def convergence(hs):
    print('dB magnitude, phase difference from finest mesh in degrees')
    ref=read('ext'+str(hs[-1]))
    for h in hs[:-1]:
        probe=read('ext'+str(h))
        f=probe['f']
        print(h*.1,'mm')
        for k in ('reflection','bell','far'):
            d=probe[k]/ref[k]
            if k=='far':d=d[:,0]
            for lower,upper in [(150,1600),(1600,4000),(4000,8000),(8000,14000)]:
                m=d[(f>=lower)&(f<upper)]
                print(k,upper,np.round(np.percentile(abs(20*np.log10(abs(m))),[50,95]),3),
                      np.round(np.percentile(abs(np.angle(m,deg=True)),[50,95]),2))
if __name__=='__main__':
    os.environ['VECLIB_MAXIMUM_THREADS']='1'
    os.environ['OPENBLAS_NUM_THREADS']='1'
    if len(sys.argv)==1:
        hs=[30,20,15,10,7]
        f=np.r_[np.arange(140.,2250.,76.),np.arange(2250.,13100.,267.)]
        for h in hs:record('ext'+str(h),f,h=h*.1*mm)
        convergence(hs)
    else:
        for h in map(int,sys.argv[1:]):
            f=np.r_[np.arange(55.,2800.,10.),np.arange(2800.,9500.,44.),np.arange(9500.,16500.,109.)]
            record('master'+str(h),f,h=h*.1*mm)

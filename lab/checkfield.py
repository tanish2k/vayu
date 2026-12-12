"""Compare the WASM transient field and frequency-domain consistent FEM."""
from cap import *
from farfield import record
from scipy.fft import rfft
import os,sys
def reference(file='checkbell',z=z0[3:],r=r0[3:],size=.9):
    f=np.r_[np.arange(50.,2600.,25.),np.arange(2600.,7600.,50.),np.arange(7600.,16400.,100.)]
    record(file,f,z=z,r=r,h=.001*size,R=.11671)
def data(size):
    a=np.fromfile('build/mesh'+str(round(size*1e3))+'.bin',dtype=np.float64)
    sub,L,R,ticks,_=a[:5]
    return a[5:].reshape(-1,int(L)+2),int(sub),R
def vs(f,h,axial=True):
    y,sub,R=data(h)
    n=int(96000*sub)
    i=f.astype(int)
    # The outer pressure is referred to a sphere around the end plane.
    # Remove the extra propagation before comparing the far pressure.
    x=y[:,0]
    b=y[:,1]
    a=y[:,2:]
    if axial:a=a.sum(1)[:,None]
    else:a=a@legvander(np.cos(np.radians(np.arange(181))),a.shape[1]-1).T
    z=np.exp(2j*pi*f[:,None]*R/c)
    return rfft(x,n)[i],rfft(b,n)[i],rfft(a,n,axis=0)[i]*z
def report(file,sizes=(3,2.5,2,1.5,1)):
    q=read(file)
    f=q['f']
    ref=q['reflection'],q['bell'],q['far']
    for h in sizes:
        x=vs(f,h)
        print('%4.1f'%h,' '.join('%.3f/%+.1f/%+.1f/%.1f'%tuple(m) for m in metrics(f,ref,x)))
        d=x[2][:,0]/ref[2][:,0]
        print('phase',np.round(np.percentile(abs(np.angle(d,deg=True))[f<3500],[50,95]),3),'max',abs(x[0]).max())
    for name,stretch in [('plane',0.),('cap',1.)]:
        x=model(f,z0[3:],r0[3:],name,stretch)
        print(name,' '.join('%.3f/%+.1f/%+.1f/%.1f'%tuple(m) for m in metrics(f,ref,x)))
if __name__=='__main__':
    os.environ['VECLIB_MAXIMUM_THREADS']='1'
    os.environ['OPENBLAS_NUM_THREADS']='1'
    if 'compute' in sys.argv:reference()
    report('checkbell')

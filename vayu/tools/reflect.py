"""Synthetic pulse-reflectometry comparison for VĀYU's valve block.

The layer peeling below assumes ideal matched cylindrical leads. This is
a bandwidth and magnitude check, not an inverse measurement of our design.
"""
import numpy as np
from cavity import source,rad,sound,area,out,scattering
dx=sound/(2*50000)
loops=np.array([177.,90.,286.])

def strip(s,f,n,origin=28):
    # A matched lead avoids truncating the negative-time ringing of the
    # limited bandwidth response at the entrance to the valve section.
    delay=np.exp(1j*2*np.pi*f/50000)
    R=s/(delay**origin)
    x=(np.arange(n)-origin)*dx
    r=rad;result=[]
    for j in range(n):
        rho=np.real(R[0]+2*R[1:].sum())/(2*len(R)-1)
        r*=np.sqrt((1-rho)/(1+rho))
        R=delay*(R-rho)/(1-rho*R)
        result.append(r)
    return x,np.array(result)
def response(K,M,f):
    return scattering(K,M,np.maximum(f,.0001))
def series(a,b):
    den=1/(1-a[:,1,1]*b[:,0,0])
    r=np.empty_like(a)
    r[:,0,0]=a[:,0,0]+den*a[:,0,1]*a[:,1,0]*b[:,0,0]
    r[:,0,1]=den*a[:,0,1]*b[:,0,1]
    r[:,1,0]=den*a[:,1,0]*b[:,1,0]
    r[:,1,1]=b[:,1,1]+den*b[:,0,1]*b[:,1,0]*a[:,1,1]
    return r
def cylinder(f,L):
    return np.exp(-2j*np.pi*f*L/sound)[:,None,None]*np.array([[0,1],[1,0]])

def sweep(f,mask,parts):
    total=cylinder(f,0)
    for i in [2,1,0]:
        if mask&(1<<i):
            L=parts[3*i][0]+loops[i]-parts[3*i+1][0]-parts[3*i+2][0]
            total=series(total,parts[3*i+1][1])
            total=series(total,cylinder(f,L))
            total=series(total,parts[3*i+2][1])
        else:total=series(total,parts[3*i][1])
        if i:total=series(total,cylinder(f,4.84))
    return total
def models(f,h=.39,root=out):
    parts=[]
    for i in range(9):
        a=np.load(root/f'{i}-{h:.3f}.npz')
        parts.append((float(a['L']),response(a['K'],a['M'],f)))
    return parts
def band(f,top):
    return .5+.5*np.cos(np.pi*np.clip(f*2/top-1,0,1))
def profiles(h=.39,top=15000,root=out):
    f=np.fft.rfftfreq(4095,1/50000)
    parts=models(f,h,root)
    results={}
    for mask in range(8):
        R=sweep(f,mask,parts)
        curve=strip(R[:,0,0]*band(f,top),f,250)
        results[mask]=(*curve,R)
    return results
if __name__=='__main__':
    import argparse
    p=argparse.ArgumentParser()
    p.add_argument('--formed',action='store_true')
    p.add_argument('--size',type=float)
    p.add_argument('--band',type=float,default=15000)
    opt=p.parse_args()
    h=opt.size or (.35 if opt.formed else .39)
    target=out/'formed' if opt.formed else out
    for mask,(x,r,s) in profiles(h,opt.band,target).items():
        pick=np.argmin(r)
        print('%d  min %.2f mm at %.1f mm  max %.2f  max |R| under 2 kHz %.2f'%(mask,r[pick],x[pick],r.max(),abs(s[:164,0,0]).max()))
        if mask==0:print(r[22:54].round(2))

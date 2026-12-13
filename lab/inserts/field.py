"""Propagate a band-limited incident pulse, retaining the resonant tail."""
from pathlib import Path
import ctypes as C
import json
import numpy as np
from time import monotonic

def window(sub):
    u=np.arange(-24*sub,24*sub+1)
    a=np.pi*u/(24*sub)
    w=.35875+.48829*np.cos(a)+.14128*np.cos(2*a)+.01168*np.cos(3*a)
    return .68*np.sinc(.68*u/sub)*w

def field(g,ticks=6144,native=None):
    t0=monotonic()
    if native is None:
        native=C.CDLL('build/inserts/field.dylib')
    def at(name,n,dtype=C.c_double):
        fun=getattr(native,name);fun.restype=C.POINTER(dtype)
        return np.ctypeslib.as_array(fun(),(n,))
    k=g['kind']
    pts=np.array(g['points'])
    tri=np.asarray(g['tri'],dtype=np.int32)
    n=len(pts);R=g['R'];L=int(np.ceil(7+R*2*np.pi*14500/346.2))
    assert n<=56000 and len(tri)<=336000 and g['count']<=800 and L<=80
    at('coords',pts.size)[:]=pts.ravel()
    at('triangles',tri.size,C.c_int)[:]=tri
    probes=at('sensors',12,C.c_int)
    for j,z in enumerate(np.linspace(-61,0,12)*346.2/96000):
        d=np.abs(pts[:,0]-z)+10*pts[:,1]
        probes[j]=d.argmin()
        assert d.min()<g['h']*.002
    native.precision(C.c_double(.49),1)
    a=g['rim']
    # This first tick is shorter than the travel time to the rim.
    sub=native.solve(n,tri.size//3,a,g['inlet'],a,g['ring'],g['count'],L,C.c_double(R),1,1)
    info=at('info',12)
    assert sub>0 and sub<=56,(sub,pts[int(info[10])])
    stride=int(info[3])
    data=np.empty((ticks*sub,stride))
    data[:sub]=at('waves',sub*stride).reshape(sub,stride)
    disk=np.zeros(a,np.int32)
    for p,q in [(0,1),(1,2),(2,0)]:
        ij=tri.reshape(-1,3)[:,[p,q]]
        disk[ij[(ij<a).all(1)].min(1)]=1
    native.continueField((ticks-1)*sub,C.c_void_p(data[sub:].ctypes.data),C.c_void_p(disk.ctypes.data))
    assert abs(info[7]*1e9-g['volume'])<1e-5 and info[5]<1e-9
    energy=info[1]+info[2]
    print(k,n,'nodes, sub',sub,'energy',round(energy,8),'flux error',info[5],'time',round(monotonic()-t0,1),flush=True)
    assert energy<1.000001 and energy>.1
    # Same symmetric low-pass as engine/bell/kernel.ts. Include the
    # negative times of the zero-phase decimation at the input port.
    filt=window(sub)
    from scipy.signal import upfirdn
    waves=upfirdn(filt,data[:,:L+27].T,down=sub)
    return waves,L,sub,info.copy()

if __name__=='__main__':
    import sys
    folder=Path(sys.argv[1])
    for name in sys.argv[2:]:
        g=json.loads((folder/(name+'.grid')).read_text())
        waves,L,sub,info=field(g)
        np.savez(folder/(name+'.waves.npz'),waves=waves,L=L,sub=sub,info=info,R=g['R'])

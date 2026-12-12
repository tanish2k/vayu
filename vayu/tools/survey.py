"""Isochronous field on a meridian of the bell. Sample pressure directly,
recover particle velocities from the gradients of the velocity potential.
"""
import os
for k in ['VECLIB_MAXIMUM_THREADS','OMP_NUM_THREADS','OPENBLAS_NUM_THREADS']:
    os.environ[k]='1'
from pathlib import Path
from ctypes import c_int, c_double, c_void_p, CDLL
import json
from time import perf_counter
import numpy as np
from scipy.sparse import csr_matrix, coo_matrix
from scipy.interpolate import CubicSpline
import matplotlib.tri as mt

root=Path(__file__).resolve().parents[2]
out=root/'build/vayu/plane'
settings=json.loads((out/'grid.json').read_text())
t=np.fromfile(out/'tri',np.int32).reshape(-1,3)
xy=np.fromfile(out/'xy',np.float64).reshape(-1,2)
wall=np.array(settings['wall'])*.001
z0=wall[0,0];rL=wall[-1,1]
rho=1.176
sound=346.2
up,down,rad=104,32,24
width,height=up+down+1,rad+1
def positions():
    q=np.linspace(0,1,rad+1)
    return q*(1.+.77*(1-q))
def samples():
    u=np.linspace(0,1,up+1)
    v=np.linspace(0,1,down+1)[1:]
    z=np.r_[z0*(1-u)*(1-.85*u),.036*v*(1+v)]
    r=np.interp(z,wall[:,0],wall[:,1])+.32*np.maximum(z,0.)
    rv=r[None,:]*positions()[:,None]
    return z,r,rv
def support():
    # A P1 probe and its vertex-patch gradients. The face weight is
    # proportional to the annular volume, including on the symmetry axis.
    z,r,R=samples()
    id=mt.Triangulation(*xy.T,t).get_trifinder()
    loc=np.stack([np.tile(z,height),R.flatten()],axis=1)
    safe=loc.copy()
    safe[:,0]=np.maximum(safe[:,0],z0+1.e-10)
    safe[:,1]=np.maximum(1.e-11,safe[:,1]-1.e-9)
    tri=id(*safe.T)
    if np.any(tri<0):raise ValueError(('probe outside field',safe[tri<0][:8]))
    group=t[tri]
    P=xy[group]
    M=np.concatenate([P,np.ones((len(P),3,1))],axis=-1)
    weights=np.linalg.solve(M.transpose(0,2,1),np.c_[loc,np.ones(len(loc))][...,None])[...,0]
    assert weights.min()>-1.e-5 and weights.max()<1.00001
    ids=np.arange(len(loc)).repeat(3)
    W=coo_matrix((weights.flatten(),(ids,group.flatten())),shape=(len(loc),len(xy))).tocsr()
    zz=xy[t,0];rr=xy[t,1]
    dz=np.roll(zz,-1,axis=1)-zz;dy=np.roll(rr,-1,axis=1)-rr
    twice=dz[:,0]*dy[:,1]-dz[:,1]*dy[:,0]
    area=twice*rr.sum(axis=1)
    average=coo_matrix((area.repeat(3),(t.flatten(),np.arange(len(t)).repeat(3))),shape=(len(xy),len(t))).tocsr()
    average=average.multiply(1/np.ravel(average.sum(axis=1))[:,None])
    def grad(d):
        val=-np.roll(d,-1,axis=1)/twice[:,None]
        return coo_matrix((val.flatten(),(np.arange(len(t)).repeat(3),t.flatten())),shape=(len(t),len(xy))).tocsr()
    # Derivative of a coordinate, independent of the triangle orientation.
    np.testing.assert_allclose(grad(dy)@xy[:,0],1.,atol=1.e-10)
    np.testing.assert_allclose(grad(-dz)@xy[:,1],1.,atol=1.e-10)
    A=average@grad(dy)
    B=average@grad(-dz)
    # Reflect the radial gradient at the axis. Project the pressure
    # gradient onto the tangent on the hard wall, up to the end disk.
    axis=xy[:,1]<1.e-10
    edge=np.abs(xy[:,1]-np.interp(xy[:,0],*wall.T))<1.e-10
    edge&=xy[:,0]<-1.e-7
    a=np.arctan(np.interp(xy[:,0],wall[:,0],np.gradient(wall[:,1],wall[:,0])))
    C=np.cos(a);S=np.sin(a)
    F=csr_matrix(A.multiply((1.-edge*S*S)[:,None])+B.multiply((edge*C*S)[:,None]))
    G=csr_matrix(B.multiply((1.-edge*C*C-axis)[:,None])+A.multiply((edge*C*S)[:,None]))
    X=W@F;Y=W@G
    assert np.max(abs(W@xy-loc))<1.e-10
    assert np.max(abs(X@np.ones(len(xy))))<1.e-7
    assert np.max(abs(Y@np.ones(len(xy))))<1.e-7
    take=np.unique(np.r_[W.indices,X.indices,Y.indices,np.arange(settings['args'][4])])
    return take.astype(np.int32),W[:,take],X[:,take],Y[:,take]
def solve(take):
    lib=CDLL(str(out/'solver.dylib'))
    marks=np.array(settings['probes'],dtype=np.int32)
    pref=np.fromfile(out/'filter')
    factor=settings['sub']
    cap=np.zeros((588,2*len(take)+settings['args'][4]+up),dtype='<f4')
    lib.surveyGrid.argtypes=[c_void_p,c_int,c_int,c_void_p,c_void_p,c_int,c_void_p,c_int,c_int]
    from ctypes import memmove,string_at
    for api,data in [(lib.coords,xy),(lib.sensors,marks),(lib.triangles,t)]:
        api.restype=c_void_p
        memmove(api(),data.ctypes.data,data.nbytes)
    z=samples()[0]
    assert lib.surveyGrid(take.ctypes.data,len(take),factor,pref.ctypes.data,cap.ctypes.data,up,z.ctypes.data,len(t),settings['args'][5])==1
    lib.precision.argtypes=[c_double,c_int];lib.precision(.49,1)
    lib.solve.argtypes=[c_int]*8+[c_double,c_int,c_int]
    print('Sampling',len(take),'of',len(xy),'vertices,',width,'by',height,'grid points',flush=True)
    start=perf_counter()
    sub=lib.solve(*settings['args'])
    assert sub==factor,(sub,factor)
    lib.waves.restype=c_void_p
    lib.info.restype=c_void_p
    info=np.frombuffer(string_at(lib.info(),12*8),dtype=float)
    assert info[3]==107. and info[5]<1.e-10,info
    Path(out/'waves').write_bytes(string_at(lib.waves(),sub*588*107*8))
    np.save(out/'readings',cap[:,:2*len(take)].reshape(588,2,-1))
    np.save(out/'forces',cap[:,2*len(take):-up])
    np.save(out/'mass',cap[:,-up:])
    print('Field',round(perf_counter()-start,2),'s',np.max(abs(cap)),flush=True)
if __name__=='__main__':
    take,W,X,Y=support()
    solve(take)

"""Sample the same P1 field as the insert banks, with its longer decay.

Pressure is the centred derivative of velocity potential. Recover particle
velocity via the volume-weighted gradient at each mesh vertex. The probe
lattice skips solid regions. At the rim retain the weak normal traction.
"""
import ctypes as C
import json
from pathlib import Path
import numpy as np
import matplotlib.tri as mt
from scipy.sparse import coo_matrix, csr_matrix

from field import field, window

folder = Path('build/inserts/rebuilt')
wall = np.array(json.loads(Path('engine/bell/spun.json').read_text()))*.001
up, down, radial = 96, 48, 28
bias_z, bias_r, far = .69, .23, .110
shape = (radial+1, up+down+1)
rho, c = 1.176, 346.2


def lattice():
    u = np.linspace(0,1,up+1)
    w = np.linspace(0,1,down+1)[1:]
    z = np.r_[wall[0,0]*(1-u)*(1-bias_z*u), .5*far*w*(1+w)]
    r = np.interp(z,*wall.T) + .16*np.maximum(z,0)
    q = np.linspace(0,1,radial+1)
    return z, r, q*(1+bias_r*(1-q))


def support(g):
    xy = np.array(g['points'])
    tri = np.array(g['tri']).reshape(-1,3)
    z, r, frac = lattice()
    loc = np.c_[np.tile(z,radial+1),np.outer(frac,r).ravel()]
    # At the curved bell the triangulation uses a piecewise linear wall.
    # Step inward by 0.003 mm at a wall to avoid round-off rejections.
    safe = loc.copy()
    at_wall = (loc[:,0]<0) & (np.arange(len(loc))//len(z)==radial)
    safe[at_wall,1] -= 3.e-6
    safe[:,0] = np.maximum(safe[:,0],z[0]+1e-10)
    safe[:,1] = np.maximum(1.e-11,safe[:,1])
    finder = mt.Triangulation(*xy.T,tri).get_trifinder()
    cell = finder(*safe.T)
    air = cell>=0
    assert air[:up].all() and air.reshape(shape)[:,:int(.42*up)].all()
    chosen = tri[cell[air]]
    P = xy[chosen]
    matrix = np.concatenate((P,np.ones((len(P),3,1))),axis=-1)
    weights = np.linalg.solve(matrix.transpose(0,2,1),np.c_[safe[air],np.ones(len(P))][...,None])[...,0]
    assert weights.min()>-1e-6 and weights.max()<1.000001
    W = coo_matrix((weights.flatten(),(np.flatnonzero(air).repeat(3),chosen.ravel())),shape=(len(loc),len(xy))).tocsr()
    np.testing.assert_allclose((W@xy)[air],safe[air],atol=1.e-10)

    # P1 gradient weighted by annular cell volume. The r=0 boundary is
    # symmetric. A rigid, smooth segment has zero normal velocity.
    zz,rr = xy[tri].transpose(2,0,1)
    dz = np.roll(zz,-1,axis=1)-zz
    dr = np.roll(rr,-1,axis=1)-rr
    twice = dz[:,0]*dr[:,1]-dz[:,1]*dr[:,0]
    assert twice.min()>0
    volume = twice*rr.sum(axis=1)
    weights = coo_matrix((volume.repeat(3),(tri.ravel(),np.arange(len(tri)).repeat(3))),
                         shape=(len(xy),len(tri))).tocsr()
    average = weights.multiply(1/np.asarray(weights.sum(axis=1)))

    def gradient(d):
        val = -np.roll(d,-1,axis=1)/twice[:,None]
        return coo_matrix((val.ravel(),(np.arange(len(tri)).repeat(3),tri.ravel())),
                          shape=(len(tri),len(xy))).tocsr()

    A, B = average@gradient(dr), average@gradient(-dz)
    np.testing.assert_allclose(A@xy[:,0],1,atol=1.e-9)
    np.testing.assert_allclose(B@xy[:,1],1,atol=1.e-9)
    edges = np.vstack([tri[:,[i,(i+1)%3]] for i in range(3)])
    pairs, ids, tally = np.unique(np.sort(edges,axis=1),axis=0,return_index=True,return_counts=True)
    boundary = edges[ids[tally==1]]
    p,q = boundary.T
    u = xy[q]-xy[p]
    tangent = np.zeros_like(xy)
    np.add.at(tangent,p,u)
    np.add.at(tangent,q,u)
    # Use the inlet's physical velocity instead of imposing zero there.
    mask = (xy[:,0]>z[0]+1.e-7)&(np.hypot(*xy.T)<g['R']-1.e-6)
    tangent[~mask] = 0
    tangent[xy[:,1]<1.e-10] = [1.,0.]
    norm = np.linalg.norm(tangent,axis=1)
    cx,sx = (tangent/np.maximum(1.e-15,norm[:,None])).T
    X = W@csr_matrix(A.multiply((1-sx*sx)[:,None])+B.multiply((cx*sx)[:,None]))
    Y = W@csr_matrix(B.multiply((1-cx*cx)[:,None])+A.multiply((cx*sx)[:,None]))
    take = np.unique(np.r_[W.indices,X.indices,Y.indices,np.arange(g['rim'])]).astype(np.int32)
    return take, W[:,take], X[:,take], Y[:,take], air


def observe(name):
    g = json.loads((folder/(name+'.grid')).read_text())
    known = np.load(folder/(name+'.waves.npz'))
    take,W,X,Y,air = support(g)
    sub = int(known['sub'])
    stop = known['waves'].shape[1]
    cap = np.zeros((stop,2*len(take)+g['rim']),dtype=np.float32)
    print(name, len(take),'vertices',air.sum(),'air points',sub,'steps',cap.nbytes//1000000,'MB', flush=True)
    path = 'build/inserts/observation.dylib'
    native = C.CDLL(path)
    pref = np.ascontiguousarray(window(sub)[24*sub:])
    native.observe.argtypes = [C.c_int,C.c_void_p,C.c_int,C.c_void_p,C.c_int,C.c_void_p]
    ok = native.observe(len(take),take.ctypes.data,sub,pref.ctypes.data,stop,cap.ctypes.data)
    if not ok:
        raise ValueError('Bad observation coordinates')
    waves, _, actual, _ = field(g, native=native)
    assert actual==sub
    np.testing.assert_allclose(known['waves'],waves,rtol=1.e-10,atol=1.e-13)
    force = cap[:,-g['rim']:].astype(float).sum(axis=1)/(rho*c)
    rel = np.linalg.norm(force-waves[2])/np.linalg.norm(waves[2])
    assert rel<.0004, rel
    print('Aperture reaction agrees with independent live bank input',rel,flush=True)
    np.save(folder/(name+'.plane'),cap)


if __name__=='__main__':
    import sys
    for mute in sys.argv[1:]:
        observe(mute)

"""A three-dimensional frequency-domain reference for the piston drills.

All distances are in mm. Homogeneous inviscid Helmholtz problem, rigid
walls, unit pressure modes on the curved faces under a fully open valve.
The same radius and macroscopic contours machine the actual pistons.
No viscothermal boundary layer or flow separation in this reference.
"""
from pathlib import Path
from itertools import permutations
from dataclasses import dataclass
import time, argparse, json
import numpy as np
from scipy import sparse, linalg
from scipy.sparse import linalg as sla
from drill import Passage, channels, preset, layout, order, R, rad, contours

area=np.pi*rad**2
sound=346200.
out=Path(__file__).resolve().parents[2]/'build/vayu/cavity'
routes=layout(preset,order)[::-1]
names=['direct','start','end']
def source(i,formed=False):
    holes=channels(routes[i//3]);k=i%3
    params=contours()[i//3,k] if formed else None
    return Passage(holes[k],holes,k,params)

@dataclass
class Mesh:
    p:np.ndarray
    t:np.ndarray
    tag:np.ndarray
    layer:np.ndarray

def cut(xyz,phi,tag,near=.003):
    """Six tets per nonempty cell, clipped on linear iso-surfaces.
    All cuts along an edge use a single new index. The same global order
    of vertices selects shared diagonals of triangular prism faces.
    """
    shape=phi.shape
    sx,sy,sz=stride=(shape[1]*shape[2],shape[2],1)
    base=np.arange(phi.size,dtype=np.int32).reshape(shape)[:-1,:-1,:-1].ravel()
    xyz=xyz.reshape(-1,3);phi=phi.ravel();tag=tag.ravel()
    layer=np.repeat(np.arange(shape[0],dtype=float),sx)
    full=sx+sy+sz
    active=np.zeros(len(base),bool)
    for offset in [0,sx,sy,sz,sx+sy,sy+sz,sz+sx,full]:
        active|=phi[base+offset]<0
    base=base[active,None]
    tet=[];edge=[]
    for x,y,z in permutations(stride):
        a=base+np.array([0,x,x+y,full],np.int32)
        sign=phi[a]<0
        tet.append(a[np.all(sign,axis=1)])
        boundary=np.any(sign,axis=1)&~np.all(sign,axis=1)
        if boundary.any():edge.append(a[boundary])
    if not edge:return Mesh(xyz,np.concatenate(tet),tag,layer)
    edge=np.concatenate(edge)
    sign=phi[edge]<0
    # A Kuhn simplex already has ascending global indices.
    ordered=np.take_along_axis(edge,np.argsort(~sign,axis=1,kind='stable'),axis=1)
    counts=sign.sum(axis=1)
    one,two,three=[ordered[counts==n].T for n in [1,2,3]]
    crossed=[]
    for p in [one,two,three]:
        m=len(crossed)+1
        crossed.append((p[:m,None].astype(np.int64)*len(phi)+p[None,m:]).reshape(m*(4-m),-1))
    ids,inv=np.unique(np.concatenate([q.ravel() for q in crossed]),return_inverse=True)
    a,b=(v.astype(np.int32) for v in divmod(ids,len(phi)))
    u=phi[a]/(phi[a]-phi[b])
    points=np.arange(len(a),dtype=np.int32)+len(phi)
    # Avoid zero-volume slivers without changing connectivity. A small
    # offset stays on each edge and shrinks with mesh refinement.
    u=np.clip(u,near,1-near)
    v=points[inv]
    xyz=np.concatenate([xyz,xyz[a]+u[:,None]*(xyz[b]-xyz[a])])
    layer=np.r_[layer,layer[a]+u*(layer[b]-layer[a])]
    tag=np.r_[tag,np.where(tag[a]==tag[b],tag[a],0)]
    e,f,g=[r.reshape(p.shape) for r,p in zip(np.split(v,np.cumsum([j.size for j in crossed])[:-1]),crossed)]
    tet.append(np.stack([one[0],*e],axis=1))
    def prism(a,b,c,d,e,f):
        tet.extend(np.stack(row,axis=1) for row in [[a,b,c,d],[b,c,d,e],[c,d,e,f]])
    prism(two[0],f[0],f[1],two[1],f[2],f[3])
    prism(*three[:3],*g)
    t=np.concatenate(tet)
    active=np.zeros(len(xyz),np.int32)
    active[t]=1
    index=active.astype(bool)
    rep=active.cumsum(dtype=np.int32)-1
    return Mesh(xyz[index],rep[t],tag[index],layer[index])

def faces(mesh):
    p,t,tag=mesh.p,mesh.t,mesh.tag
    # Verify the two-manifold boundary and count tetrahedra per face.
    f=np.concatenate([t[:,k] for k in [[0,1,2],[0,1,3],[0,2,3],[1,2,3]]])
    u,v,w=np.sort(f,axis=1).astype(np.int64).T
    key=(u*len(p)+v)*len(p)+w
    _,idx,m=np.unique(key,return_index=True,return_counts=True)
    assert m.max()==2
    ext=f[idx[m==1]]
    ed=np.concatenate([ext[:,s] for s in [[0,1],[0,2],[1,2]]])
    a,b=np.sort(ed,axis=1).astype(np.int64).T
    _,count=np.unique(a*len(p)+b,return_counts=True)
    assert count.max()==count.min()==2, np.unique(count,return_counts=True)
    assert len(np.unique(a.tolist()+b.tolist()))-len(count)+len(ext)==2
    x,y,z=p[ext].transpose(1,0,2)
    measure=.5*np.linalg.norm(np.cross(y-x,z-x),axis=1)
    apertures=[measure[np.all(tag[ext]==k,axis=1)].sum() for k in [1,2]]
    return np.array(apertures)

def grid(path,h,offset=0.,near=.003,sections=2):
    steps=sections*int(np.ceil(2*R/(sections*h)))
    u=np.linspace(-1,1,steps+1)
    phi=R*np.linspace(-1.5704,1.5704,int(np.ceil(np.pi*R/h))+1)
    y=path.pair[:,1]
    y=np.arange(y.min()-rad-3+offset*h,y.max()+rad+4,h)
    a,b,c=np.ix_(u,phi,y)
    xyz=path.point(a,b,c)
    d=path.sample(a,b,c)
    # The angular grid boundaries must lie inside the solid.
    assert d[:,[0,-1]].min()>0 and d[:,:,[0,-1]].min()>0
    tag=np.zeros_like(d,dtype=np.int8)
    tag[0]=1;tag[-1]=2
    return cut(xyz,d,tag,near)

def straight(h,L=21.):
    # Analytic benchmark with planar ends.
    tx=np.linspace(0,L,int(np.ceil(L/h))+1)
    q=np.linspace(-rad-1,rad+1,int(np.ceil((2*rad+2)/h))+1)
    x,y,z=np.meshgrid(tx,q,q,indexing='ij')
    tag=np.zeros_like(x,dtype=np.int8)
    tag[0]=1;tag[-1]=2
    return cut(np.stack([x,y,z],axis=-1),np.hypot(y,z)-rad,tag)

def assemble(mesh):
    """P1 Galerkin stiffness in mm and consistent mass in mm^3.
    Condense each pressure port to one degree of freedom. All the
    contributions to its outward normal flux are summed naturally.
    """
    p,t,tag=mesh.p,mesh.t,mesh.tag
    index=np.where(tag,tag-1,1+(tag==0).cumsum(dtype=np.int32))
    n=index.max()+1
    K=M=None
    for first in range(0,len(t),92000):
        v=t[first:first+92000]
        a,b,c,d=p[v].transpose(1,0,2)
        b=b-a;c=c-a;d=d-a
        B=np.cross(c,d);C=np.cross(d,b);D=np.cross(b,c)
        J=np.abs(np.einsum('ij,ij->i',b,B))
        if J.min()<1.e-15:raise ArithmeticError('Invalid element volume')
        g=np.stack([-(B+C+D),B,C,D],axis=1)
        ks=np.einsum('ijk,ilk->ijl',g,g)/(6*J[:,None,None])
        ms=J[:,None,None]*((np.eye(4)+1)/120.)
        k=index[v]
        i,j=np.broadcast_arrays(k[:,:,None],k[:,None,:])
        rc=i.ravel(),j.ravel()
        def matrix(data):return sparse.coo_matrix((data.ravel(),rc),shape=(n,n)).tocsr()
        K=matrix(ks) if K is None else K+matrix(ks)
        M=matrix(ms) if M is None else M+matrix(ms)
    return K,M,index

def inverse(A):
    # Symmetric diagonal scaling bounds the badly cut cells. Use
    # nested iteration on a smoothed aggregate hierarchy at fine grids.
    if A.shape[0]<26500:return sla.splu(A.tocsc(),permc_spec='MMD_AT_PLUS_A').solve
    import pyamg
    d=1/np.sqrt(A.diagonal())
    D=sparse.diags(d)
    H=(D@A@D).tocsr()
    mg=pyamg.smoothed_aggregation_solver(H,B=(1/d)[:,None],max_coarse=300,
       symmetry='symmetric',strength=('symmetric',dict(theta=.003)),max_levels=10)
    P=mg.aspreconditioner()
    def vec(b):
        x,code=sla.cg(H,d*b,M=P,rtol=2.e-11,atol=1.e-15,maxiter=950)
        if code:raise ArithmeticError('PCG did not converge')
        return x*d
    def block(b):
        if b.ndim==1:return vec(b)
        return np.column_stack([vec(i) for i in b.T])
    return block

def project(K,M,order=5):
    """Boundary-preserving block Krylov basis. Each vector is a static
    solution driven by the mass of the last pressure vector. The reduced
    matrices remain symmetric and passive. The modes are not resonances
    of the whole instrument.
    """
    n=K.shape[0]
    solve=inverse(K[2:,2:])
    v=solve(-K[2:,0].toarray().ravel())
    z=np.r_[1.,0.,v]
    lift=np.column_stack([z,1-z])
    C=z@(K@z)
    static=np.array([[C,-C],[-C,C]])
    B=lift
    if order:
        for j in range(order):
            y=solve((M@B[:,-2:])[2:,:])
            Bint=B[2:,2:]
            for _ in range(2):y-=Bint@(Bint.T@y)
            Q=np.linalg.qr(y,mode='reduced')[0]
            B=np.column_stack([B,np.vstack([np.zeros((2,2)),Q])])
    Kr=B.T@(K@B)
    Mr=B.T@(M@B)
    residue=np.max(np.abs(Kr[:2,:2]-static))
    if order:residue=max(residue,np.max(np.abs(Kr[2:,:2])))
    if residue>5.e-7:raise ArithmeticError('Port imbalance: '+str(residue))
    Kr[:2,:2]=static
    Kr[:2,2:]=0.;Kr[2:,:2]=0.
    return Kr,Mr,B

def scattering(K,M,f,ref=area,c=sound):
    # Time convention exp(+i omega t). Each port is normalised by
    # rho*c/ref. For incoming unit pressure waves, solve (D+jkA)p=2jkA.
    k=2*np.pi*np.asarray(f).reshape(-1,1,1)/c
    B=np.eye(len(K),2)
    load=1j*k*ref
    a=K-(k*k)*M+load*(B@B.T)
    return np.linalg.solve(a,2*load*B)[:,:2]-np.eye(2)

def exact(K,M,f,ref=area):
    n=K.shape[0]
    k=2*np.pi*f/sound
    B=np.eye(n,2)
    A=K-(k*k)*M+sparse.diags(np.r_[np.full(2,1j*k*ref),np.zeros(n-2)])
    return sla.splu(A.tocsc(),permc_spec='MMD_AT_PLUS_A').solve(2j*k*ref*B)[:2]-np.eye(2)

def observe(mesh,index,B,sections):
    """Pressure averages on ruled cross sections. Accumulate volume
    integrals of the linear pressure field between successive surfaces.
    In the frequency domain -jk times that integral gives the difference
    in through current, expressed as equivalent pressure times area.
    """
    v,t,layer=mesh.p,mesh.t,mesh.layer
    lt=layer[t]
    stride=layer.max()/sections
    probe=[];areas=[]
    for i in range(sections+1):
        on=lt==i*stride
        # One triangle per incident slab on just one side of the cut.
        ok=(on.sum(axis=1)==3)
        ok&=lt.max(axis=1)>i*stride if i<sections else lt.min(axis=1)<i*stride
        face=t[ok][on[ok]].reshape(-1,3)
        a,b,c=v[face].transpose(1,0,2)
        size=.5*np.linalg.norm(np.cross(b-a,c-a),axis=1)
        areas.append(size.sum())
        w=np.bincount(index[face].ravel(),weights=np.repeat(size/3.,3),minlength=len(B))
        probe.append((w/w.sum())@B)
    flow=np.zeros((sections+1,B.shape[1]))
    bins=np.floor(lt.mean(1)/stride).astype(np.int8)
    for j in range(sections):
        segment=t[bins==j]
        a,b,c,d=v[segment].transpose(1,0,2)
        volume=np.abs(np.einsum('ij,ij->i',b-a,np.cross(c-a,d-a)))/6.
        w=np.bincount(index[segment].ravel(),weights=np.repeat(volume*.25,4),minlength=len(B))
        flow[j+1]=flow[j]+w@B
    return np.array(probe),flow,np.array(areas)

def solve(i,h,order=5,check=False,write=False,offset=0.,near=.003,formed=False):
    begin=time.perf_counter()
    path=source(i,formed) if i>=0 else None
    sections=(4 if i%3 else 7) if formed else 2
    mesh=grid(path,h,offset=offset,near=near,sections=sections) if path else straight(h)
    if check:
        apertures=faces(mesh)
        assert abs(apertures/area-1).max()<.017
    K,M,v=assemble(mesh)
    n=K.shape[0]
    ref=area if path else M.sum()/21
    Kr,Mr,B=project(K,M,order)
    L=np.linalg.norm(np.diff(path.pair,axis=0)) if path else 21.
    mass=ref/Kr[0,0]
    comp=Mr[:2,:2].sum()/ref
    change=(mass+comp)/2-L
    data=dict(case=i,h=h,ports=ref,nodes=n,elements=len(mesh.t),L=L,
              mass=mass,volume=comp,change=change,K=Kr,M=Mr)
    if formed and path:
        measure,flux,sizes=observe(mesh,v,B,sections)
        assert np.allclose(flux[-1],Mr[0]+Mr[1],rtol=1.e-7,atol=1.e-8)
        data.update(P=measure,U=flux,sizes=sizes,profile=path.params)
    if order:
        f=np.arange(40,19210,40.)
        s=scattering(Kr,Mr,f,ref)
        loss=np.max(abs(s@np.conj(s.swapaxes(1,2))-np.eye(2)))
        assert loss<2.e-8
        if check and n<15000:
            errs=np.array([np.max(abs(exact(K,M,f[j],ref)-s[j])) for j in [24,149,299,449]])
            print('Direct mesh vs reduced at 1, 6, 12, 18 kHz',errs.round(8))
        if not path:
            for top in [3000,9000,18000]:
                shift=np.exp(-2j*np.pi*f*L/sound)
                print(top,'Hz straight bench, peak |Delta S21|',abs(s[f<=top,1,0]-shift[f<=top]).max())
        use=(f>=200)&(f<=10000)
        maximum=np.max(abs(s[use,0,0]))
        phase=np.unwrap(np.angle(s[:,0,1]))
        delay=-phase*sound/(2*np.pi*f)
        data.update(f=f,S=s,delay=delay,max_refl=maximum,energy=loss)
    if write:
        dest=out/'formed' if formed else out
        dest.mkdir(exist_ok=True,parents=True)
        np.savez_compressed(dest/f'{i}-{h:.3f}.npz',**data)
    elapsed=time.perf_counter()-begin
    print(f'{i:2d} {h:.3f} {n:7d}  L {L:7.3f}  M {mass:7.3f}  V {comp:7.3f}  delta {change:7.3f}  |R| {data.get("max_refl",0):5.3f}  {elapsed:5.2f}s',flush=True)
    return data

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('cases',nargs='*',type=int)
    p.add_argument('--size',type=float,nargs='+',default=[.8])
    p.add_argument('--modes',type=int,default=5)
    p.add_argument('--check',action='store_true')
    p.add_argument('--write',action='store_true')
    p.add_argument('--formed',action='store_true')
    p.add_argument('--offset',type=float,default=0.)
    p.add_argument('--near',type=float,default=.003)
    opt=p.parse_args()
    for h in opt.size:
        for i in opt.cases or range(9):solve(i,h,opt.modes,opt.check,opt.write,opt.offset,opt.near,opt.formed)

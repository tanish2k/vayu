"""Compute space-time responses of a turned wall. The input is the last
448 samples of the travelling wave across the last coupling face. Pressure
and two particle velocity components share a compact temporal basis.
"""
from survey import *
import gzip,struct
from scipy.fft import irfft,rfft
from scipy.linalg import eigh

def fade(x):return .5+.5*np.cos(np.pi*np.clip(x,0.,1.))
def transfer(a):
    # Use the exact same 12-cell transformation as the radiation solver.
    # Preserve the shift of the input low-pass, and its negative-lag side.
    tr=np.fromfile(out/'travel').view(np.complex128)[:513]
    v=np.zeros((1024,a.shape[0]))
    u=np.arange(-24,564)
    v[u]=a.T*fade((u-588+192)/164.)[:,None]
    grid=rfft(v,axis=0)*tr[:,None]
    h=irfft(grid,axis=0)[:448].T
    h*=fade((np.arange(448)-448*.85)/(448*.15-1))
    return h
def reactions(take,d):
    # Restrict the discrete traction on the FEM aperture to the 25 radial
    # hat functions, preserving its integral. Solve the consistent mass
    # matrix on the disk for nodal velocity at the same instant.
    raw=np.load(out/'forces.npy')
    x=xy[:raw.shape[1],1]
    knots=positions()*rL
    lift=np.stack([np.interp(x,knots,g) for g in np.eye(height)])
    np.testing.assert_allclose(lift.sum(axis=0),1.)
    M=np.zeros((height,height))
    for j,(a,b) in enumerate(zip(knots,knots[1:])):
        M[j:j+2,j:j+2]+=np.pi/6.*(b-a)*np.array([[3.*a+b,a+b],[a+b,a+3.*b]])
    np.testing.assert_allclose(M.sum(),np.pi*rL*rL,rtol=1.e-12)
    # Pressure uses the dual restriction. Integrating the product of
    # two linear traces with r gives a cubic. Two Gauss points are exact.
    ends=np.unique(np.r_[knots,x])
    a,b=ends[:-1],ends[1:]
    mid=.5*(a+b)
    core=.5*(b-a)/np.sqrt(3.)
    u=np.r_[mid-core,mid+core]
    w=np.pi*u*np.tile(b-a,2)
    fine=np.stack([np.interp(u,x,g) for g in np.eye(len(x))])
    coarse=np.stack([np.interp(u,knots,g) for g in np.eye(height)])
    np.testing.assert_allclose(M,(coarse*w)@coarse.T,atol=1.e-12)
    rim=xy[:len(x),0]
    assert np.all(rim==0.)
    assert np.array_equal(np.arange(len(x)),take[:len(x)])
    restriction=np.linalg.solve(M,(coarse*w)@fine.T)
    # Keep the centre pressure exactly equal to its on-axis probe.
    delta=restriction[0].copy()
    delta[0]-=1.
    restriction[0]-=delta
    restriction[1]+=delta*(M[0].sum()/M[1].sum())
    return np.linalg.solve(M,lift@raw.T),restriction@d[:,:len(x)].T
def integrate(h):
    q=positions()
    a,b=q[:-1],q[1:]
    return ((b-a)*(b+2*a))@h[:-1]/3+((b-a)*(2*b+a))@h[1:]/3
def assemble():
    take,W,X,Y=support()
    d=np.load(out/'readings.npy')
    p=transfer(W@d[:,0].astype(float).T)
    u=transfer(-X@d[:,1].astype(float).T)
    v=transfer(-Y@d[:,1].astype(float).T)
    # No static exterior pressure in a freely radiating bell.
    p-=np.outer(p.mean(axis=1),1.-np.cos(np.arange(448)*(2.*np.pi/448)))
    y=np.stack([p,u,v]).reshape(3,height,width,448)
    velocity,pressure=reactions(take,d[:,0])
    y[1,:,up]=transfer(velocity)
    p=transfer(pressure)
    y[0,:,up]=p-np.outer(p.mean(axis=1),1.-np.cos(np.arange(448)*(2.*np.pi/448)))
    # The time-domain filter has a finite tail. Impose its zero-frequency
    # flux on the disk, preserving the distribution over the radius.
    ref=np.fromfile(out/'bank','<f4')[640:].reshape(-1,448)[42].sum(dtype=float)
    wanted=ref*rho*sound/(np.pi*rL*rL)
    dc=integrate(y[1,:,up]).sum()
    y[1,:,up]+=np.outer(y[1,:,up].sum(axis=1)*(wanted/dc-1)/448.,1.-np.cos(np.arange(448)*(2.*np.pi/448)))
    # Source.drive gives the same axial velocity over the inlet disk.
    # Recover the plane component at all other sections by projecting the
    # patch gradient onto the exact weak continuity constraint. Along the
    # wall, the correction to the radial velocity keeps the wall rigid.
    z,r,R=samples()
    q=transfer(np.load(out/'mass.npy').T.astype(float))/(np.pi*r[:up,None]**2)
    mean=ref*rho*sound/(np.pi*r[:up]**2)
    q+=np.outer((mean-q.sum(axis=1))/448.,1.-np.cos(np.arange(448)*(2.*np.pi/448)))
    y[1,:,0]=q[0]
    current=integrate(y[1,:,:up].reshape(height,-1)).reshape(up,-1)
    y[1,:,:up]+=q-current
    slope=np.interp(z[:up],wall[:,0],np.gradient(wall[:,1],wall[:,0]))
    y[2,-1,:up]=y[1,-1,:up]*slope[:,None]
    y[2,0]=0
    np.testing.assert_allclose(integrate(y[1,:,:up].reshape(height,-1)).reshape(up,-1),q,atol=1.e-12)
    np.save(out/'fir',y)
    return y
def comparators(h):
    z,r,R=samples()
    f=np.arange(16,15001,7)
    bank=np.fromfile(out/'bank','<f4')[640:].astype(float).reshape(-1,448)
    # Rim average and the integrated signed volume passing the same disk.
    scale=1./(rho*sound)
    mean=integrate(h[0,:,up,:])
    volume=np.pi*rL*rL*scale*integrate(h[1,:,up,:])
    # The final axial pressure sensor and the first two coincident points
    # are independent of interpolation at points between wall stations.
    data=np.array([mean,volume,h[0,0,0],h[0,0,up]])
    desired=bank[[41,42,29,40]]
    assert desired.shape==data.shape
    values=rfft(np.r_[data,desired],axis=-1,n=96000)[:,f]
    def metrics(a,b):
        p,q=values[:4,(f>=a)&(f<b)],values[4:,(f>=a)&(f<b)]
        norm=np.linalg.norm
        return norm(p-q,axis=1)/norm(q,axis=1)
    results={str(v):metrics(*v) for v in [(10,825),(825,1700),(1700,3600),(3600,7200),(7200,15100)]}
    print('Relative error, percent. Disk p and U, entrance axis p, exit axis p')
    for key,rms in results.items():print(key,(rms*100.).round(5))
    print('DC, measured over reference',volume.sum()/desired[1].sum(),'axial impulse peak',abs(data[3]).max())
    return {k:v.tolist() for k,v in results.items()}
def modes(y):
    z,r,R=samples()
    weight=(r/r[0])**1.37
    a=(y*weight[None,None,:,None]).reshape(-1,448)
    eig,v=eigh(a.T@a)
    V=v.T[::-1].copy()
    tail=np.sqrt(np.maximum(0,np.cumsum(eig))/eig.sum())[::-1]
    for k in [48,80,96,128,144,160,176]:
        print(k,round(float(100*tail[k]),7),'% weighted error')
    return V
def bake(y,V,k,write=False):
    v=V[:k].astype('<f4')
    raw=y.reshape(-1,448)
    # Normalize each observation separately so a weak radial component
    # at the far end gets as much precision as the pressure at the throat.
    gain=np.linalg.norm(raw,axis=1).astype('<f4')
    h=(raw/np.maximum(gain[:,None],1.e-12))@v.T
    scale=np.maximum(np.max(abs(h),axis=0),1.e-12).astype('<f4')/32766.
    quant=np.rint(h/scale).astype('<i2')
    recovered=(quant*scale*gain[:,None])@v
    basis=(recovered-raw).reshape(3,-1)
    error=np.linalg.norm(basis,axis=1)/np.linalg.norm(raw.reshape(3,-1),axis=1)
    print(k,'rms % of p, u and v',np.round(error*100,5))
    header=struct.pack('<6I',1,up,down,rad,k,448)
    z,r,_=samples()
    header+=struct.pack('<4f',rho*sound,.85,.77,36.)
    header+=(r*1.e3).astype('<f4').tobytes()+struct.pack('<f',z0*1.e3)
    # Fold each scale into the corresponding temporal component.
    data=header+(scale[:,None]*v).astype('<f4').tobytes()+gain.tobytes()+quant.tobytes()
    restored=recovered.reshape(y.shape).astype(float)
    result=comparators(restored)
    if write:
        dest=root/'engine/bell/field.gz'
        dest.write_bytes(gzip.compress(data,compresslevel=9,mtime=0))
        print(dest,dest.stat().st_size)
        (out/'map.json').write_text(json.dumps(dict(rank=k,input=448,relative=error.tolist(),test=result),indent=2)+'\n')
    return restored
if __name__=='__main__':
    import sys
    h=assemble() if '--cache' not in sys.argv else np.load(out/'fir.npy')
    print(h.shape,np.max(abs(h),axis=(1,2,3)))
    print('Direct')
    comparators(h)
    v=modes(h)
    for k in [int(os.environ.get('MODES',160))]:bake(h,v,k,'--freeze' in sys.argv)

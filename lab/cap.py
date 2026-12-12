"""Two-way tests for a flaring waveguide coupled to the open air."""
from farfield import read
from exterior import pi,z0,r0,c,rho,legvander,np
from scipy.special import eval_legendre
db=lambda a:20*np.log10(np.maximum(1.e-12,abs(a)))

def cap(f,r,cosine,N=60,angles=(0.,),residual=True):
    # Normal (radial) velocity is constant on the portion of the sphere.
    # The Legendre coefficients differ from those of an axial piston.
    R=r/np.sqrt(1.-cosine*cosine)
    k=2.*pi*f/c
    s=1j*k*R
    V=legvander(cosine,1+max(132,N)).ravel()
    v=.5*np.r_[1.-cosine,V[:-2]-V[2:]]
    n=np.arange(len(v))
    weights=(2./(1.-cosine))*v*v/(2*n+1)
    polys=legvander(np.cos(np.radians(angles)),N)
    A=2*pi*R*R*(1.-cosine)
    # Modal impedances and transfer to the matched resistor, evaluated by
    # a continued fraction from the odd-index terms out to the mass.
    total=0.;far=0.
    partial=1.
    product=1.
    for j in range(N+1):
        impedance=1./(partial+(j+1)/s)
        total+=weights[j]*impedance
        far+=polys[:,j,None]*v[j]*(impedance*product)[None,:]
        partial=1./(partial+(2*j+1)/s)
        product=product*partial
    if residual:total+=s*sum(weights[N+1:]/(n[N+1:]+1))
    return total*rho*c/A, far.T*(rho*c*R/A)*np.exp(s[:,None]*(1-cosine))

def flat(f,r,**kw):
    s=2j*pi*f*r/c
    R=-(1+.167*s)/(1+1.393*s+.457*s*s)
    return (1+R)/(1-R)*(rho*c/(pi*r*r)),(.5*rho*f*1j*2/(1-R))[:,None]
def model(f,z=z0,r=r0,shape='plane',stretch=0.,scaling=0.,theta=None,count=320,**kw):
    # Use sections at midpoints. Account for travel along the wall and
    # the area of the spherical cap independently.
    roots=np.linspace(z[0],z[-1],count+1)
    radii=np.interp(roots,z,r)
    length=np.diff(roots)
    slope=np.diff(radii)/length
    cs=1./np.hypot(1.,slope)
    dist=length*(1.+(1./cs-1.)*stretch)
    area=pi*((radii[:-1]+radii[1:])*.5)**2*(1.+(2./(1.+cs)-1.)*scaling)
    ka=2*pi*f/c
    if shape=='plane':
        Z,H=flat(f,r[-1])
    else:
        if theta is None:theta=np.degrees(np.arccos(cs[-1]))
        Z,H=cap(f,r[-1],np.cos(np.radians(theta)),**kw)
    # Work backwards from unit volume flow at the bell plane.
    P=Z.copy()
    Q=np.ones_like(Z)
    for dx,a in zip(dist[::-1],area[::-1]):
        k=ka*dx;cc=np.cos(k);ss=1j*np.sin(k)
        zc=rho*c/a
        P,Q=cc*P+zc*ss*Q,ss/zc*P+cc*Q
    b=rho*c/(pi*r[0]*r[0])
    u=.5*(P+b*Q)
    return .5*(P-b*Q)/u, Z/u,H/u[:,None]

def metrics(f,ref,x):
    out=[]
    for lo,hi in [(150,825),(825,1700),(1700,3600),(3600,7250),(7250,13500)]:
        m=(f>=lo)&(f<hi)
        if not m.any():continue
        d=x[0][m]-ref[0][m]
        a=x[2][m,0]/ref[2][m,0]
        b=x[1][m]/ref[1][m]
        out.extend([np.linalg.norm(d)/np.sqrt(m.sum()),np.mean(db(b)),np.mean(db(a)),np.std(db(a))])
    return np.array(out).reshape(-1,4)
def compare(file,**kw):
    q=read(file)
    f=q['f']
    ref=q['reflection'],q['bell'],q['far']
    samples=[('plane',0.,0.),('cap',0.,0.),('cap',1.,0.),('cap',1.,1.),('cap',.5,.5),('cap',.5,0.)]
    print('complex reflection RMS, level bias at rim, mean & sd axial bias')
    for name,st,sc in samples:
        x=model(f,shape=name,stretch=st,scaling=sc,**kw)
        print('%5s %.1f/%.1f'%(name,st,sc),' '.join('%.3f/%+.1f/%+.1f/%.1f'%tuple(h) for h in metrics(f,ref,x)))
if __name__=='__main__':
    compare('ext7')

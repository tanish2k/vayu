"""Make a genuinely perforated piston for each of the three valve stacks.
Holes turn radially to meet the casing. Dimensions use Sotto's actual stroke.
"""
from ports import layout,R,step,rad,np,loss
from scipy.spatial import Delaunay
from pathlib import Path
import gzip,json,struct
ART=Path(__file__).resolve().parents[1]/'art'
preset=np.array([-59.95,-47.348,-50.358,-55.896,-56.798,-29.621,-55.373,-28.199,-60.503,-33.324,-48.808,-45.361,91.835,91.25,134.004,136.553,36.785,216.065])
order=(0,1,1)
def channels(zz):
    pairs=zz[[0,1,0,2,3,1]].reshape(3,2,3)
    pairs[1:,:,1]+=step
    return pairs
def bevel(a,b,r):
    return np.maximum(a,b)+.25/r*np.maximum(0.,r-np.abs(a-b))**2
def pipe(a,b,c,endpoints):
    f,g=endpoints
    q=a-f[0];r=b-f[1];s=c-f[2]
    x,y,z=g-f
    h=np.clip((q*x+r*y+s*z)/(x*x+y*y+z*z),0,1)
    inner=np.sqrt((q-h*x)**2+(r-h*y)**2+(s-h*z)**2)
    def port(p):
        angle=np.arctan2(a*p[2]-c*p[0],a*p[0]+c*p[2])
        return np.hypot(angle*R,b-p[1])
    # Openings are circular on the unwrapped cylinder, as in Valve.overlap.
    # Turn the inclined passage radially beneath the mating surface.
    mouth=np.minimum(port(f),port(g))
    p=np.clip((np.hypot(a,c)-R+3.7)/3.22,0,1)
    return inner+p*p*(3-2*p)*(mouth-inner)
def shape(x,y,z,holes,index,params):
    pair=holes[index]
    dx,_,dz=pair[1]-pair[0]
    length=np.hypot(dx,dz)
    tangent=np.array([dz,0,-dx])/length
    angle=pair[0]@tangent
    if abs(angle)<1.e-8:angle=0.
    base=pipe(x,y,z,pair)-rad
    if params is None:return base
    width,span,*terms=params
    # Keep the final part of the port circular on the sleeve.
    d=R-np.hypot(x,z)
    f=np.clip((d-.375)/span,0,1)
    if terms:
        u,v,w,lip=terms
        q=pair[0]
        dx,dy,dz=pair[1]-q
        xc=x-q[0];yc=y-q[1];zc=z-q[2]
        h=np.clip((xc*dx+yc*dy+zc*dz)/(dx*dx+dy*dy+dz*dz),-.125,1.125)
        t=h*2-1
        mid=(xc*tangent[0]+zc*tangent[2])/rad*np.sign(angle)
        slope=(yc-dy*h)*t/rad*np.sign(dy)
        width=width+u*(t*t-.3333)+v*mid+w*slope+lip*(1-f)
        width=.5*(width+np.sqrt(width*width+.01))
    change=width*f*f*(3-2*f)
    other=np.minimum(*[pipe(x,y,z,t) for j,t in enumerate(holes) if j!=index])-rad
    mid=.5*(base-other+.81)
    return bevel(base-change,mid,.43)

def field(a,b,c,holes,profile=None):
    d=bevel(np.hypot(a,c)-R,np.abs(b+35)-32,.67)
    for j,ch in enumerate(holes):
        cut=shape(a,b,c,holes,j,profile[j]) if profile is not None else pipe(a,b,c,ch)-rad
        d=bevel(d,-cut,.28)
    return d

# Local coordinates are horizontal along the chord, vertical, and
# horizontal across. Both bounding faces are curved pressure ports.
class Passage:
    def __init__(self,pair,holes=None,index=0,params=None):
        self.all,self.index,self.params=holes,index,params
        self.pair=pair
        f,g=pair
        e=(g-f)*[1,0,1]
        self.e=e/np.linalg.norm(e)
        self.t=np.cross([0,1,0],self.e)
        self.a=np.arctan2(f@self.t,-f@self.e)*R
        self.dy=g[1]-f[1]
    def xyz(self,x,y,w):
        return x[...,None]*self.e+y[...,None]*np.array([0,1,0])+w[...,None]*self.t
    def point(self,xi,a,y,r=R):
        return self.xyz(xi*r*np.cos(a/R),y,r*np.sin(a/R))
    def sample(self,xi,a,y,r=R):
        pos=np.moveaxis(self.point(xi,a,y,r),-1,0)
        if self.params is None:return pipe(*pos,self.pair)-rad
        return shape(*pos,self.all,self.index,self.params)
    def rings(self,xi,angle,depth=.28):
        # Match engine/brass/bore-map.ts. Each row is an ellipse on
        # the horizontal plane. It reduces to the port arc at each end.
        u=.5*(xi+1)
        a=self.a*(1-.29*(1-xi*xi))
        y=self.pair[0,1]+self.dy*(u+.49*u*(1-u)*xi)
        c=np.cos(angle);s=np.sin(angle)
        hi=np.minimum(3.25*rad,(.5*np.pi*R-np.sign(c)*a)/np.maximum(1.e-9,np.abs(c)))
        lo=np.zeros_like(hi)
        for _ in range(34):
            width=.5*(lo+hi)
            mask=self.sample(xi,a+width*c,y+width*s,R-depth)>0
            hi[mask]=width[mask];lo[~mask]=width[~mask]
        az=a+width*c;alt=y+width*s
        assert np.max(np.abs(self.sample(xi,az,alt,R-depth)))<1.e-6
        return self.point(xi,az,alt,R-depth),az,alt

def piston(holes,profile=None,n=84):
    # Join a sequence of complete rings. Boundaries use the very same
    # vertex indices as the neighbouring faces, including rounded lips.
    verts=[];faces=[]
    def add(p):
        k=len(verts)
        verts.extend(p.reshape(-1,3))
        return np.arange(k,len(verts)).reshape(p.shape[:-1])
    def join(a,b):
        u=np.roll(a,-1);v=np.roll(b,-1)
        faces.extend(np.stack([a,u,b],axis=1));faces.extend(np.stack([u,b,v],axis=1))
    def polar(a,y,r):
        return np.stack([r*np.cos(a/R),np.broadcast_to(y,a.shape),-r*np.sin(a/R)],axis=-1)
    angle=np.arange(n)*(2*np.pi/n)
    apertures=[]
    for j,ch in enumerate(holes):
        drill=Passage(ch,holes,j,profile[j] if profile is not None else None)
        steps=round(np.linalg.norm(ch[1]-ch[0])/.326)
        xi=np.linspace(-1,1,steps+1)[:,None]
        xyz,az,alt=drill.rings(xi,angle[None,:])
        ix=add(xyz)
        for a,b in zip(ix,ix[1:]):join(a,b)
        for end,j in enumerate([0,-1]):
            p=ch[end]
            b=ix[j]
            arc=R*np.arctan2(-p[2],p[0])
            for t in np.arange(1,6)/5:
                # This quadratic is the zero of the bevel field.
                q=rad+.28*t*t
                a=arc+(1 if end else -1)*np.cos(angle)*q
                y=p[1]+np.sin(angle)*q
                k=add(polar(a,y,R-.28*(1-t)**2))
                join(b,k);b=k
            apertures.append(k)
    # Circles around the end faces.
    caps=[]
    phi=np.arange(144)*(np.pi*2*R/144)
    for sign in [-1,1]:
        b=None
        for t in np.arange(7)/6:
            h=-35+sign*(32-.67*(1-t)**2)
            k=add(polar(phi,h,R-.67*t*t))
            if b is None:caps.append(k)
            else:join(b,k)
            b=k
        c=add(np.array([[0,-35+sign*32,0]]))[0]
        faces.extend(np.stack([b,np.roll(b,-1),np.full_like(b,c)],axis=1))
    # Triangulate one full turn of the unrolled cylinder. Repeated
    # samples make seam triangles independent of the chosen longitude.
    ports=holes.reshape(-1,3)
    centers=R*np.arctan2(-ports[:,2],ports[:,0])
    def clearance(a,y):
        d=a[...,None]-centers
        d-=np.rint(d/(2*np.pi*R))*(2*np.pi*R)
        return np.min(np.hypot(d,y[...,None]-ports[:,1]),axis=-1)-rad-.28
    a,y=np.meshgrid(phi,np.linspace(-66.33,-3.67,21)[1:-1])
    ok=clearance(a,y)>.35
    mids=add(polar(a[ok],y[ok],R))
    body=np.concatenate([*apertures,*caps,mids])
    x,y,z=np.array(verts)[body].T
    a=R*np.arctan2(-z,x)
    strip=np.stack([a,y],axis=1)
    P=2*np.pi*R
    extended=np.concatenate([strip-[P,0],strip,strip+[P,0]])
    tri=Delaunay(extended).simplices
    u,v=extended[tri].mean(1).T
    inside=(u>=-P/2+.13756)&(u<P/2+.13756)&(clearance(u,v)>-.005)
    faces.extend(body[tri[inside]%len(body)])
    v=np.array(verts);f=np.array(faces)
    def sdf(offset):return field(*(v+offset).T,holes,profile)
    grad=np.array([sdf(d)-sdf(-d) for d in np.eye(3)*.0001]).T
    normals=grad/np.maximum(1.e-9,np.linalg.norm(grad,axis=1,keepdims=True))
    assert np.max(np.abs(sdf(0)))<1.e-5, np.max(np.abs(sdf(0)))
    a,b,c=v[f].transpose(1,0,2)
    winding=(normals[f].sum(1)*np.cross(b-a,c-a)).sum(1)<0
    f[winding]=f[winding,::-1]
    edges=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]])
    ids=np.sort(edges[:,0]*len(v)+edges[:,1])
    rev=np.sort(edges[:,1]*len(v)+edges[:,0])
    print(len(v),len(f),'vertices / faces, mismatched edges',np.sum(ids!=rev))
    if not np.array_equal(ids,rev):
        print('Mismatch',np.c_[ids[ids!=rev]//len(v),ids[ids!=rev]%len(v)][:5])
        raise ValueError('Open or reversed triangles')
    assert len(v)<65536 and len(v)-len(edges)//2+len(f)==-4
    return struct.pack('<II',len(v),len(f))+np.round(v*448).astype('<i2').tobytes()+np.round(normals*32767).astype('<i2').tobytes()+f.astype('<u2').tobytes()
def contours():
    path=ART.parents[1]/'engine/brass/contours.json'
    return np.array(json.loads(path.read_text())['profile'])
def generate():
    pts=layout(preset,order)[::-1]
    print('Closest passages',loss(preset,order,True)[0].min(),'mm apart')
    data=b''.join(piston(channels(z),profile) for z,profile in zip(pts,contours()))
    (ART/'spools.gz').write_bytes(gzip.compress(data,compresslevel=9,mtime=0))
    (ART.parents[1]/'engine/brass/ports.json').write_text(json.dumps(dict(stroke=step,radius=R,points=pts.round(4).tolist()),separators=(',',':'))+'\n')
if __name__=='__main__':generate()

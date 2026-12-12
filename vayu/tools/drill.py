"""Make a genuinely perforated piston for each of the three valve stacks.
Holes turn radially to meet the casing. Dimensions use Sotto's actual stroke.
"""
from ports import layout,R,step,rad,np,loss
from skimage.measure import marching_cubes
from fast_simplification import simplify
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
def field(a,b,c,holes):
    outer=np.hypot(a,c)
    # Openings are circular on the unwrapped cylinder, matching Valve.overlap.
    # Blend the inclined passage into two radial ports beneath the surface.
    p=np.clip((outer-R+3.7)/3.22,0,1)
    weight=p*p*(3-2*p)
    def port(f):
        angle=np.arctan2(a*f[2]-c*f[0],a*f[0]+c*f[2])
        return np.hypot(angle*R,b-f[1])
    def pipe(endpoints):
        f,g=endpoints
        q=a-f[0];r=b-f[1];s=c-f[2]
        x,y,z=g-f
        h=np.clip((q*x+r*y+s*z)/(x*x+y*y+z*z),0,1)
        inner=np.sqrt((q-h*x)**2+(r-h*y)**2+(s-h*z)**2)
        mouth=np.minimum(port(f),port(g))
        return inner+weight*(mouth-inner)
    # Offset the outer rim of the tube slightly for a rolled edge.
    d=bevel(outer-R,np.abs(b+35)-32,.67)
    for ch in holes:
        d=bevel(d,rad-pipe(ch),.28)
    return d
def piston(holes,step=.24):
    lo=[-11.,-68.,-11.]
    hi=[11.,-2.,11.]
    pts=[np.arange(i,j,step,dtype=np.float32) for i,j in zip(lo,hi)]
    # Axis-aligned grid, negative within the material.
    v,f,n,_=marching_cubes(field(*np.ix_(*pts),holes),0.,gradient_direction='ascent')
    v=v.astype(float)*step+lo
    # Equal-cost collapses can span the entire length of a machined part.
    # Break ties in the error metric with a seeded sub-grid perturbation,
    # then project the retained surface back to the analytical field.
    ref=v.copy()
    original=np.array(f,order='C',dtype=np.int32)
    for k in range(72):
        seed=398+17*k
        data=ref+np.random.default_rng(seed).uniform(-.008,.008,ref.shape)
        v,f=simplify(data,original,target_count=19842+200*(k//10),agg=7.9)
        e=np.sort(np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[0,2]]]),axis=1)
        edges,counts=np.unique(e[:,0].astype(np.int64)*len(v)+e[:,1],return_counts=True)
        if counts.min()==counts.max()==2 and len(v)-len(edges)+len(f)==-4:break
    else:raise ValueError('No topology-preserving simplification')
    print('Selected mesh',k)
    def sdf(offset):return field(*(v+offset).T,holes)
    for _ in range(3):
        grad=np.array([sdf(d)-sdf(-d) for d in np.eye(3)*.04]).T
        n=grad/np.maximum(1.e-7,np.linalg.norm(grad,axis=1,keepdims=True))
        v-=n*sdf([0,0,0])[:,None]
    a,b,c=v[f].transpose(1,0,2)
    if np.sum(n[f[:,0]]*np.cross(b-a,c-a))<0:f=f[:,::-1]
    print(len(v),len(f),'vertices / faces',np.round(v.min(0),2),np.round(v.max(0),2))
    return struct.pack('<II',len(v),len(f))+np.round(v*448).astype('<i2').tobytes()+np.round(n*32767).astype('<i2').tobytes()+f.astype('<u2').tobytes()
def generate():
    pts=layout(preset,order)[::-1]
    print('Closest passages',loss(preset,order,True)[0].min(),'mm apart')
    data=b''.join(piston(channels(z)) for z in pts)
    (ART/'spools.gz').write_bytes(gzip.compress(data,compresslevel=9,mtime=0))
    (ART.parents[1]/'engine/brass/ports.json').write_text(json.dumps(dict(stroke=step,radius=R,points=pts.round(4).tolist()),separators=(',',':'))+'\n')
if __name__=='__main__':generate()

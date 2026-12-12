"""Make a genuinely perforated piston for each of the three valve stacks.
Holes turn radially to meet the casing. Dimensions use Sotto's actual stroke.
"""
from ports import layout,R,step,rad,np,loss
from skimage.measure import marching_cubes
from fast_simplification import simplify
from pathlib import Path
import gzip,json,struct
ART=Path(__file__).resolve().parents[1]/'art'
preset=np.array([-59.95,-47.223,-49.753,-55.898,-47.11,-30.196,-52.971,-35.023,-61.327,-46.005,-44.508,-42.511,90,90,136.76,138.942,32.575,216.217])
order=(0,1,1)
def channels(zz):
    pairs=zz[[0,1,0,2,3,1]].reshape(3,2,3)
    pairs[1:,:,1]+=step
    return pairs
def bevel(a,b,r):
    return np.maximum(a,b)+.25/r*np.maximum(0.,r-np.abs(a-b))**2
def field(a,b,c,holes):
    def pipe(endpoints):
        f,g=endpoints
        q=a-f[0];r=b-f[1];s=c-f[2]
        x,y,z=g-f
        h=np.clip((q*x+r*y+s*z)/(x*x+y*y+z*z),0,1)
        return np.sqrt((q-h*x)**2+(r-h*y)**2+(s-h*z)**2)
    # Offset the outer rim of the tube slightly for a rolled edge.
    d=bevel(np.hypot(a,c)-R,np.abs(b+35)-32,.67)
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
    v+=np.random.default_rng(398).uniform(-.008,.008,v.shape)
    v,f=simplify(v,np.array(f,order='C',dtype=np.int32),target_count=19842,agg=7.9)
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

"""Build a constrained air mesh for the existing VĀYU P1 exterior solver.

Coordinates and profiles are [axial station, radius] in millimetres. The
rim plane is zero, with positive z pointing away from the player. Only
the mesh goes to disk. The audio path never passes through Python.
"""
from pathlib import Path
import argparse
import json
import math
import numpy as np
import shapely as geo
import triangle

bell = np.array(json.loads(Path("engine/bell/spun.json").read_text()))
profiles = json.loads(Path("engine/bell/inserts.json").read_text())
inlet, rim = bell[0,0], bell[-1,1]

def curve(path,h):
    """Uniform arc length on a polyline with smooth curvature."""
    s = np.r_[0.,np.cumsum(np.hypot(*np.diff(path,axis=0).T))]
    t = np.linspace(0.,s[-1],1+round(s[-1]/h))
    return np.c_[[np.interp(t,s,a) for a in path.T]].T

def region(kind,h,R):
    a,b = -40.,-26.
    # Split exactly at the cork edges to avoid slivers at the seal.
    cuts = [inlet,a,b,0.] if kind=='harmon' else [inlet,0.]
    lines=[]
    for left,right in zip(cuts,cuts[1:]):
        z=np.r_[left,bell[(bell[:,0]>left)&(bell[:,0]<right),0],right]
        lines.append(curve(np.c_[z,np.interp(z,*bell.T)],h)[:-1])
    face=np.vstack([*lines,bell[-1]])
    # Turn the exterior wall parallel to the spun profile and trim the
    # rear to the radiating sphere. The lip has a small rolled edge.
    nz,nr = np.gradient(face,axis=0).T
    outside = face + .54*np.c_[-nr,nz]/np.hypot(nz,nr)[:,None]
    j = np.flatnonzero(np.hypot(*outside.T)<R)[0]
    p,q = outside[j-1],outside[j]
    d = q-p
    t = (-p@d - math.sqrt((p@d)**2+(R**2-p@p)*(d@d)))/(d@d)
    angle = math.atan2(*(p+t*d)[::-1])
    if np.linalg.norm(q-(p+t*d))<h*.55:j+=1
    arc = np.linspace(angle,0,1+round(angle*R/h))
    dome = np.c_[np.cos(arc),np.sin(arc)]*R
    air = geo.Polygon(np.vstack(([inlet,0],face,[.52,rim+.51],outside[-1:j-1:-1],dome)))
    if not air.is_valid: raise ValueError(geo.is_valid_reason(air))
    parts = []
    if kind in ('straight','cup'): parts.append(geo.Polygon(profiles['straight']))
    if kind=='cup': parts.append(geo.Polygon(profiles['cup']))
    if kind=='harmon':
        parts.append(geo.Polygon(profiles['harmon']))
        # A circumferential cork seals the annulus. The narrow pipe at
        # the front of the bulb is the only way through this mute.
        end=next(i for i,p in enumerate(profiles['harmon']) if p[0]>=0)
        outer=np.array(profiles['harmon'][1:end+1])
        back=np.linspace(b,a,10)
        edge=np.c_[back,np.interp(back,*outer.T)-.57]
        parts.append(geo.Polygon(np.vstack((edge,[a,27],[b,27]))))
    air = air.difference(geo.union_all(parts))
    if not air.is_valid or air.geom_type!='Polygon': raise ValueError('Disconnected air')
    return air,face

def mesh(kind,h=1.15,R=136.):
    air,face = region(kind,h,R)
    ids,edges,holes = {},[],[]
    def vertex(p):
        q = tuple(round(float(v),8) for v in p)
        if q not in ids:ids[q]=len(ids)
        return ids[q]
    def edge(p,q):
        count=max(1,round(math.dist(p,q)/h))
        points=[vertex(x) for x in np.linspace(p,q,1+count)]
        edges.extend(zip(points,points[1:]))
    # The rim disks must be actual element edges. Split the boundaries
    # there so the interior and exterior share the same vertex indices.
    for ring in [air.exterior,*air.interiors]:
        xy=list(ring.coords)
        for p,q in zip(xy,xy[1:]):
            if p[0]*q[0]<0 and min(p[1],q[1])<rim:
                a=(0.,p[1]-(q[1]-p[1])*p[0]/(q[0]-p[0]))
                edge(p,a);edge(a,q)
            else:edge(p,q)
    for ring in air.interiors:
        holes.append(geo.Polygon(ring).representative_point().coords[0])
    disk = geo.LineString([(0,0),(0,rim)])
    openings = geo.get_parts(air.intersection(disk))
    for line in openings:
        if line.length>0:edge(line.coords[0],line.coords[-1])
    data=dict(vertices=list(ids.keys()),segments=edges)
    if holes:data['holes']=holes
    result=triangle.triangulate(data,f'pq26Ya{.56*h*h:.9f}Q')
    pts,tri=result['vertices'],result['triangles']
    z,r=pts.T
    ring=np.flatnonzero(np.abs(np.hypot(z,r)-R)<1e-6)
    ring=ring[np.argsort(np.arctan2(r[ring],z[ring]))]
    lip=np.flatnonzero((z==0)&(r<=rim+1e-6))
    lip=lip[np.argsort(r[lip])]
    source=np.flatnonzero(abs(z-inlet)<1e-6)
    source=source[np.argsort(r[source])]
    bore=(z<0)&(r<=np.interp(z,*face.T)+1e-6)
    bore[source]=False
    inner=np.flatnonzero(bore)
    inner=inner[np.argsort(z[inner],kind='stable')]
    outside=np.ones(len(z),bool)
    front=np.r_[lip,source,inner,ring]
    outside[front]=False
    order=np.r_[front,np.flatnonzero(outside)]
    if len(order)!=len(pts):raise ValueError('Overlapping boundaries')
    reorder=np.empty_like(order)
    reorder[order]=np.arange(len(pts))
    pts=pts[order];tri=reorder[tri]
    # Exact volume for an independent integrated mass check.
    z,r=pts[tri].transpose(2,0,1)
    A=((z[:,1]-z[:,0])*(r[:,2]-r[:,0])-(r[:,1]-r[:,0])*(z[:,2]-z[:,0]))/2
    inside=(tri<len(front)-len(ring)).all(1)
    volume=(2*math.pi*A*r.mean(1))[inside].sum()
    if not (A.min()>0 and abs(A.sum()-air.area)<.002): raise ValueError('Bad mesh')
    return dict(kind=kind,h=h,R=R*.001,volume=volume,points=(pts*.001).tolist(),
                tri=tri.flatten().tolist(),rim=len(lip),inlet=len(source),
                ring=len(front)-len(ring),count=len(ring))

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('kinds',nargs='*',default=['straight','cup','harmon'])
    p.add_argument('--step',type=float,default=1.15)
    p.add_argument('--radius',type=float,default=136.)
    p.add_argument('--dir',type=Path,default=Path('build/inserts'))
    args=p.parse_args()
    args.dir.mkdir(parents=True,exist_ok=True)
    for kind in args.kinds:
        g=mesh(kind,args.step,args.radius)
        print(kind,len(g['points']),'points,',len(g['tri'])//3,'triangles,',round(g['volume']*.001,2),'ml')
        (args.dir/(kind+'.grid')).write_text(json.dumps(g,separators=(',',':')))

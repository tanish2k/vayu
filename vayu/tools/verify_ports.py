"""Clearance at every point in the stroke and topology of the printed meshes."""
from drill import ART, channels, preset, layout, order, R, step, rad, field, contours
from ports import sweeping
from scipy.optimize import minimize
import struct, gzip, json
import numpy as np

def between(a,b):
    def dist(t):
        return np.dot((d:=a[0]-b[0]+(a[1]-a[0])*t[0]-(b[1]-b[0])*t[1]),d)
    return np.sqrt(minimize(dist,[.5,.5],bounds=[(0,1)]*2,method="L-BFGS-B").fun)

def check():
    spec=json.loads((ART.parents[1]/'engine/brass/ports.json').read_text())
    packed=gzip.decompress((ART/'spools.gz').read_bytes())
    offset=0
    assert abs(spec['stroke']-step)<1e-6
    loc=np.asarray(spec['points'])
    assert np.max(np.abs(layout(preset,order)[::-1]-loc))<.00006
    for i,z in enumerate(loc):
        n,t=struct.unpack_from('<II',packed,offset)
        offset+=8
        xyz=np.frombuffer(packed,dtype='<i2',count=3*n,offset=offset).reshape(-1,3)/448
        normals=np.frombuffer(packed,dtype='<i2',count=3*n,offset=offset+6*n).reshape(-1,3)/32767
        offset+=12*n
        faces=np.frombuffer(packed,dtype='<u2',count=3*t,offset=offset).reshape(-1,3)
        offset+=6*t
        tri=channels(z)
        v0,v1,v2=xyz[faces].transpose(1,0,2)
        cross=np.cross(v1-v0,v2-v0)
        assert np.all((cross*normals[faces].sum(axis=1)).sum(axis=1)>0)
        assert np.max(np.abs(field(*xyz.T,tri,contours()[i])))<.009
        assert np.max(np.abs(field(*((v0+v1+v2)/3).T,tri,contours()[i])))<.14
        edge=np.sort(np.concatenate([faces[:,[0,1]],faces[:,[1,2]],faces[:,[0,2]]]),axis=1)
        unique,count=np.unique(edge,axis=0,return_counts=True)
        genus=(2-n+len(unique)-t)/2
        assert count.min()==count.max()==2 and genus==3
        a=sweeping(z[None]).min()-2*rad
        b=min(between(tri[j],tri[(j+1)%3]) for j in range(3))-2*rad
        c=min(tri[:,:,1].min()-rad+67,-3-(tri[:,:,1].max()+rad))
        assert a>.65 and b>.45 and c>.38
        print(f'Piston {i+1}: {int(genus)} tunnels, watertight, min clearance in mm {a:.4f} surface, {b:.4f} chords, {c:.4f} ends')
    assert offset==len(packed)

if __name__=='__main__':check()

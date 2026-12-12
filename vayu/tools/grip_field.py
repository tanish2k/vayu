"""Form a smooth, signed collision field for the palm and phalanges."""
import json
from pathlib import Path
import numpy as np
from scipy import ndimage as image
from atelier import ROOT

WORK=ROOT/'build/vayu'
def read():
    return json.loads((WORK/'grip.json').read_text())
def build():
    h=read()
    labels=np.fromfile(WORK/'grip.bin','u1').reshape(h['size'])
    surface=labels>0
    # Finger tissue can compress against the envelope but cannot enter the
    # bell or a piston. Bridge submillimetre bevels and fill closed spaces.
    out=image.maximum_filter(surface,size=3)
    shell=image.binary_fill_holes(out)
    shell=image.minimum_filter(shell,size=3)
    interior=shell|surface
    x,y,z=np.ogrid[tuple(slice(0,n) for n in h['size'])]
    x,y,z=(q*h['pitch']+p for q,p in zip((x,y,z),h['origin']))
    for i in range(3):
        interior|=((x-210-24*i)**2+(z+20)**2<=10.11**2)&(y<=18)&(y>=-94)
    interior|=y*y+z*z<5.93**2
    interior|=((y-17)**2+(z+40)**2<6.31**2)&(x>113)
    d=image.distance_transform_edt(~interior).astype('f')*h['pitch']
    d-=np.maximum(0,image.distance_transform_edt(interior).astype('f')-1)*h['pitch']
    d=image.gaussian_filter(d,.84)
    np.save(WORK/'grip-sdf.npy',d)
    print('Clearance samples, mm')
    probes=[[147,-44,-11],[210,-5,-21],[210,19.5,-20],[220,-16,-20],[258,-7,-20],
        [181,-15,-10],[305,-10,-30],[302,19,0],[236,5,0],[236,10,0]]
    for p in probes:
        print(p,'%.3f'%d[tuple(np.rint((np.array(p)-h['origin'])/h['pitch']).astype(int))])
if __name__=='__main__':build()

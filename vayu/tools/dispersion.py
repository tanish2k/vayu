"""Test phase accuracy across the bore. Compare like quantities, at the
same axial location. Extrapolate the harmonic mesh when requested.
"""
from pathlib import Path
import os
import numpy as np
work=Path(__file__).resolve().parents[2]/'build/vayu'
file=os.environ.get('WALL','drawn')
def load(suffix):
    return np.load(work/('flow-field-'+file+suffix+'.npz'))
def render(source,f):
    src=np.fromfile(source,dtype='<f4')
    a=src[640:].astype(float).reshape(-1,448)
    return np.fft.rfft(np.r_[a[47:63],a[43:47],a[29:41]],n=96000)[:,f.astype(int)].T
def extrapolate(sizes):
    x=np.array([float(s or '.9')**2 for s in sizes])
    values=np.array([load(s)['harmonic'] for s in sizes])
    # h^2 leading error in the two variational solves. Report the
    # raw difference between the two finest meshes as well.
    if len(sizes)==1:return values[0]
    proj=np.linalg.pinv(np.c_[np.ones_like(x),x])
    return np.tensordot(proj[0],values,axes=1)
def test(masks,sizes):
    base=load(sizes[-1]);f=base['f'];reference=extrapolate(sizes)
    bands=[(140,1700),(1700,3600),(3600,7200),(7200,15100)]
    def error(k,q):
        p=reference[k,q]
        return 100.*np.linalg.norm(body[k,q]-p)/np.linalg.norm(p)
    print('h, U error (%) | P error (%). Four bands, ascending.')
    series=[]
    for s in sizes:
        series.append(('reference '+s,load(s)['harmonic']))
    for m in masks:
        for path in sorted(work.glob('turn-'+file+m+'.dat')):
            series.append((path.stem,render(path,f)))
    for label,body in series:
        e=[error((f>=a)&(f<b),q) for q in (slice(0,16),slice(16,32)) for a,b in bands]
        print(label,*np.round(e,3))
if __name__=='__main__':
    import sys
    test(sys.argv[1:],os.environ.get('STEPS','.56').split(','))

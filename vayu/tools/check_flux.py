"""Compare the compiled flow ports against an independent harmonic FEM.

The time-domain implementation integrates compression in each mesh slab.
This check integrates axial particle velocity, from pressure gradients
across the meridian triangles of the independent frequency-domain field.
"""
import os
for var in ('VECLIB_MAXIMUM_THREADS','OPENBLAS_NUM_THREADS','OMP_NUM_THREADS'):
    os.environ[var]='1'
from concurrent.futures import ProcessPoolExecutor
import json
from pathlib import Path
from time import perf_counter
import numpy as np
from exterior import Mesh, z0, r0, pi, rho, c

def path(suffix):
    name=os.environ.get('WALL','')
    tag=os.environ.get('SCALE','')
    return Path('build/vayu/flow-field'+('-'+name if name else '')+tag+'.'+suffix)
def begin(size):
    global field, gradient, last
    name=os.environ.get('WALL','')
    if name:
        line=json.loads(Path('build/vayu/turn-'+name+'.json').read_text())
        x,y=np.array(line).T
        # Tangents independent of the transient discretization.
        m=np.arctan(np.gradient(y,x))
        xo,yo=x-.54*np.sin(m),y+.54*np.cos(m)
        outer=(np.r_[xo,0.]*.001,np.r_[yo,y[-1]+.54]*.001)
        g=field=Mesh(z=x*.001,r=y*.001,h=size*.001,R=.11671,outer=outer)
    else:
        g=field=Mesh(z=z0[3:],r=r0[3:],h=size*.001,R=.11671)
    t=g.t[np.max(g.t,axis=1)<g.dome[0]]
    r=g.xy[t,1]
    z=g.xy[t,0]
    dz=np.roll(z,-1,axis=1)-z
    dr=np.roll(r,-1,axis=1)-r
    twice=dz[:,0]*dr[:,1]-dr[:,0]*dz[:,1]
    # Nodal weights for the pressure derivative in each triangle.
    derivative=-np.roll(dr,-1,axis=1)/twice[:,None]
    assert np.allclose((derivative*z).sum(axis=1),1.)
    assert np.allclose((derivative*r).sum(axis=1),0.)
    gradient=[]
    for plane in np.linspace(z0[3],0,12)[1:-1]:
        # Use a short spatial average so an isolated triangle with a
        # less accurate gradient cannot dominate a probe.
        areas=np.zeros(len(t))
        shifts=np.linspace(-.952,.952,33)
        for shift in shifts:
            x=plane+g.h*shift
            s=np.where(dz==0,-1,(x-z)/np.where(dz==0,1,dz))
            valid=(s>=0)&(s<=1)&(dz!=0)
            radii=r+s*dr
            lo=np.min(np.where(valid,radii,np.inf),axis=1)
            hi=np.max(np.where(valid,radii,0),axis=1)
            disk=np.where(np.isfinite(lo),hi**2-lo**2,0)*pi
            assert np.allclose(np.sum(disk),pi*np.interp(x,g.z,g.r)**2,rtol=1.e-6,atol=1.e-13)
            areas+=disk/len(shifts)
        grad=np.zeros(len(g.xy))
        np.add.at(grad,t,areas[:,None]*derivative)
        gradient.append(grad)
    gradient=np.asarray(gradient)
    # The reaction of the end plane also follows from integrating the
    # compressibility over the complete bore, without a partial element.
    last=np.zeros(len(g.xy))
    np.add.at(last,t,pi/12*twice[:,None]*(r.sum(axis=1)[:,None]+r))

def match(f):
    wave=field.solve(f)
    om=2*pi*f
    u=-(gradient@wave.pressure)/(1j*om*rho)
    unit=1-1j*om*(last@wave.pressure)/(rho*c**2)
    p=wave.imped
    vol=1
    delta=(r0[3]-.0075)/32
    w=om/96000
    ca=np.cos(w);sn=1j*np.sin(w)
    start=[]; pressures=[]
    for d in range(11,-1,-1):
        r=r0[3]-(11.5-d)*delta
        Z=rho*c/(pi*r*r)
        p,vol=p*ca+vol*sn*Z,vol*ca+p*sn/Z
        if not d%3:start.append(vol);pressures.append(p)
    z=rho*c/(pi*(r0[3]-12*delta)**2)
    a=.5*(p+z*vol)
    axis=np.flatnonzero(field.xy[:,1]==0.)
    probes=[axis[abs(field.xy[axis,0]-x).argmin()] for x in np.linspace(z0[3],0,12)]
    axial=wave.pressure[probes]
    if os.environ.get('CENTER'):
        q=axis[np.argsort(field.xy[axis,0])]
        axial=np.interp(np.linspace(z0[3],0,12),field.xy[q,0],wave.pressure[q])
    return np.r_[start[::-1],1.,u,unit,pressures[::-1],axial]/a

def run(size=.9):
    start=perf_counter()
    freq=np.r_[np.arange(140.,1700.,40.),np.arange(1700.,3800.,80.),np.arange(3800.,9000.,160.),np.arange(9000.,15100.,250.)]
    kernel=Path('engine/native/ConcertFlow.inc').read_text().splitlines()[1:]
    taps=np.array([float(k[:-1]) for k in ''.join(kernel).split(',') if k],dtype='float32').reshape(20,-1)[4:]
    extra=np.array([float(k[:-1]) for k in ''.join(kernel).split(',') if k],dtype='float32').reshape(20,-1)[:4]
    lines=Path('lib/Concert.inc').read_text().splitlines()[2:]
    pressure=np.array([float(k[:-1]) for k in ''.join(lines).split(',') if k],dtype='float32')[640:].reshape(-1,448)
    name=os.environ.get('WALL','')
    if name:
        a=np.fromfile('build/vayu/turn-'+name+'.dat',dtype='<f4')[640:].reshape(-1,448)
        pressure=a[:43];extra=a[43:47];taps=a[47:63]
    data=np.fft.rfft(np.r_[taps,extra,pressure[29:41]],n=96000,axis=-1)[:,freq.astype(int)].T
    if os.environ.get('CACHED'):
        reference=np.load(path('npz'))['harmonic']
    else:
        with ProcessPoolExecutor(int(os.environ.get('PARALLEL',4)),initializer=begin,initargs=(size,)) as pool:
            reference=np.array(list(pool.map(match,freq,chunksize=2)))
    def metrics(keep,region):
       q,r=data[keep,region],reference[keep,region]
       # Normalize by the band energy. Near a velocity node a local
       # relative error is not meaningful.
       norm=np.linalg.norm
       error=norm(r-q)/norm(r)
       x=q/r
       return dict(error=float(error),medianDB=float(np.median(abs(20*np.log10(abs(x))))),
           phase=float(np.median(abs(np.angle(x,deg=True)))))
    results={}
    for a,b in [(140,825),(825,1700),(1700,3600),(3600,7200),(7200,15100)]:
       keep=(freq>=a)&(freq<b)
       flow=metrics(keep,slice(0,16));pressure=metrics(keep,slice(16,None))
       results[str(a)+'-'+str(b)]=dict(flow=flow,pressure=pressure)
       print(a,b,'flow',*np.round(list(flow.values()),6),'pressure',*np.round(list(pressure.values()),6))
       if b<=1700:
          mask=(freq>=a)&(freq<b)
          error=np.linalg.norm(data[mask]-reference[mask],axis=0)/np.linalg.norm(reference[mask],axis=0)
          print('by disk',np.round(error*100,3))
    print('seconds',round(perf_counter()-start,2))
    np.savez(path('npz'),f=freq,observed=data,harmonic=reference)
    path('json').write_text(json.dumps(results,indent=2)+'\n')
    for m in list(results.values())[:3]:
        assert m['flow']['error']<.006
        assert m['pressure']['error']<.015
if __name__=='__main__':run(float(os.environ.get('HARMONIC','.9')))

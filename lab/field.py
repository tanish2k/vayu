"""Simulated probes at both boundaries and across the main bore at 96 kHz."""
from play import *
ac=CDLL('build/field.dylib')
ac.track.argtypes=(c_void_p,c_int,c_void_p,c_uint32)
ac.track.restype=None
fields='raw pc pm pd gap ux uy lx ly speed sweep jet forward incident back behind returning bell exit dipole delay lead flare throat'.split()
def trace(x,seed=45363):
    a=np.ascontiguousarray(x,dtype=np.float64)
    z=np.empty((len(a)*96,len(fields)),np.float32)
    ac.track(a.ctypes.data,len(a),z.ctypes.data,seed)
    return dict(zip(fields,z.T))
def high(a):
    # RMS pressure, peak dp/dt in MPa/s and implied distance to wave breaking.
    dpdt=np.percentile(np.diff(a),99.9)*.096
    dist=346.2**3*1.176/1.2e6/max(dpdt,.00001)
    return (np.std(a),dpdt,dist)
def report(test):
    n,st,amp=test
    x=performance([(0,.46,n)],st,amp)[:460]
    q=trace(x)
    z={k:v[23520:] for k,v in q.items()}
    m=summary(z['raw'].astype(float),96000)
    fw=high(z['forward']);be=high(z['bell']); pc=high(z['pc'])
    a,b=z['lead'][0],z['flare'][0]
    l=z['delay'][0]*346.2/96
    lc=l+a+b+21*346.2/96+sum(x[-1,keys.index('valve'+str(j))]*x[-1,keys.index('loop'+str(j))] for j in [1,2,3])
    return '%2d %d %.2f  %4.0f %4.0f %4.0f %4.0f   %4.0f %4.0f  %4.0f %4.1f %4.1f   %4.0f %4.1f  %4.0f %4.0f %4.0f'%(n,st,amp,l,a,b,lc,z['pm'].mean(),pc[0],*fw,be[0],be[1],m['f'],m['centroid'],m['band'])
if __name__=='__main__':
    print(' n s amp   main lead bell L*     Pm   Pc   Pfwd   dpdt   xs   Pbell dpdt    hz cog 4k+')
    with ThreadPoolExecutor(8) as pool:
        for row0 in pool.map(report,[(n,st,amp) for n in (58,65,70,77) for st,amp in ((0,1),(1,1),(2,1),(2,1.4),(2,1.9))]):print(row0)

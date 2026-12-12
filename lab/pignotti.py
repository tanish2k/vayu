"""Valve shifts in one B-flat trumpet. Use frequency, not specific impedance, as the reference."""
from pathlib import Path
import numpy as np
from scipy.signal import find_peaks,peak_widths
import concurrent.futures
from trumpet import brass,score,lib
base='https://courses.physics.illinois.edu/phys406/sp2017/NSF_REU_Reports/2007_reu/David_Pignotti_Senior_Thesis/'
table1=np.array([236.5,354.5,477.5,601.5,721.5,841.5,960.5,1073.5,1193.5,1307.5])
def info(n):
    v='_'.join('DN' if n & 1<<i else 'UP' for i in range(3))
    title='Valves_'+v if n else 'All_Valves_UP'
    code='Steps' if n else 'Steps2'
    return base+'Bach_Bb_Trumpet_'+title+'_29p5-4030p5Hz_1Hz_'+code+'_Thesis_Pix.pdf'
def measured(n):
    import pymupdf
    path=Path(f'lab/cache/dp{n}.pdf')
    if not path.is_file():
        import urllib.request
        urllib.request.urlretrieve(info(n),path)
    with pymupdf.open(path) as d:
        p=d[14]
        assert '|Zin|' in p.get_text()
        s=p.get_drawings()
    r=next(q['rect'] for q in s if q['rect'].width>200 and q['rect'].height>300)
    v=np.array([list(u[1]) for q in s if q['color']==(1.,0.,1.) and len(q['items'])>4 for u in q['items']])
    x=(r.y1-v[:,1])*2000/r.height
    z=(r.x1-v[:,0])*50000/r.width
    # Some curved segments are drawn on top of one another. Average
    # all vertices sharing an abscissa before resampling for peak search.
    x,h=np.unique(x.round(2),return_inverse=True)
    z=np.bincount(h,weights=z)/np.bincount(h)
    f=np.arange(35,1950,.1)
    return f,np.interp(f,x,z)
def detect(f,z,prominence):
    ii=find_peaks(z,prominence=prominence,distance=int(39./(f[1]-f[0])))[0]
    w=peak_widths(z,ii,rel_height=1-2**-.5)[0]*(f[1]-f[0])
    return np.array([f[ii],z[ii],w])
def api(n):
    v=detect(*measured(n),4500.)[:,:11]
    assert v.shape[1]==11
    if n==0:assert abs(v[0,1:]-table1).max()<1.2
    return v
def reference():return np.stack([api(n) for n in range(8)])
def pistons(n):
    return {f'valve{i+1}':(n>>i)&1 for i in range(3)}
def compute(k,frames=32768,N=384000):
    p=score(.001,**{**brass,'warp':0.,'fieldModel':1.,**k})
    x=np.zeros((frames,2),np.float32)
    lib.sweep(p.ctypes.data,frames,x.ctypes.data)
    z=abs(np.fft.rfft(x[:,0].astype(float),n=N)[:N//48])*1e-6
    return detect(np.arange(len(z))*96000/N,z,1.)[:,:11]
def simulate(**kw):
    with concurrent.futures.ThreadPoolExecutor(7) as pool:
        return np.stack(list(pool.map(lambda n: compute({**kw,**pistons(n)}), range(8))))
def cents(x):return 1200.*np.log2(x)
def error(m,t):
    return cents(m/m[0])-cents(t/t[0])
def chart(t,v=0):
    for n,row in enumerate(t[:,v,:]):
        print(n,' '.join('%6.1f'%a for a in row))
if __name__=='__main__':
    a,b=reference(),simulate()
    np.save('lab/cache/omega.npy',a)
    print('Measured, then simulation');chart(a);chart(b)
    e=error(b[:,0],a[:,0])
    print('Valve shift error, cents');chart(e[:,None])
    print('Normalized open spectrum of |Z| and widths (at 29.3% of prominence)')
    for x in (a,b):print((20*np.log10(x[0,1]/x[0,1,1])).round(1),x[0,2].round(1))

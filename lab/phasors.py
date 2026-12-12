"""Fundamental amplitudes and relative phases from the physical state."""
from hiss import *
def vector(z,f0,span=.32):
    y=z[-round(fs*span):].astype(float)
    cols=y[:,[3,4,5,6,7,8,9]].T.copy()
    cols[2]=np.maximum(0,cols[2])
    cols=np.vstack((cols,cols[5]+cols[6]))
    w=np.hanning(len(y)); t=np.arange(len(y))/fs
    f=pitch(*spectrum(y[:,4],fs))
    if not f:f=f0
    p=cols@(w*np.exp(-2j*np.pi*f*t))/(.5*w.sum())
    deg=np.angle(p/p[1],deg=True)
    return dict(f=f,A=abs(p),deg=deg,means=cols.mean(1),closed=np.mean(cols[2]<=0),
                xRange=np.ptp(cols[3]),height=cols[2].max(),pressure=y[:,3].mean())
def summary_line(r):
    a=r['A'];d=r['deg']
    return ('%5.1f %4d +%4d %4d %5.2f %5.2f %5.2f %5.3f %5.3f  '%(r['f'],r['pressure'],a[0],a[1],a[2],a[3],a[4],a[5],a[7])
        +' '.join('%4d'%round(x) for x in d[[0,2,3,4,5,7]])+'  %4.2f%% %4.2f %4.2f'%(r['closed']*100,r['xRange'],r['height']))
def static(n,st=1,dur=.525,**kw):
    a=[(0,dur,n)]
    x=performance(a,st,1.,motion=.12,air=.5,vibrato=0.,room=0.,gain=.09)[:round(dur*1000)]
    options={**dict(fieldModel=1,airway=1,glottis=32),**kw}
    y,z=action(x,a,st,seed=823,**options)
    return vector(z,hz_of(n),min(dur-.22,.321))
def group(notes=[58,65,70,77],**kw):
    print('f  Pm   A_pm A_pc  gap upper lower sweep total    pm  gap xu  xl  u_s U  closed dx dy')
    cfg=[(n,j) for n in notes for j in range(3)]
    with ThreadPoolExecutor(7) as p:
        for (n,j),r in zip(cfg,p.map(lambda pair:static(*pair,**kw),cfg)):
            print(n,j,summary_line(r))
if __name__=='__main__':group()

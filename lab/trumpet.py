from session import *
from measure import pitch,db
from scipy.signal import find_peaks
from concurrent.futures import ThreadPoolExecutor
brass=dict(horn=1,length=1355,radius=5.825,cup=1.645,throat=1.752,neck=10.37,gain=.16)
lib.sweep.argtypes=(c_void_p,c_int,c_void_p)
lib.sweep.restype=None
def peaks(n=96000,**kw):
    p=score(.001,**{**brass,**kw})
    x=np.zeros((n,2),np.float32)
    lib.sweep(p.ctypes.data,n,x.ctypes.data)
    a=abs(np.fft.rfft(x[:,0]))/1e6
    b=abs(np.fft.rfft(x[:,1]))/1e6
    ii=find_peaks(a,prominence=1)[0]
    ix=ii[ii<=1800*n/96000]
    return ix*96000/n,a[ix],b[ix]
def sim(seconds=.64,**kw):
    d=dict(**brass,pressure=2700,air=.35,motion=0,vibrato=0,room=0)
    return synth(score(seconds,**{**d,**kw}),diag=True)
def filtertest(kw):
    y,z=sim(**kw)
    last=z[-7680:,0].astype(float)
    if not np.isfinite(last).all():return 'err'
    rms=last.std()
    if rms<.003:return '-'
    a=abs(np.fft.rfft(last*np.hanning(len(last)),n=16384))
    f0=pitch(a,48000/16384)
    return '%d/%d'%(round(f0),int(round(20*np.log10(rms))))
def chart(x,y,xs,ys,**kw):
    with ThreadPoolExecutor(8) as pool:
        print(y,x,' '.join('%8d'%u for u in xs))
        for v in ys:
            print('%9.2f'%v,' '.join('%8s'%i for i in pool.map(filtertest,[{**kw,x:u,y:v} for u in xs])))
def spect(**kw):
    y,z=sim(**kw)
    x=z[len(z)//2:,0].astype(float)
    print(kw,row(summary(x,fs)),'max',round(float(abs(z[:,0]).max()),2),'flow',round(float(z[len(z)//2:,9].mean()),3),'gmin',round(float(z[:,5].min()),3))
if __name__=='__main__':
    for mask in [0,2,1,3,6,5,7]:
        f,a,b=peaks(valve1=mask&1,valve2=(mask>>1)&1,valve3=(mask>>2)&1)
        print(mask,f[:10])
        if not mask:print(a[:10].round(1),b[:10].round(3))
    chart('hz','pressure',list(range(160,675,30)),[1600,2200,2900,3500,4200,5400,6800])
    for p,h in [(2400,235),(3200,355),(3900,480),(5000,600)]:spect(pressure=p,hz=h)

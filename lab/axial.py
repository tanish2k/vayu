"""Open-bell gain at the bell plane and input impedance. Compare only figures.
Place the MDW copy of Kausel et al., JASA 149, 2698 (2021) in lab/cache/gain.pdf.
Extraction is specific to the printed axes and drawing order on p. 2706.
"""
from trumpet import *
from scipy.ndimage import median_filter
lib.axial.argtypes=lib.sweep.argtypes
lib.axial.restype=None
def curve(page,index,x0,x2k,yorigin,scale,f):
    pts=page[index]['items']
    lines=np.array([[tuple(a[1]),tuple(a[-1])] for a in pts])
    left,right=lines[:,0,:],lines[:,1,:]
    d=right-left
    x=x0+(x2k-x0)*f*.0005
    t=(x[:,None]-left[:,0])/np.where(d[:,0]==0,1e-20,d[:,0])
    y=left[:,1]+t*d[:,1]
    y=np.nanmedian(np.where((t>=0)&(t<=1),y,np.nan),axis=1)
    got=np.isfinite(y)
    return np.interp(f,f[got],(yorigin-y[got])*scale)
def reference():
    import pymupdf
    import warnings
    d=pymupdf.open('lab/cache/gain.pdf')
    page=d[8].get_drawings()
    f=np.arange(105,1999,dtype=float)
    with warnings.catch_warnings():
        warnings.simplefilter('ignore',RuntimeWarning)
        z=curve(page,124,97.441,271.279,202.498,40/(202.498-109.07),f)
        gain=curve(page,959,64.311,283.292,693.164,20/(693.164-622.369),f)-60.
        est=curve(page,958,64.311,283.292,693.164,20/(693.164-622.369),f)-60.
    return f,z,gain,est
def impulse(n=96000,**kw):
    p=score(.001,**{**brass,'warp':0.,**kw})
    x=np.zeros((n,4),np.float32)
    lib.axial(p.ctypes.data,n,x.ctypes.data)
    a,b,u,far=np.fft.rfft(x.astype(float).T)
    return np.arange(1,len(a))*96000/n,db(abs(a[1:])*1e-6),db(abs(b[1:]/a[1:])),db(abs(far[1:]/a[1:])),b[1:]/u[1:]
def report(x):
    f,z,b,a=x[:4]
    print(' Hz    MΩ    Gain(dB)    next Gain    |p/U| bell')
    for i in find_peaks(z,prominence=.67)[0]:
        if f[i]>1720:break
        j=i+np.argmax(b[i:i+120])
        print('%4d %6.1f    %6.1f %6.1f     %4d  %6.1f    %5.1f'%(f[i],10**(z[i]/20),b[i],a[i],f[j],b[j],z[i]+b[i]))
if __name__=='__main__':
    print('Measured, estimate from passivity');report(reference())
    print('Simulated, radiation at 1 m');report(impulse())

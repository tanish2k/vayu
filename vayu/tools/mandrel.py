"""Estimate the outside shape from two long lens photographs. No image data
enters the engine. Angles, principal point, rolled hem and thickness are
estimates. See docs/VayuBell.md for the calibration and limitations.
"""
from pathlib import Path
import json
import numpy as np
from scipy.optimize import least_squares
from scipy.interpolate import PchipInterpolator, CubicSpline
from scipy.integrate import cumulative_trapezoid
from scipy.signal import savgol_filter
root=Path(__file__).resolve().parents[2]
cache=root/'lab/cache/vayu'
work=root/'build/vayu'
d=np.array([61,39,21,10,4,0])*346.2/96
r=np.array([9.31,11.01,13.83,17.5,31.66,61.5])
def outline(f,limit=184,diameter=123.,sine=.162,hem=0.85,wall=.54):
    from PIL import Image
    a=np.array(Image.open(f)).mean(2)
    ix=np.arange(2160,3965)
    top=(a[:,ix]<limit).argmax(0)
    # The last 80 mm have two free edges. Fit the body's direction
    # independently of the projected ellipse of the rolled wire.
    bottom=len(a)-1-(a[::-1,ix]<limit).argmax(0)
    use=(ix>3420)&(ix<3875)
    mean=.5*(top+bottom)
    c=np.polyfit(ix[use],mean[use],1)
    pix=np.polyval(c,ix)-top+.5
    # Local quadratic through the edge, window about 6.2 mm.
    support=savgol_filter(pix,45,2)
    slope=savgol_filter(pix,45,2,deriv=1)
    scale=894./diameter
    h=support/scale
    # Invert the location of the tangency, assuming weak perspective.
    # A ring of radius R projects to an ellipse of half-axes R*sin, R.
    # The point lies on its upper half at the observed derivative.
    x=(4010.-ix)/scale
    co=np.sqrt(1.-sine**2)
    factor=np.hypot(1.,slope*sine)
    length=(x-h*slope*sine*sine)/co
    radius=h*factor
    phi=np.arctan(co*slope/factor)
    # Offset the machined surface to the inside along its local normal.
    depth=length-wall*np.sin(phi)+hem
    bore=radius-wall*np.cos(phi)
    good=(ix<3935)&(ix>2175)
    return np.stack([depth[good],bore[good]],axis=-1)[::-1]
def bench():
    # The S and GS photographs have the same outline. Use one.
    diameters=[]
    abscissa=np.r_[np.arange(12.,50.,2),np.arange(50.,230.,5)]
    for key in ['YTR-8335G_02_tcm152-1646897.jpg','YTR-8335S_02_tcm152-1654842.jpg']:
        f=cache/key
        if not f.exists():
            import urllib.request
            f.parent.mkdir(exist_ok=True,parents=True)
            urllib.request.urlretrieve('https://usa.yamaha.com/files/'+key,f)
        for diameter in [123.,125.4]:
            for level in [216,239]:
                for hem in [.35,1.31]:
                    x,y=outline(f,level,diameter,hem=hem).T
                    assert np.all(np.diff(x)>.03)
                    diameters.append(np.interp(abscissa,x,y))
    diameters=np.array(diameters)
    return abscissa,diameters.mean(axis=0),diameters.std(axis=0)
# Monotone turned bell. Cubic in the log of remaining length. Interpolate
# the slope, not the radius. This keeps the tangent continuous and the
# wall convex. Set the diameter by the integral of the slope.
offset=6.
z=np.linspace(0.,np.log1p(d[0]/offset),3661)
at=(offset+d[0])*np.exp(-z)-offset
at[-1]=0.
nodes=np.array([d[0],175.,135.,102.,74.,55.,41.,31.,23.,16.,10.,5.,1.5,0.])
u=np.log((offset+d[0])/(nodes+offset))
def make(q):
    y=CubicSpline(u,q,bc_type='natural')(z)
    s=np.exp(y)
    inc=cumulative_trapezoid(s,-at,initial=0.)
    k=(r[-1]-r[0])/inc[-1]
    return at,r[0]+k*inc,s*k
def curve(q,step=1.65):
    # Approximately uniform arc length, with room for one smooth join
    # between the axial section and the flaring wall.
    x,y,t=make(q)
    a=np.r_[0.,np.cumsum(np.hypot(np.diff(x),np.diff(y)))]
    v=np.linspace(0,a[-1],round(a[-1]/step)+1)
    return np.array([-np.interp(v,a,x),np.interp(v,a,y)]).T
def fit(photo,plain=0):
    x,y,s=photo
    target=(1-plain)*y+plain*np.interp(x,d[::-1],r[::-1])
    def fun(q):
        a,b,p=make(q)
        delta=(np.interp(x,a[::-1],b[::-1])-target)
        g=delta/(s+.117+.45*plain)
        t=q[1:]-q[:-1]
        return np.r_[g,(p[0]-.015685)*220,np.minimum(t,0.)*40.,
           np.diff(t/np.diff(u))*2.1,8.*(q[0]-np.log(.015685)),np.maximum(np.log(p[-1]/7.),0.)*2.]
    ans=least_squares(fun,np.linspace(-4.,1.85,len(nodes)))
    return ans.x
def save(name,q):
    shape=curve(q)
    (work/('turn-'+name+'.json')).write_text(json.dumps(shape.round(8).tolist(),separators=(',',':'))+'\n')
    np.save(work/('turn-'+name+'.npy'),q)
    x,y,s=make(q)
    print(name,len(shape),'tangent',np.round(np.arctan(s[[0,-1]])*180/np.pi,2),
        'mm',np.interp(-d,-x,y).round(2),'min delta',np.diff(s).min().round(8))
if __name__=='__main__':
    a=bench()
    print('Photo',np.round(np.interp(d[:-1],a[0],a[1]),3),'sigma',np.round(np.interp(d[:-1],a[0],a[2]),3))
    for name,f in [('long',0),('half',.5),('corner',1)]:
        q=fit(a,f)
        save(name,q)

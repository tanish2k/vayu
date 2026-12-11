"""Small-signal design. Lossy transmission matrices sampled at the mesh sections.
Cross-check with the impulse response of the time domain model before playing.
"""
import numpy as np
from scipy.signal import find_peaks
from scipy.optimize import least_squares
rho=1.176; c=346.2; fs=96000; dz=c/fs*1000; rad=5.825
# 60 samples of mouthpiece shank + lead, 160 of tail.
lin=np.array([0,12,26,46,60]);lout=np.array([0,32,67,99,121,139,150,156,160])
start=np.array([1370,1.6,1.85,8,2.43,4.1,4.76,5.52, 6.04,6.45,7.42,9.33,13.23,20.75,34.5])
def shape(x,ext=0):
    L,cup,r,l=x[:4]
    le=np.interp(np.arange(1.5,60,3),lin,np.r_[x[4:8],rad])
    be=np.interp(np.arange(1,160,2),lout,np.r_[rad,x[8:],61.5])
    radii=np.r_[le,rad,be]*.001
    lengths=np.r_[np.full(len(le),3*dz),L-220*dz+ext,np.full(len(be),2*dz)]*.001
    return radii,lengths
def impedance(f,x,ext=0):
    f=np.asarray(f); w=fs*2j*np.tan(np.pi*f/fs)
    rs,d=shape(x,ext)
    k=w*rs[-1]/c
    R=-(1+.167*k)/(1+1.393*k+.457*k*k)
    Zc=rho*c/(np.pi*rs**2)
    Z=Zc[-1]*(1+R)/(1-R)
    alpha=(1+1j)*2.97e-5*np.sqrt(f)
    t=np.tanh((2j*np.pi*f[None,:]/c+alpha[None,:]/rs[:,None])*d[:,None])
    for z,b in zip(Zc[::-1],t[::-1]):
        Z=z*(Z+z*b)/(z+Z*b)
    r=x[2]*.001;l=x[3]*.001;A=r*r*np.pi
    R=.00015*l/(A*r*r)+.011*rho*c/A
    Z+=R+w*rho*l/A
    return (Z/(1+w*x[1]*1e-6*Z/(rho*c*c)))*1e-6
def peaks(x,ext=0):
    f=np.arange(40,1700,.5);a=abs(impedance(f,x,ext))
    i=find_peaks(a,prominence=.6)[0]
    print(f[i],np.round(a[i],1))
# Two targets: measured King 600 in Chen et al. Fig 2 and the comparison
# in Adachi/Sato Table II. Measured values read off the published plot.
chenF=(np.array([103.5,158,200,245,286,330,369,410,451,499])-73)*2400/902
chenA=100*10**((43-np.array([75,96,79,35,18,1,20,49,111,149])-4)/231)
adachiF=np.array([87,232,341,457,572,686,800,913])
adachiA=np.array([43.7,35.2,46.4,55.7,48.1,51.6,44.5,28.5])*rho*c/.00023*1e-6
F=np.array([82,229,343,460,574,689,801,912,1029,1151])
A=chenA
def crest(x,ext=0):
    # Quadratic interpolation of inverse power. Stable near a simple pole.
    f=F*1360./(x[0]+ext)
    for step in (8.,4.,2.,.8):
        samples=(f[None,:]+np.array([-1,0,1])[:,None]*step).reshape(-1)
        a,b,d=(abs(impedance(samples,x,ext))**-2).reshape(3,-1)
        slope=(a-d)/2
        f=f+step*np.clip(slope/np.maximum((a-2*b+d),1e-9),-2.75,2.75)
    return f,abs(impedance(f,x,ext))
def cost(x):
    f,a=crest(x)
    R=lambda a:np.maximum(-np.diff(a),0)
    return np.r_[(f-F)/[3,1.7,1.9,2,2,2.5,4,5,7,9],np.log(a/A)*2.2,.45*(x-start)/np.r_[24,.3,.13,2,.3,.3,.3,.17,.18,.35,.5,.9,1.5,3.,5.],R(np.r_[x[4:8],rad,x[8:]])*5]
if __name__=='__main__':
    print('Reference',F,A)
    peaks(start)
    fit=least_squares(cost,start,bounds=([1300,1.,1.6,3,1.9,3.3,3.9,4.85,5.8,5.9,6,7,9,14,21],[1435,2.3,2.18,20,3.35,4.75,5.6,5.95,6.7,7.6,10.,15,20,32,53]),max_nfev=200)
    print('shape',fit.x,'error',fit.cost)
    print('cost',np.round(fit.fun[:16],3))
    peaks(fit.x)
    np.save('lab/cache/design.npy',fit.x)

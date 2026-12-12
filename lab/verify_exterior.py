"""Measure the actual band-limited coefficients compiled into the voice.
Requires build/checkbell.npz from lab/checkfield.py compute.
"""
from cap import *
from pathlib import Path
import json
def extend(f,ref,rA,rB,samples):
    p=1.+ref[0]
    q=rB*rB*(1.-ref[0])
    w=2*pi*f/96000
    cf=np.cos(w);sf=1j*np.sin(w)
    for d in range(samples-1,-1,-1):
        S=(rA+(rB-rA)*(d+.5)/samples)**2
        p,q=cf*p+sf*q/S,cf*q+sf*p*S
    a=.5*(p+q/rA**2)
    return p/a-1,ref[1]/a,ref[2]/a[:,None]
def lookup():
    text=Path('lib/Bell.inc').read_text()
    return np.array([float(x[:-1]) for x in ''.join(text.splitlines()[2:]).split(',') if x],float)
def test(coeff,save=False):
    z=read('checkbell')
    f=z['f']
    n=f.astype(int)
    r=coeff[:640]
    t=coeff[640:].reshape(-1,448)
    ref=z['reflection'],z['bell'],z['far']
    other=model(f,z0[3:],r0[3:],'plane',count=122)
    a=r0[2]+(r0[3]-r0[2])*20./32.
    ref=extend(f,ref,a,r0[3],12)
    old=extend(f,other,a,r0[3],12)
    ff=lambda y:np.fft.rfft(y,96000,axis=-1)[...,n]
    est=ff(r),ff(t[-2]),ff(t[:25]).T
    angular=np.arange(25)*7.5
    interp=lambda data:np.stack([np.interp(angular,np.arange(181),h) for h in data])
    direct=interp(ref[2])
    g={}
    for k,lo,hi in [('low',150,825),('middle',825,1700),('high',1700,3600),('presence',3600,7250),('air',7250,13500)]:
        b=(f>=lo)&(f<hi)
        row={}
        for name,x in [('plane',old),('field',est)]:
            rms=lambda a:float(np.sqrt(np.mean(abs(a)**2)))
            row[name]=dict(rmsReflection=rms(ref[0][b]-x[0][b]),
                            rmsBellDB=rms(db(x[1][b]/ref[1][b])),
                            rmsForwardDB=rms(db(x[2][b,0]/ref[2][b,0])),
                            medianPhaseDegrees=float(np.median(abs(np.angle(x[2][b,0]/ref[2][b,0],deg=True)))))
        row['angularMedianDB']=float(np.median(abs(db(est[2][b]/direct[b]))))
        print(k, np.round(list(row['plane'].values()),4),np.round(list(row['field'].values()),4),round(row['angularMedianDB'],3))
        g[f'{lo}-{hi} Hz']=row
    p=np.abs(np.fft.rfft(r,1048576)).max()
    print('maximum reflection',p)
    assert p<1
    for k,q in list(g.items())[:3]:
        assert q['field']['rmsReflection']<.012
        assert q['field']['rmsForwardDB']<.38
    if save:
        Path('docs/results/exterior.json').write_text(json.dumps(dict(max_reflection=p,comparison=g),indent=2)+'\n')
if __name__=='__main__':test(lookup(),True)

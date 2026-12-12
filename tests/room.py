"""Source distance, angular color, precedence, diffuse decay, limiter headroom."""
import numpy as np,json
from ctypes import CDLL,c_int,c_double,c_void_p
from scipy.signal import butter,sosfilt
from pathlib import Path
lib=CDLL('build/room.dylib')
lib.impulse.argtypes=(c_double,)*7+(c_int,c_double,c_void_p,c_int)
lib.impulse.restype=None
fs=48000
def response(distance=1.,radius=.0615,heading=0,aim=0,wet=0.,width=5.3,rt=.51,air=0,level=.12):
    n=round(fs*(rt*1.32+.11))
    out=np.empty((n,2),np.float32)
    lib.impulse(distance,radius,heading,aim,wet,width,rt,air,level,out.ctypes.data,n)
    assert np.isfinite(out).all()
    return out.astype(float)
def arrival(x):return np.argmax(abs(x),axis=0)
def transfer(x,f):
    return np.abs(np.fft.rfft(x,n=fs,axis=0))[f].mean(axis=1)
def db(v):return 20*np.log10(np.maximum(1.e-12,v))
def rt60(y,low=200,high=1500):
    x=sosfilt(butter(3,[low,high],btype='bandpass',fs=fs,output='sos'),y,axis=0)
    e=np.cumsum((x**2).sum(axis=1)[::-1])[::-1]
    decay=db(e/e[0])*.5
    sel=(decay<-13)&(decay>-44)
    return -60/np.polyfit(np.arange(len(y))[sel]/fs,decay[sel],1)[0]
def run():
    direct=response()
    a=arrival(direct)
    assert a[0]==a[1] and abs(a[0]-(48000/346.2+48))<2
    ap=arrival(response(air=1))
    assert np.allclose(ap-a,48000*.48/346.2,atol=1.5)
    left=response(heading=-34);right=response(heading=34)
    assert np.array_equal(left[:,::-1],right)
    itd=arrival(left)[1]-arrival(left)[0]
    assert 11<=itd<=17
    fr=[500,1000,2000,4000,6300,10000]
    ref=transfer(direct,fr)
    spread=db(transfer(response(aim=38),fr)/ref)
    dist=db(transfer(response(distance=2),fr)/ref)
    print('Arrival',a,'mouth',ap,'ITD @34°',itd,'samples')
    print('Distance x2 dB',dist.round(2),'38° off-axis dB',spread.round(1))
    assert abs(dist[0]+6)<.15 and abs(dist[-1]+6)<.9
    assert -9<spread[2]<-3 and spread[-1]<-11 and spread[0]>-4
    results={'arrival':a.tolist(),'mouth':ap.tolist(),'itd_34_deg_us':1.e6*float(itd)/fs,
             'freq':fr,'off_axis_38_db':spread.round(2).tolist(),'double_distance_db':dist.round(2).tolist(),'decay':[]}
    for t in [.25,.51,1.33,2.85]:
        r=response(wet=.75,rt=t)
        t1=rt60(r);t2=rt60(r,4500,9650)
        print('T60',t,'low',round(t1,3),'high',round(t2,3))
        assert .7*t<t1<1.15*t and t2<t1
        results['decay'].append({'target_s':t,'low_band_s':t1,'high_band_s':t2})
    for amplitude in [2.,10.,1.e5]:
        r=response(wet=1,level=amplitude,distance=.35,aim=22)
        assert abs(r).max()<=.75001
    Path('build/room.json').write_text(json.dumps(results,indent=2)+'\n')
if __name__=='__main__':run()

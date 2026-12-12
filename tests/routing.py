"""Pistons, pressure nodes and contact noise at the listener."""
import json
from pathlib import Path
from trumpet import *
from click import features,simulation
def run():
    columns=[]
    locations=(0.,.23,.51,.78,1.)
    for station in locations:
        r=[]
        for h in (0.,.5,1.):
            f,p,resp=peaks(station=station,valve1=h)
            assert len(f)>=7 and np.all(np.isfinite(p))
            r.append(f[:7])
        columns.append(r)
    a=np.array(columns)
    drift=np.ptp(a,axis=0)
    print('Peak spans in Hz for five locations at each stroke\n',drift)
    assert drift[0].max()<=2 and drift[2].max()<=2
    assert np.all(a[:,2,1]<a[:,0,1]-20)
    assert drift[1,2]>24 and drift[1,4]>36
    act,z=simulation();idle,rest=simulation(noise=0.)
    assert np.count_nonzero(idle)==0
    assert np.array_equal(z[:,:14],rest[:,:14])
    primary=act.mean(1)
    f=features(primary,fs)
    assert 6300<f['centroid']<8700 and 5820<f['peaks'][0]<8700
    assert .0004<abs(primary).max()<.045
    assert 128<f['time'][0][0]<156
    faster,_=simulation(response=.56)
    assert np.argmax(abs(faster[:round(.26*fs),0]))<np.argmax(abs(act[:round(.26*fs),0]))
    Path('build/valves.json').write_text(json.dumps(dict(station=locations,resonance_hz=a.tolist(),
        max_span_hz=drift.tolist(),impact_centroid=f['centroid'],peak_pa=float(abs(primary).max())),indent=2)+'\n')
if __name__=='__main__':run()

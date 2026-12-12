"""Register, attack, key travel, rail interaction and repeatability checks.
PYTHONPATH=lab python tests/reed_instrument.py [full]
"""
import sys
from willow import *
import reed_intervals
from click import wood
def sweep(q,with_holes=True):
    return peaks(n=96000,**{**pose(q),'holes':int(with_holes)})
def checks(full=False):
    # Same reed, bore and fingering in the two registers. Only one vent
    # moves between these two calls. The fundamental should now be weak.
    a=pose(50)
    b=dict(a,lift1=pose(69)['lift1'])
    empty=peaks(**a)
    vented=peaks(**b)
    print('lowest input peaks Hz',empty[0][:4],vented[0][:4])
    assert np.allclose(empty[0][:3]/empty[0][0],[1.,3.,5.],rtol=.025)
    assert vented[1][0]<empty[1][0]*.65
    assert abs(vented[0][1]-empty[0][1])<15.
    # A fully covered chimney still has finite air volume.
    shorter=peaks(**{**a,**{f'wall{k}':3.75 for k in range(1,19)}})
    assert shorter[0][2]>empty[0][2]+2.
    # No pressure target, no motion or impact. Do not start a vibration.
    x=score(.54,**{**a,'pressure':0.,'motion':0.,'air':0.,'vibrato':0.})
    idle,diag=synth(x,diag=True)
    assert abs(idle).max()<1.e-9
    # Pad motion couples into the air column. A second direct sound travels
    # from the mechanism. Both can be disabled.
    muted,ds=wood(noise=0.)
    assert abs(muted).max()==0. and abs(ds[:,0]).max()==0.
    keys,z=wood()
    assert abs(keys).max()<.12 and np.std(z[:,0])>1e-6
    # Transient measurement, independent of the gesture scheduler.
    data=validation()
    assert np.max(np.abs(data[:,2]))<24
    assert np.min(data[:,3])>-51
    medians=np.array([np.median(data[data[:,1]==s],axis=0) for s in range(3)])
    assert np.all(np.diff(medians[:,3])>1.8)
    assert np.all(np.diff(medians[:,5])>75)
    assert medians[0,4]>medians[1,4]>medians[2,4]
    yy,zz=play_seq([58],1,dur=.725)
    y2,z2=play_seq([58],1,dur=.725)
    assert np.array_equal(yy,y2) and np.array_equal(zz,z2)
    tip=zz[int(.35*fs):int(.69*fs),5]
    assert -.065<tip.min()<.01 and .55<tip.max()<.95
    assert .2<np.mean(tip<.06)<.54
    groups=350 if full else 20
    r=reed_intervals.check(328120,groups,387,'build/wind-check.csv')
    error=abs(r[:,6])
    assert np.mean(error<35.)>=.996 and np.mean(r[:,7]>-52.)>.992
    return {'trials':len(r),'earlyOutside35c':int(sum(abs(r[:,5])>35)),'settledOutside35c':int(sum(error>35)),
            'quietBelow52':int(sum(r[:,7]<-52.)),'medianCents':float(np.median(error)),
            'p95Cents':float(np.percentile(error,95)),'maxCents':float(error.max()),
            'timing':np.round(medians[:,3:9],3).tolist(),'columns':['dBFS RMS','start ms','rise dB/s','release ms','decay dB/s','mouth Pa']}
if __name__=='__main__':
    full='full' in sys.argv
    result=checks(full)
    print(result)
    if full:Path('docs/results/willow.json').write_text(json.dumps(result,indent=2)+'\n')

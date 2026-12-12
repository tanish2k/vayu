"""The first note. Performances come only from the coupled solver and motor score.
Run PYTHONPATH=lab python tests/threshold.py [number of other players' takes].
"""
import json,sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from nocturne import first_air, times, synth, fs
from phasors import vector
from grain import measure

def cut(a,b):return slice(round(a*fs),round(b*fs))
def measures(x,seed,detail=False):
    y,z=synth(x,seed,True)
    assert np.isfinite(z).all()
    at,rise,off,tail,trough,loud,soft,hiss,mixpeak,inhale,duration,centroid,litres=times(y,z)
    mono=y.mean(1).astype(float)
    frame=mono[cut(3.2,8.8)].reshape(-1,4800)
    mid=z[cut(3.2,8.8)]
    peaks=[]
    for i in range(32,90,2):
        r=vector(z[:round(i*fs*.1)],234,.17)
        peaks.append([r['f'],r['A'][1]])
    f=np.array([f for f,p in peaks if p>120])
    out=dict(seed=seed,onset_s=at,build_s=rise,release_s=off,fade_s=tail,
       trough_db_pa=trough,strong_db_fs=loud,weak_db_fs=soft,dissolve_db_fs=hiss,
       peak=mixpeak,breath_db_fs=inhale,breath_ms=duration,breath_centroid_hz=centroid,
       remaining_l=litres,draw_l=z[fs,12]-z[0,12],spent_l=z[fs,12]-litres,
       median_hz=np.median(f),pitch_sd_cents=np.std(1200*np.log2(f/234)),
       jet_lps=mid[:,9].mean(),sweep_rms_lps=mid[:,8].std(),gap_upper_mm=mid[:,5].max(),
       closure=np.mean(mid[:,5]<0),bottom_rms=frame.std(1).min(),
       jet_peak_mach=np.max(abs(mid[:,10]))/346.2)
    if detail:
        out['silence_rms']=float(mono[-14400:].std())
        assert out['silence_rms']<1.e-4
        assert np.array_equal(y,synth(x,seed))
        assert z[cut(1.2,1.36),4].std()<10.
        assert z[cut(2.83,3.08),4].std()>165.
        assert .075<rise<.85 and .42<tail<1.94
        assert 200<duration<720 and 1040<centroid<2050
        assert .015<out['closure']<.32
        assert .015<out['sweep_rms_lps']<.17
        assert 5<out['pitch_sd_cents']<42
        assert .024<out['jet_lps']<.31
        assert .8<out['spent_l']<2.2
        assert -77<hiss<-35
        assert 1.e-4<mono[cut(11.05,11.45)].std()<.003
        assert soft<loud-7.
        out['phases']=[]
        for t in [2.42,3.97,5.11,6.97,7.16,9.35,10.75]:
            r=vector(z[:round(t*fs)],234,.168)
            a,d=r['A'],r['deg']
            out['phases'].append(dict(end_s=t,hz=r['f'],cup_pa=a[1],
                mouth_pa=r['pressure'],opening_mm=a[2],top_mm=a[3],bottom_mm=a[4],
                closed_r=r['closed'],top_pp_mm=r['xRange'],sweep_lps=a[5],total_lps=a[7],
                degrees=dict(gap=d[2],top=d[3],bottom=d[4],sweep=d[5],total=d[7])))
        strong=out['phases'][3]['degrees']
        assert 89<strong['sweep']<149 and -33<strong['gap']<6
        assert 7<strong['total']<65
        m=measure(mono[cut(2.74,8.29)])
        out['partials_db']=m['harm'].tolist()
        out['residual_db']=m['residual'].tolist()
    return out
def report(file='docs/results/threshold.json',count=32):
    x=first_air()
    selected=measures(x,86719,True)
    print('Reference',selected['median_hz'],selected['build_s'],selected['fade_s'],selected['peak'],flush=True)
    seeds=np.random.default_rng(3491).integers(1,2**31,size=count)|1
    with ThreadPoolExecutor(7) as pool:
        trials=list(pool.map(lambda seed:measures(x,int(seed)),seeds))
    ranges={k:[float(f(a)) for f in (np.min,np.median,np.max)]
            for k in trials[0] if k!='seed' for a in [[row[k] for row in trials]]}
    print('Trial ranges',json.dumps(ranges,indent=1))
    assert ranges['peak'][2]<=.751
    assert ranges['median_hz'][0]>228 and ranges['median_hz'][2]<239
    assert ranges['remaining_l'][0]>1.
    assert ranges['draw_l'][0]>.21
    assert ranges['onset_s'][2]<3.4 and ranges['release_s'][0]>8.8
    assert ranges['jet_peak_mach'][2]<.42
    assert ranges['gap_upper_mm'][2]<1.87
    results=dict(selected=selected,seeds=[int(i) for i in seeds],min_median_max=ranges)
    Path(file).write_text(json.dumps(results,indent=2,default=float)+'\n')
if __name__=='__main__':report(count=int(sys.argv[1]) if sys.argv[1:] else 32)

"""Milestone 1. Inspect pressure, lip motion, spectra, timing, repeatability and air."""
from etudes import *
from concurrent.futures import ThreadPoolExecutor
from probe import resonances, render
from measure import db
import json
def centroid(y):
    e=abs(np.fft.rfft(y*np.hanning(len(y))))**2
    return np.average(np.fft.rfftfreq(len(y),1/fs),weights=e)
def run():
    metrics={}
    peaks=[int(k) for k,_ in resonances(length=1.1,radius=8,cup=0)[:5]]
    print('110 cm passive peaks',peaks)
    assert np.allclose(peaks,[77,232,388,544,700],atol=2,rtol=0)
    metrics['bare_modes_hz']=peaks
    matches=[]
    for air,hz,gap in [(3100,231,.06),(4300,406,-.08),(6650,568,-.10)]:
        x=render(1.,cup=0,length=1.1,radius=8,hz=hz,air=air,gap=gap,Q=3.3,asym=.075,lean=1.17)
        m=summary(x[36000:-19200:2,0],fs)
        print('played',row(m))
        assert m['rms']>-50
        matches.append(m['f'])
    assert max(abs(np.array(matches)/[234.9,388.7,544.7]-1))<.03
    metrics['bare_played_hz']=matches
    for body,name in [(warm,'light'),(copper,'held')]:
        x=copper_song(body)
        stereo,z=synth(x,diag=True)
        assert np.isfinite(z).all()
        assert np.array_equal(stereo,synth(x))
        assert not np.array_equal(stereo,synth(x,113))
        y=stereo.mean(1).astype(float)
        print(name,row(summary(y,fs)))
        def cut(a,b):return slice(int(a*fs),int(b*fs))
        # Lung source and the coupled oscillator must grow and decay independently.
        c=z[cut(2,7)]
        assert abs(c[:,4]).max()<6500
        assert .04<c[:,9].mean()<.25
        assert c[:,8].std()>.003
        assert c[:,5].min()<0<c[:,5].max()
        assert z[cut(.1,.7),12].mean()>z[0,12] and z[-1,12]<z[0,12]
        assert z[cut(1.13,1.23),4].std()<30
        assert z[cut(1.95,2.23),4].std()>500
        assert .00003<y[cut(8.37,8.65)].std()<.002
        assert y[cut(9.4,9.8)].std()<.00001
        assert z[:,14].max()<.67
        c1=centroid(y[cut(.29,.61)])
        assert 1100<c1<1900
        m=summary(y[cut(2,7)],fs)
        assert 230<m['f']<239 and 245<m['centroid']<380
        assert 3<m['sd']<26
        assert -.5<m['h'][0] and -20<m['h'][1]<-7
        def repeat(seed):
            a=synth(x,seed)
            return float(a[2*fs:7*fs,0].reshape(-1,fs//4).std(1).min()), float(abs(a).max())
        with ThreadPoolExecutor(8) as pool: batch=np.array(list(pool.map(repeat,range(1,48,2))))
        assert batch[:,0].min()>.025 and batch[:,1].max()<.71
        metrics[name]=dict(f0=m['f'],pitch_sd_cents=m['sd'],spectral_centroid=m['centroid'],
            inhale_centroid=c1,flow_lps=float(c[:,9].mean()),sweep_rms_lps=float(c[:,8].std()),
            contact=float((c[:,5]<=0).mean()),peak_24=float(batch[:,1].max()),min_sustain_rms_24=float(batch[:,0].min()))
    assert not np.any(synth(score(.5,pressure=0,motion=0,vibrato=0)))
    Path('build/pipe.json').write_text(json.dumps(metrics,indent=2,default=float)+'\n')
    print('Pipe checks passed.')
if __name__=='__main__':run()

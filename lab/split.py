"""An unplanned split tone became a performance exercise. The two modes
emerge when crossing into the sixth resonance on the first valve."""
from sense import *
from touch import annotate
from session import synth
import soundfile as sf
from pathlib import Path
tasks=[
    [60,75,2.,0.,7,187,563745614,.9747267616110269,.2705427249779947,1.030740819863061],
    [61,75,.6359104316262554,0.,7,278,1077571448,.9753106146943004,.511973077804107,1.0771840323830162]]
def original(j=1,warm=0,hold=3586):
    m,n,a,d,gap,before,seed,effort,mot,air=tasks[j]
    first=table([{**quickly(m,a,effort),'motion':mot,'air':air}])[0]
    second=table([{**quickly(n,d,effort),'motion':mot,'air':air}])[0]
    at=before+gap+warm
    x=np.empty((at+hold+1703,len(keys)))
    x[:at]=first;x[at:]=second
    x[:warm,0]=0.;x[before+warm:at,0]=0.;x[at+hold:,0]=0.
    events=np.full(len(x),-999,np.int32)
    events[warm]=m;events[before+warm]=0;events[at]=n;events[at+hold]=0
    return annotate(x,events,seed),seed
def extract():
    for j in range(2):
        x,seed=original(j)
        np.savez(dest/f'fork{j}.npz',x=x,seed=seed,keys=keys)
        compare(x,seed)
def compare(x,seed,path=None):
    y,z=synth(x,seed,True)
    if path:sf.write(cache/(path+'.wav'),.74*y/abs(y).max(),fs,subtype='PCM_24')
    n=len(y)//(fs//5)
    print(len(x),*(round(hz(t)) for t in np.split(z[:n*fs//5,0],n)),flush=True)
    return y,z
if __name__=='__main__':extract()

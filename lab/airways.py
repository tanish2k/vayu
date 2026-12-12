"""Probe the acoustic load seen looking into the player's mouth."""
from session import *
from scipy.signal import find_peaks
from ctypes import c_double
from concurrent.futures import ThreadPoolExecutor
mod=CDLL('build/airways.dylib')
mod.measure_tract.argtypes=(c_void_p,c_int,c_void_p,c_double)
mod.measure_tract.restype=None
def impedance(n=48000,flow=.14,airway=1,**pose):
    x=score(.001,**pose,airway=airway)
    y=np.empty(n*3+53,np.float32)
    mod.measure_tract(x.ctypes.data,n,y.ctypes.data,flow*.001)
    assert np.all(np.isfinite(y))
    signal=y[:n*3].reshape(n,3)
    r=np.fft.rfft(signal,axis=0)
    return np.arange(len(r))*96000/n,r,y[n*3:-1],y[-1],signal
def load(**pose):
    f,z,a,cc,x=impedance(**pose)
    y=abs(z[:,0])*1e-6
    peaks=find_peaks(y,prominence=.02,distance=30)[0]
    return np.column_stack([f[peaks],y[peaks]])[:6]
def sweep(flow=.14,**over):
    for v,t in [(47,.24),(37,.55),(30,.93)]:
        for gl,kind in [(85,0),(85,1),(33,1),(14,1)]:
            pose={**dict(mouth=v,tongue=t,glottis=gl,airway=kind),**over}
            q=load(flow=flow,**pose)
            print(v,t,gl,kind,'   '.join('%4d %4.2f'%(i,j) for i,j in q))
if __name__=='__main__':sweep()

def case(t):
    from touch import gesture,action,performance
    from measure import pitch,spectrum,db
    from reference import hz_of
    n,s,over=t
    notes=[(.05,.52,n)]
    x=performance(notes,s)
    y,z=action(x[:565],notes,s,**over)
    h=y[-9400:-2400].mean(1)
    f=pitch(*spectrum(h,fs))
    c=1200*np.log2(max(f,1)/hz_of(n))
    b=z[-9400:-2400]
    return [c,db(h.std()),b[:,3].mean(),b[:,4].std(),b[:,3].std(),b[:,9].mean(),abs(z[:,4]).max(),(b[:,5]<0).mean()]
def rack(ns=range(52,83),styles=(0,1,2),airway=1,**kw):
    todo=[(n,s,dict(airway=airway,**kw)) for s in styles for n in ns]
    with ThreadPoolExecutor(8) as pool:y=np.array(list(pool.map(case,todo)))
    print('Tract',kw,'err',np.percentile(abs(y[:,0]),[50,90,100]).round(1),'dB;Pm;PC;ac;flow;peak;closed',np.median(y[:,1:],0).round(3))
    success=(abs(y[:,0])<65)&(y[:,1]>-43)
    print('wrong resonance',[(k[0],k[1],round(x[0]),round(x[1])) for k,x,b in zip(todo,y,success) if not b][:22],sum(~success),flush=True)
    return y
def sustained(body='warm',name='test',seed=45363,**options):
    import etudes
    x=etudes.copper_song(vars(etudes)[body],**{'airway':1,**options})
    y,z=synth(x,seed,True)
    f=y.mean(1).astype(float)
    from grain import measure as inter
    a=inter(f)
    if name:sf.write('lab/cache/'+name+'.wav',y,fs,subtype='PCM_24')
    print(name,'peak',round(abs(y).max(),4),'RMS',round(a['db'],2),'Hz',round(a['hz'],1),'H',a['harm'][:6].round(1),'B',a['residual'].round(1))
    return f,z

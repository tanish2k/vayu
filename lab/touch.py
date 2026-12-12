"""Run the live musician in native tests. Hand-written score = no automatic touches."""
from holdout import *
lib.motion_run.argtypes=(c_void_p,c_int,c_void_p,c_void_p,c_uint32,c_void_p)
lib.motion_run.restype=None
feel=[dict(attack=135,release=671,tonguing=.228,shaping=.88),
      dict(attack=74,release=359,tonguing=.43,shaping=.7),
      dict(attack=46,release=231,tonguing=.83,shaping=.58)]
def action(x,notes,style,amp=1.,seed=45363,**over):
    events=np.full(len(x),-999,dtype=np.int32)
    for start,end,p in notes:
        events[round(start*1000)]=p
        if round(end*1000)<len(x):events[round(end*1000)]=0
    x=np.array(x,dtype=np.float64,order='C',copy=True)
    for k,v in {**feel[style],**over}.items():x[:,keys.index(k)]=v
    return live_render(x,events,seed)
def live_render(x,events,seed):
    x=np.ascontiguousarray(x,dtype=np.float64)
    events=np.ascontiguousarray(events,dtype=np.int32)
    assert x.shape==(len(events),len(keys))
    y=np.zeros((len(x)*48,2),np.float32)
    z=np.zeros((len(y),16),np.float32)
    lib.motion_run(x.ctypes.data,len(x),y.ctypes.data,z.ctypes.data,seed,events.ctypes.data)
    assert np.isfinite(y).all()
    return y,z
def example(st=1,seq=None,name='move',**over):
    if seq is None:
        seq=[(.12,1.57,58),(2.06,3.09,65),(3.09,3.58,67),(3.58,4.5,65),(4.5,5.93,62)]
    x=performance(seq,st,1.,motion=.59,air=.9,vibrato=.12,room=.38,gain=.14)
    y,z=action(x,seq,st,**over)
    end=int(fs*(seq[0][1]+.45))
    print(st,row(summary(y[:end].mean(1).astype(float),fs)),'peak',float(abs(y).max()),'L',float(z[-1,12]))
    sf.write('lab/cache/'+name+str(st)+'.wav',y,fs,subtype='PCM_24')
    return y,z
if __name__=='__main__':
    for i in range(3):example(i)
    if len(sys.argv)>1:run(int(sys.argv[1]),action,'build/live.json')
def annotate(x,events,seed=45363):
    lib.annotate.argtypes=[c_void_p,c_int,c_void_p,c_uint32,c_void_p]
    lib.annotate.restype=None
    x=np.ascontiguousarray(x,dtype=np.float64)
    assert x.shape[1]==len(keys)
    events=np.ascontiguousarray(events,dtype=np.int32)
    assert len(events)==len(x)
    out=np.empty_like(x)
    lib.annotate(x.ctypes.data,len(x),events.ctypes.data,seed,out.ctypes.data)
    return out

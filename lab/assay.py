"""Vary gestures from one identical initial state, after a silent preparation,
at the end of a note, or in a slur or separation of two pitches."""
from craft import *
from ctypes import c_void_p,c_int,c_double,CDLL
tape=CDLL('build/assay.dylib')
tape.assay.argtypes=[c_void_p,c_int,c_int,c_int,c_int,c_void_p,c_int,c_int,c_int,c_double,c_void_p,c_void_p,c_void_p]
tape.assay.restype=None
from touch import feel
blank=np.array(list(params.values()))
normal=dict(air=.935,motion=.61,vibrato=.082,distance=.914,room=.35,gain=.121)
def pose(n,s,index=0,prefix='p',**opts):
    z=load(n,s,prefix)[0][index]
    return {**posture(n,s),**dict(zip(names,z)),**normal,**feel[s],**opts}
def curve(p,rows,n,event,ms,seed=484,prior=-1,before=310,letgo=0,modify=None,sense=False):
    if modify is not None:
        modify=np.ascontiguousarray(modify,dtype=np.float64)
        assert modify.shape==(len(rows),8) and np.min(modify[:,1])>0
    t=np.arange(-46,ms,4)
    def capture(rows):
        pre=table([p])
        data=table(rows)
        out=np.zeros((len(rows),len(t),12),np.float32)
        sensor=np.zeros((len(rows),6))
        tape.assay(pre.ctypes.data,prior,before,letgo,seed,data.ctypes.data,len(data),
            event,ms,hz_of(n),out.ctypes.data,None if modify is None else modify.ctypes.data,sensor.ctypes.data)
        if not np.isfinite(out).all():raise ValueError('Nonfinite response')
        return (out.astype(float),sensor) if sense else out.astype(float)
    return t,capture(rows)
def start(n,s,change=({},),ms=None,before=61,seed=4746,posture=None,**opts):
    p={**(posture or pose(n,s)),**opts}
    dur=ms or int(p['attack']+p['leadIn']+162 if 'leadIn' in p else p['attack']+162)
    return curve({**p,'pressure':0.},[{**p,**q} for q in change],n,n,dur,seed,0,before)
def finish(n,s,change=({},),ms=None,before=311,seed=4746,posture=None,**opts):
    p={**(posture or pose(n,s)),**opts}
    return curve(p,[{**p,**q,'pressure':0.} for q in change],n,0,ms or int(p['release']+104),seed,-1,before)
def report(t,h,step=8):
    print(' ms   F(c)  Δmic Δbell Δcup  core   flow  mouth force gap  shut  brightness sim')
    for row in h:
        ref=np.mean(row[(t>-36)&(t<-8),1:4],axis=0)
        if ref[2]<30:ref=np.mean(row[-12:,1:4],axis=0)
        delta=row.copy();delta[:,1:4]-=ref
        for i in range(0,len(t),step):
            print('%4d %5.1f %5.1f %5.1f %5.1f %4.2f %5.3f %5d %5.2f %4.2f %4.2f %4d %.3f'%(t[i],*delta[i]))
if __name__=='__main__':report(*finish(58,0),step=11)

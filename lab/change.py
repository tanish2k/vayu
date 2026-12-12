from touch import *
from ctypes import c_double
control=CDLL('build/change.dylib')
control.transition.argtypes=(c_void_p,c_int,c_int,c_int,c_uint32,c_void_p,c_int,c_int,c_double,c_void_p)
control.transition.restype=None
def data(st,pitch,amp):
    c=recipe(pitch,st)
    a={**simparams(pitch),**c['settings'],**feel[st],'motion':.64,'vibrato':.069,'air':.9}
    a['pressure']*=amp
    a['hz']*=1.+c['flex']*(amp-1.)
    return a
def movement(st,pitch,n,effort,delay,time,seed,slurring=None):
    a=data(st,pitch,effort);b=data(st,n,effort)
    start=np.array([a[k] for k in keys],dtype=np.float64)
    repeat=len(slurring) if slurring is not None else 1
    final=np.tile(np.array([b[k] for k in keys],dtype=np.float64),(repeat,1))
    if slurring is not None:final[:,keys.index('slurring')]=slurring
    out=np.empty((repeat,7))
    control.transition(start.ctypes.data,pitch,time,delay,seed,final.ctypes.data,repeat,n,hz_of(n),out.ctypes.data)
    return out
def examine(args):
    st,p,n,setting=args
    base=movement(st,p,n,*setting)
    return [st,p,n,*setting,*np.round(base[0],4).tolist()]
def check(z):
    return (np.abs(z[...,3])>41)|(z[...,4]<.051)|(z[...,5]<29)
def run():
    allpairs=[(st,p,n) for st in range(3) for p in range(52,83) for n in range(max(52,p-12),min(83,p+13)) if n!=p]
    ms=[(1.,0,284,6829),(.924,23,361,517),(1.074,69,402,89),(.973,110,245,4721)]
    dest=Path('build/intervals.json')
    rows=[]
    with ThreadPoolExecutor(8) as pool:
        for setting in ms:
            results=list(pool.map(examine,[(*v,setting) for v in allpairs]))
            z=np.array(results)
            problems=[r for r,flag in zip(results,check(z[:,7:])) if flag]
            print(setting,len(results),len(problems),'at',[(r[0],r[1],r[2],round(r[10])) for r in problems[:21]],flush=True)
            rows.extend(results)
            dest.write_text(json.dumps(rows))
if __name__=='__main__':run()

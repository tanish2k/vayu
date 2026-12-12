"""Find a gentle initial equilibrium that still starts the intended note.
Test pressure, phase, spectral coherence and displacements, with several
speeds of attack. Output only preparation and motor parameters."""
from touch import *
from ctypes import c_double
scan=CDLL('build/launch.dylib')
scan.onset.argtypes=[c_void_p,c_double,c_void_p,c_int,c_int,c_void_p,c_int]
scan.onset.restype=None
fields=keys[keys.index('beginP'):keys.index('beginLean')+1]
initial=np.array([.459,-.11,.075,-.019,-.036,0.,.067])
bounds=np.array([[.124,-.37,-.19,-.163,-.452,-.191,-.64],[1.04,.331,.321,.172,.42,.214,.67]])
width=np.array([.175,.142,.102,.058,.18,.079,.213])
dur=[135,74,46]
def watch(n,st,x,ms=None,effort=1.,motion=0.,seed=9471):
    ms=ms or dur[st]
    data={**simparams(n),**recipe(n,st)['settings'],**feel[st],'attack':ms,'air':.79,'motion':motion}
    data['pressure']*=effort
    data['hz']*=1+recipe(n,st)['flex']*(effort-1.)
    p=np.array([data[k] for k in keys],dtype=np.float64)
    z=np.ascontiguousarray(x,dtype=np.float64).reshape(-1,len(fields))
    out=np.zeros((len(z),(ms+112)//4,4))
    scan.onset(p.ctypes.data,hz_of(n),z.ctypes.data,len(z),ms,out.ctypes.data,seed)
    w=(np.arange(out.shape[1])*4+10)
    return w,out
def report(n,st,x=initial,**kw):
    w,y=watch(n,st,x,**kw)
    for row in y:
        e,p,b,h=row.T
        p-=p[-9:].mean()
        print(n,st,' '.join('%d: %d/%+d/%.1f'%(t,round(a),round(c),r) for t,a,c,r in zip(w[:41:2],p[:41:2],e[:41:2],h[:41:2]) if a>-44))
def judge(n,st,x,w,y,ms):
    assert np.isfinite(y).all()
    # In a quick attack most of the gesture can take less time than the
    # growth from a random seed. Keep a fixed round-trip allowance.
    start=17+max(0,64-n)*.35
    ta=np.maximum(0.,(w-start)/ms)
    fast=.14*st
    ref=np.interp(ta,[0,.084,.175,.29,.42,.54,.68,.90,1.18,1.44],
                     [-41,-34,-23,-14,-9,-6,-3.9,-2.,-.3,0.])
    pitch=y[:,:,0];signal=y[:,:,1];cup=y[:,:,2];coh=y[:,:,3]
    end=signal[:,-11:].mean(1)
    a=signal-end[:,None]
    rel=cup-cup[:,-11:].mean(1,keepdims=True)
    active=np.clip((np.minimum(a,rel)+24)/16,0.,1.)
    wish=-(1.-np.clip(ta,0,1))**1.45*[31.,14.,6.][st]
    pitcherr=np.maximum(abs(pitch-wish)-np.clip(-a,0,24)*1.14,0)
    loss=np.minimum(pitcherr,267.)*active
    tune=np.mean(loss,axis=1)
    chirp=loss.max(1)
    grow=np.minimum(abs(np.maximum(a,-37)-ref),45)
    lev=grow@np.interp(ta,[0,.08,.19,.32,.50,.8,1.1,1.4,1.9],[0,.22,.35,.84,1.55,1.54,1.,.87,.32])/len(w)
    weak=np.maximum(-26.-end,0.)
    miss=np.maximum(0.,.39-coh[:,-11:].mean(1))
    variance=np.maximum(0.,np.std(signal[:,-11:],axis=1)-.7)
    incoherent=np.maximum(0.,.24-coh)*np.clip((a+20)/20,0.,1.)
    early=np.sum((a<-21)&(ta<1.2),1)*4
    wait=np.maximum(0.,early-start-ms*.22)
    breath=np.maximum(0.,-np.diff(np.maximum(-31.,a),axis=1)-.32)
    drop=breath.max(1)
    accent=np.maximum(0.,a.max(1)-.9)
    target=initial.copy();target[0]+=.136*st;target[1]+=.075*st
    variation=np.mean(((x-target)/width)**2,axis=1)
    return (1.1*lev+.112*tune+.033*chirp+weak*1.3+miss*62+variance*2.4
            +incoherent.max(1)*13.+.054*wait+.69*drop+.40*accent+.144*variation)
def optimize(n,st,batch=68,iters=7):
    g=np.random.default_rng(87961+st*939+n*133)
    def sim(z,ms=dur[st],a=1.,m=.23,seed=755):
        w,y=watch(n,st,z,ms,a,m,seed)
        return judge(n,st,z,w,y,ms)
    def noise(k):return g.normal(size=(k,len(initial)))
    center=initial.copy()
    center[0]+=.165+.117*st;center[1]+=.078+.042*st
    center[2]-=.054;center[3]+=.034;center[4]+=.122
    x=np.clip(center+noise(batch)*width,*bounds)
    x[0]=initial;x[1]=center
    bank=[]
    for j in range(iters):
        cost=sim(x)
        if j==0:first=cost[0]
        bank.extend(list(zip(cost,x)))
        bank=sorted(bank,key=lambda a:a[0])[:max(16,batch//3)]
        z=np.array([a[1] for a in bank])
        parents=z[(g.random((3,batch))**1.47*len(z)).astype(int)]
        q=1.-j/(iters-1.)
        x=parents[0]+(parents[1]-parents[2])*g.uniform(.02,.68,(batch,1))
        x=np.clip(x+noise(batch)*width*(.099+.64*q*q),*bounds)
    z=np.array([a[1] for a in bank])
    obs=[np.array([a[0] for a in bank])]
    for ms,a,m,seed in [(dur[st],1.,.65,31),(round(dur[st]*.88),1.072,.51,23),(round(dur[st]*1.1),.934,.54,4811),(min(311,dur[st]*2),1.,.42,1001)]:
        obs.append(sim(z,ms,a,m,seed))
    cost=np.array(obs)
    result=np.array([.38,.22,.14,.16,.1])@cost+.18*cost.max(0)
    j=result.argmin()
    print('%d.%d  %.2f -> %.2f (%.2f)'%(n,st,first,result[j],cost[0,j]),flush=True)
    return n,st,dict(zip(fields,z[j].round(6)))
def run(path,seq):
    output=[]
    with ThreadPoolExecutor(8) as pool:
        for res in pool.map(lambda ns:optimize(*ns),seq):
            output.append(res)
            Path(path).write_text(json.dumps(output,indent=1))
    return output
def install(path):
    entries=json.loads(Path(path).read_text())
    assert len(entries)==93 and len({(n,s) for n,s,_ in entries})==93
    for n,st,values in entries:
        assert list(values)==fields and np.isfinite(list(values.values())).all()
        recipe(n,st)['settings'].update({**values,'voiceOn':1.})
    for st in range(3):
        Path(f'data/keymap{st}.json').write_text(json.dumps(table(st),indent=1))
if __name__=='__main__':
    if 'full' in sys.argv:run('lab/cache/attack.json',[(n,s) for s in range(3) for n in range(52,83)])
    else:
        out=run('lab/cache/attack-test.json',[(n,0) for n in [52,55,58,65,67,70,77,82]])
        for n,st,v in out:report(n,st,list(v.values()))

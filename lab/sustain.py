"""Fit release muscle movements from observed pressure and phase in simulation."""
from touch import *
from ctypes import c_double
tail=CDLL('build/bow.dylib')
tail.evaluate_end.argtypes=(c_void_p,c_double,c_void_p,c_int,c_int,c_void_p)
tail.evaluate_end.restype=None
fields=keys[keys.index('taper'):keys.index('endQ')+1]
nominal=np.array([.68,.045,.039,-.074,-.075,.061,.085,.044])
bounds=np.array([[-.8,-.19,-.22,-.44,-.42,-.21,-.67,-.485],[.998,.22,.233,.214,.282,.29,.788,.495]])
width=np.array([.41,.055,.086,.117,.159,.099,.245,.216])
def watch(n,st,x,ms=280,effort=1.,motion=0.):
    data={**simparams(n),**recipe(n,st)['settings'],**feel[st],'release':ms,'air':.49,'motion':motion}
    data['pressure']*=effort
    data['hz']*=1+recipe(n,st)['flex']*(effort-1.)
    p=np.array([data[k] for k in keys],dtype=np.float64)
    z=np.ascontiguousarray(x,dtype=np.float64).reshape(-1,len(fields))
    out=np.zeros((len(z),(ms+100)//12+3,3))
    tail.evaluate_end(p.ctypes.data,hz_of(n),z.ctypes.data,len(z),ms,out.ctypes.data)
    w=(np.arange(out.shape[1])-3)*.012/(ms*.001)
    return w,out
def judge(z,w,y):
    e=np.minimum(abs(y[:,:,0]-np.clip(w,0,1)*6),250)
    a=y[:,:,1];h=y[:,:,2]
    assert np.isfinite(y).all()
    t=np.clip(w,0,1.1)
    ref=np.interp(t,[0,.18,.38,.56,.66,.78,.9,1.06],[0,-.75,-2.6,-6.,-10.5,-20.,-36.,-59.])
    # Price deviations in pitch most where the note is audible. Include
    # an independent envelope penalty so an early stop cannot win.
    active=np.clip((np.minimum(h,a)+28)/18,0.,1.)*(w>.06)
    tonal=(e*active).sum(1)/np.maximum(1,active.sum(1))
    chirp=np.max(e*active,axis=1)
    level=np.maximum(-53.,np.minimum(a,9.))
    error=np.abs(level-np.maximum(-53.,ref))
    envelope=np.mean(error*np.where(t<.8,1.24,.3),axis=1)
    bump=np.max(np.diff(level,axis=1)*np.clip((level[:,1:]+35)/20,.2,1),axis=1)
    departure=np.mean(((z-nominal)/width)**2,axis=1)
    return tonal*.49+chirp*.10+envelope*1.22+np.maximum(0.,bump-1.)*.82+departure*.46
def optimize(n,st,batch=68,iters=4):
    rng=np.random.default_rng(174626+st*575+n)
    def G():return rng.normal(size=(batch,len(width)))
    z=np.clip(nominal+G()*width,bounds[0],bounds[1])
    z[0]=nominal;z[1]=np.zeros(len(width))
    bank=[]
    for it in range(iters):
        w,y=watch(n,st,z,242)
        score=judge(z,w,y)
        if not it:start=score[0]
        bank.extend(zip(score,z))
        bank=sorted(bank,key=lambda q:q[0])[:max(12,batch//4)]
        parents=np.array([v[1] for v in bank])
        z=parents[(rng.random(batch)**1.47*len(parents)).astype(int)]
        z=np.clip(z+G()*width*(.061+.52*(1.-(it+1)/iters)),bounds[0],bounds[1])
    z=np.array([v[1] for v in bank])
    cost=np.array([v[0] for v in bank])*.7
    for dur,amp in [(125,1.),(371,1.038),(295,.956)]:
        w,y=watch(n,st,z,dur,amp,.37)
        cost+=judge(z,w,y)*(.16 if dur==125 else .235)
    opt=cost.argmin()
    b=z[opt]
    print('n%02d s%d: %.1f -> %.1f  '%(n,st,start,cost[opt]/1.33),np.round(b,3),flush=True)
    return dict(zip(fields,np.round(b,6)))
def assess(n,st,z,dur=380):
    w,a=watch(n,st,z,dur);e=a[0]
    print(n,st,' '.join('%+d/%d'%(round(v[0]),round(v[1])) for u,v in zip(w[::2],e[::2]) if v[1]>-29))
def run_batch(notes,styles,batch,iters,save):
    todo=[(n,st) for n in notes for st in styles]
    with ThreadPoolExecutor(8) as ex:opts=list(ex.map(lambda ns:optimize(*ns,batch,iters),todo))
    for (n,st),z in zip(todo,opts):assess(n,st,list(z.values()))
    Path(save).write_text(json.dumps([(n,st,z) for (n,st),z in zip(todo,opts)],indent=1))
if __name__=='__main__':
    if 'full' in sys.argv:run_batch(range(52,83),range(3),84,5,'lab/cache/tails.json')
    else:run_batch([58,60,65,68,70,77,80,82],[0],62,4,'lab/cache/trial-tails.json')

def install(source):
    rows=json.load(open(source))
    assert len(rows)==93 and len({(n,s) for n,s,_ in rows})==93
    for n,s,z in rows:
        assert np.isfinite(list(z.values())).all() and list(z)==fields
        recipe(n,s)['settings'].update(z)
    for s in range(3):
        Path(f'data/keymap{s}.json').write_text(json.dumps(table(s),indent=1))

from session import *
from concurrent.futures import ThreadPoolExecutor
from scipy.stats.qmc import Sobol
import sys,json
so=CDLL('build/limits.dylib')
so.endurance.argtypes=(c_void_p,c_int,c_void_p)
so.endurance.restype=c_int
def trials(k,seed=23,mode='normal'):
    panel=re.findall(r'PARAM\((\w+),\s*[^,]+,\s*([^,]+),\s*([^,]+),',Path('lib/Controls.def').read_text())
    x=np.tile(list(params.values()),(2**k,1))
    active='pressure hz gap lean width thick quality weight asym depth mouth tongue arch stretch pivot contact glottis loss warp length radius cup throat neck motion air wallMass shear eddy intake corner tonguePlace tractLength axialMass roll wet recruit channelArea contraction'.split()
    w=Sobol(len(active),scramble=True,seed=seed).random_base2(k)
    for j,key in enumerate(active):
        i=list(params).index(key)
        name,a,b=panel[i];assert key==name
        t=w[:,j]
        if mode=='edges':t=np.clip((t-.48)*25.,0.,1.)
        if mode=='low': 
            if key in ('hz','weight','stretch','recruit','axialMass','roll'):t=t**3
            if key in ('width','pressure','depth','quality','pivot','channelArea'):t=1.-t**3
        x[:,i]=float(a)+t*(float(b)-float(a))
    x[:,list(params).index('airway')]=1
    x[:,list(params).index('tissue')]=1
    return x
def check(k=10,tag='limits',mode='normal',seed=23,ms=317):
    x=trials(k,seed,mode)
    def one(y):
        h=np.zeros(16)
        err=so.endurance(y.ctypes.data,ms,h.ctypes.data)
        return np.r_[err,h]
    with ThreadPoolExecutor(7) as pool:rows=np.array(list(pool.map(one,x)))
    valid=rows[:,0]==0
    np.savez('build/'+tag,x=x,rows=rows)
    print('failed',np.sum(~valid),'of',len(x))
    print('cup mouth gap x1 x2 y1 y2 L/s m/s vy1 vy2 raw breath peak inlet L')
    if valid.any():print(np.percentile(rows[valid,1:],[50,99,100],axis=0).round(2))
    if (~valid).any():print('faults',rows[~valid][:3].round(2))
    return x,rows
if __name__=='__main__':check(int(sys.argv[1]),*sys.argv[2:])
def compare(start='start',after='spring'):
    out={}
    for mode in ['normal','low','edges']:
        a,b=[np.load('build/'+k+'-'+mode+'.npz') for k in (start,after)]
        assert np.array_equal(a['x'],b['x'])
        rows=b['rows']
        out[mode]=dict(n=len(rows),faults_before=int((a['rows'][:,0]>0).sum()),faults=int((rows[:,0]>0).sum()),
                     max_gap_mm=round(float(rows[:,3].max()),4),
                     max_forward_mm=round(float(rows[:,4:6].max()),4),
                     max_cup_pa=round(float(rows[:,1].max()),1),
                     max_jet_ms=round(float(rows[:,9].max()),2))
    print(out)
    Path('docs/results/motion.json').write_text(json.dumps(out,indent=2)+'\n')

from reed import *
from measure import load
def measure(k):
    n,opt=k
    y,z=blow(.48,**{**finger(n,basic),**opt})
    a=y[-5400:].mean(1).astype(float)
    m=list(analyze(a,fs,duration=.1))
    if not m:return np.zeros(12)
    p=m[0]
    return np.array([p['f'],cents(n,p['f']),p['rms'],p['centroid']/concert(n),p['band'],z[-5400:,4].std(),*p['h'][:6]])
def table(ns,triples,k='pressure',verbose=False,**opts):
    arg=[(n,{**opts,**u[1]}) for u in triples for n in ns]
    with ThreadPoolExecutor(8) as pool:x=np.array(list(pool.map(measure,arg))).reshape(len(triples),len(ns),-1)
    print(' '*9+''.join('%15d'%n for n in ns))
    for (label,u),data in zip(triples,x):
        def show(row):
            f,err,rms,centre,band,pc,_,h2,h3,*_=row
            if not f or pc<200 or rms<-40:return '   –'
            if abs(err)>300:return '@%.0f'%f
            return '%+d %d/%d/%d'%(round(err),-round(h2),-round(h3),-round(band))
        print('%9s'%label+''.join('%15s'%show(row) for row in data))
        if verbose:
            for row in data:print(row.round(1))
    return x
if __name__=='__main__':
    ns=[50,58,63,68,69,73,75,79,81]
    table(ns,[(p,dict(pressure=p)) for p in range(2400,6700,500)])
    table(ns,[('j%.2f'%b,dict(jaw=b,pressure=p)) for b,p in [(.23,4000),(.48,3100),(.52,4200),(.65,4400),(.32,5200),(.22,6100)]])
    table(ns,[(k[:3]+str(v),{k:v}) for k,a in dict(caneK=[8.,14.,17],caneArea=[60,100,250],caneHz=[1800,2950,3700],quality=[1.4,4.,6],thick=[.7,1.6],throat=[3.,4.9],tongue=[.2,.86],width=[7,16],shedding=[0,.23,1.6],vent0=[1.,1.8,2.1],at0=[13.,16,22,24]).items() for v in a],pressure=4440)

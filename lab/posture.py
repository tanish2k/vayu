"""Find families of viable gestures. Move locally on each manifold."""
from surface import *
from scipy.spatial.distance import cdist
def save(file,group,m):
    np.savez('build/'+file+'.npz',cfg=np.arange(len(group)),rows=m,poses=json.dumps(group))
def keep(group,m,take=12,radius=1.05,criterion=merit,**kw):
    cost=criterion(m,**kw)
    order=np.argsort(cost)
    v=np.array([[group[j][k] for k in axes] for j in order])
    v/=np.diff(np.array(list(axes.values())),axis=1).T
    chosen=[]
    for i,j in enumerate(order):
        if not chosen or cdist([v[i]],v[chosen]).min()>radius:
            chosen.append(i)
        if len(chosen)==take:break
    ids=order[chosen]
    return [group[i] for i in ids],m[ids]
def evolve(source,dest,ngen=21,lines=13,size=37,rand=610,criterion=merit,**kw):
    rng=np.random.default_rng(rand)
    a,m=keep(*unpack(source),take=lines,criterion=criterion,**kw)
    lo,hi=np.array(list(axes.values())).T
    s=hi-lo
    start=perf_counter()
    def numbers(p):return np.array([p[k] for k in axes])
    def make(p,v):
        return {**p,**dict(zip(axes,np.round(np.clip(v,lo,hi),6)))}
    stock=[[p] for p in a]
    histories=[]
    with ThreadPoolExecutor(8) as pool:
        for n in range(ngen):
            pool_in=[]
            sigma=.074*(.19**(n/max(1,ngen-1)))
            for i,v in enumerate(stock):
                trials=[]
                for j in range(size):
                    base=v[rng.integers(len(v))] if j%4==0 else a[i]
                    x=numbers(base);drift=(numbers(v[0])-numbers(v[-1]))*.35*rng.random()
                    choice=rng.random(len(x))<rng.choice([.175,.42,.79,1.])
                    step=rng.normal(size=len(x))*s*sigma*np.exp(rng.normal()*.65)
                    if j%6==0:
                        # A small slide adjustment is a legitimate way to
                        # compensate for the new playing frequency.
                        step[0]=x[0]*(.41*m[i,0]+.59*m[i,31]-kw.get('center',235.))/235.+rng.normal()
                        choice[0]=True
                    trials.append(make(base,x+choice*(step+drift)))
                pool_in.extend(trials)
            out=list(pool.map(test,pool_in))
            for i in range(len(stock)):
                r=range(i*size,i*size+size)
                keepers=[u for u in r if out[u] is not None]
                if not keepers:continue
                v=[a[i]]+[pool_in[j] for j in keepers]
                met=np.vstack([m[i]]+[out[j] for j in keepers])
                order=np.argsort(criterion(met,**kw))
                m[i]=met[order[0]];a[i]=v[order[0]]
                stock[i]=[v[j] for j in order[:5]]
            sc=criterion(m,**kw)
            histories.append(sc.copy())
            print(n, round(perf_counter()-start,2),np.round(np.sort(sc)[:7],2),flush=True)
            save(dest,a,m)
    np.save('build/'+dest+'-merit.npy',histories)
    return a,m
if __name__=='__main__':
    args=[int(t) for t in sys.argv[3:]]
    describe(*evolve(sys.argv[1],sys.argv[2],*args))

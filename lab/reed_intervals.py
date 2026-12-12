"""Use the two-register instrument with interval leaps, scale passages
and slurs. The validation score has no pitch or amplitude information."""
from willow import *
import sys
def scores(seed,groups=52,d=402):
    gen=np.random.default_rng(seed)
    notes=np.arange(50,83)
    phrases=[]
    for st in range(3):
        for flip in [1,-1]:
            for j in range(0,32,8):phrases.append((st,notes[::flip][j:j+9],1.,seed,d))
        for g in range(groups):
            ns=np.clip(gen.integers(50,83)+np.r_[0,gen.choice([-19,-12,-7,-5,-3,-1,1,2,3,5,7,12,19],8)].cumsum(),50,82)
            if g%2==1:ns=gen.choice(notes,9,replace=False)
            else:
                for i in range(1,len(ns)):
                    if ns[i-1]==ns[i]:ns[i]=gen.choice(notes)
            phrases.append((st,ns,gen.uniform(.927,1.09),int(gen.integers(10000,202600)),d))
    return phrases
def experiment(job):
    s,ns,a,seed,d=job
    y,z=play_seq(ns,s,a,seed,dur=d/1000,tail=0)
    r=[]
    for i,n in enumerate(ns):
        end=(i+1)*d*48
        first=0 if not i else ns[i-1]
        def take(k,l):
            p=y[end-k*48:end-l*48].mean(1).astype(float)
            return cents(n,pitch(*spectrum(p,fs))),db(p.std())
        pause=max(0,d-213)
        e,_=take(d-76,pause)
        f,p=take(135,1)
        r.append([s,first,n,a,seed,e,f,p])
    return r
def check(seed=539131,groups=40,d=407,path='build/reed-slurs.csv'):
    series=scores(seed,groups,d)
    with ThreadPoolExecutor(8) as pool:r=np.vstack(list(pool.map(experiment,series)))
    np.savetxt(path,r,fmt='%d,%d,%d,%.5f,%d,%.2f,%.2f,%.1f')
    for s in range(3):
        a=r[r[:,0]==s];err=np.abs(a[:,6])
        print(s,len(a),'late error',np.percentile(err,[50,95,99,100]).round(1),'early',np.sum(abs(a[:,5])>35),'late',np.sum(err>35),'quiet',sum(a[:,7]<-52))
        print(a[(err>35)|(a[:,7]<-52)][:10].round(2))
    return r
if __name__=='__main__':check(*[int(x) for x in sys.argv[1:]])

"""Exercise the live instrument as a musician. Includes slurs, repeated attacks
and interruptions anywhere in a release. All measurements are after the fact."""
from concert import *
from measure import db as level
from challenge import generate as old_random
def example(n=58,s=1,at=.081,length=.43):
    return [(at,at+length,n,s)]
def write(notes,effort=1.,tail=.835,initial=None,**kw):
    ms=round((notes[-1][1]+tail)*1000)
    x=np.empty((ms,len(keys)),np.float64)
    e=np.full(ms,-999,np.int32)
    for i,item in enumerate(notes):
        t,u,n,s=item[:4]
        style=item[4] if len(item)>4 else effort
        a,b=round(t*1e3),round(u*1e3)
        finish=round(notes[i+1][0]*1e3) if i+1<len(notes) else ms
        v=curve(n,s,style,**kw)
        if not i:
            x[:a]=initial if initial is not None else v
            x[:a,0]=0.
        x[a:finish]=v
        x[b:finish,0]=0.
        e[a]=n
        if b<ms:e[b]=0
    return x,e
def session(notes,seed=92203,**kw):
    return live_render(*write(notes,**kw),seed)
def generate(i,s,seed,fixed=True):
    g=np.random.default_rng(np.random.SeedSequence([seed,i,s]))
    n=int(g.integers(52,83));t=.094
    notes=[]
    for j in range(10):
        span=int(g.choice([-12,-10,-7,-5,-4,-3,-2,-1,0,1,2,3,5,7,9,12]))
        n=n+span if 52<=n+span<=82 else n-span
        length=g.integers(286,519)*.001
        notes.append((t,t+length,n,s if fixed else np.clip(s+g.normal()*.611,0.,2.)))
        t+=length+g.choice([0,0,0,0,.020,.051,.089,.107,.174,.26,.37,.705])
    v=int(g.integers(1,2**31-1))
    return notes,v,g
def assess(i,s,seed=56291,fixed=True,**kw):
    notes,v,g=generate(i,s,seed,fixed)
    opt=dict(effort=g.uniform(.952,1.047),motion=g.uniform(.331,.557),air=g.uniform(.78,1.11),
        vibrato=g.uniform(.013,.077),tail=.071)
    y,z=session(notes,v,**{**opt,**kw})
    out=[]
    for j,item in enumerate(notes):
        t,u,n,d=item[:4]
        a,b=round(t*fs),round(u*fs)
        x=z[a:b,0];f=hz_of(n)
        def pitch(x):
            r=hz(x)
            return round(float(1200.*np.log2(r/f)),3) if r else 4800.
        early=pitch(x[round(.076*fs):round(.169*fs)])
        mid=pitch(x[round(.129*fs):round(.224*fs)])
        late=pitch(x[-round(.122*fs):])
        last=notes[j-1] if j else [0.,0.,n,d]
        out.append([i,s,j,n,round(d,3),last[2],round(last[3],3),round((t-last[1])*1e3) if j else -1,
            round((u-t)*1e3),early,mid,late,round(float(level(x.std())),2),round(z[b-1,12].item(),2),
            round(float(z[a,2])),round(float(z[a-271:a,4].std())),round(opt['effort'],3)])
    return out
def details(a,show=0):
    for s in range(3):
        v=a[a[:,1]==s]
        for j,k in enumerate(['early','mid','late']):
            b=abs(v[:,9+j])
            print(s,k,len(b),'>35',np.count_nonzero(b>35),'>80',np.count_nonzero(b>80),np.percentile(b,[50,90,99,100]).round(1),flush=True)
    if show:
        v=a[abs(a[:,11])>35]
        for r in v[:show]:print(' '.join(map(str,r)))
def trials(n=42,seed=56291,path='runs',fixed=True,workers=6,**kw):
    rows=[]
    with ThreadPoolExecutor(workers) as pool:
        def call(item):return assess(*item,seed,fixed,**kw)
        for v in pool.map(call,[(i,s) for i in range(n) for s in range(3)]):
            rows.extend(v)
            if len(rows)%300==0:
                print('observed',len(rows),flush=True)
                np.save('build/'+path+'.npy',rows)
    np.save('build/'+path+'.npy',rows)
    details(np.array(rows),21)
if __name__=='__main__':trials(*(map(int,sys.argv[1:])))

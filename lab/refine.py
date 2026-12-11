"""Select alternative embouchures for notes susceptible to wrong-register entries."""
from robust import *
from choose import rate
def candidate(n,st,z,adj):
    return {'note':n,'settings':{**{k:round(float(v),6) for k,v in named(z).items()},**fingering(n)},
        'flex':round(float(adj),6)}
def challenge(n,st,z,corr):
    ref=hz_of(n)
    d=candidate(n,st,z,corr)
    errors=[]
    for k,gap,amp in [(0,0,1),(-3,0,1),(3,0,1),(-7,0,1),(-1,0,1),(1,0,1),(-1,.015,1),(0,0,.84),(0,0,1.16),(-1,0,.9),(1,0,1.08),(7,0,1)]:
        if not 52<=n+k<=82:continue
        b=.21+gap if k else 0.
        t=round(1000*b)
        notes=[(b,b+.33,n)]
        if k:notes=[(0,.21,n+k)]+notes
        s=performance(notes,st,amp)[:t+330]
        for p,v in d['settings'].items():
            s[t:,keys.index(p)]=v*(amp if p=='pressure' else (1+corr*(amp-1)) if p=='hz' else 1)
        y,o=synth(s,1031+n,True)
        a=o[-6900:,0].astype(float)
        f=pitch(abs(np.fft.rfft(a*np.hanning(len(a)),16384)),48000/16384)
        c=abs(1200*np.log2(max(1,f)/ref))
        errors.append(min(c,350) if a.std()>.004 else 350)
        if errors[-1]>80 and len(errors)<3:break
    return max(errors),np.median(errors)
def improve(st,n):
    z,o,cost,norm,adj,cc=rate(n,st,'grid')
    vals=[]
    for j in np.argsort(cost)[:16]:
        if abs(cc[0,j])>13:continue
        mx,med=challenge(n,st,z[j],adj[j])
        vals.append((mx*.085+med*.17+cost[j],mx,med,j))
    if not vals:return
    cost,mx,med,j=min(vals)
    print(n,st,round(mx,1),round(med,1),round(cc[0,j],1),flush=True)
    item=candidate(n,st,z[j],adj[j])
    item.update(err=round(float(cc[0,j]),3),rms=round(float(o[j,1]),5),delay=int(o[j,5]))
    return item
if __name__=='__main__':
    obs=json.load(open('lab/cache/initial_tests.json'))
    bad=sorted({(st,n) for st,n,k,d,v,c,a in obs if abs(c)>25 or a<-40})
    with ThreadPoolExecutor(8) as p: res=list(p.map(lambda arg:improve(*arg),bad))
    for (st,n),item in zip(bad,res):
        if item:table(st)[n-52]=item
    for st in set(k[0] for k in bad):
        Path(f'data/keymap{st}.json').write_text(json.dumps(table(st),indent=1))
    o=trials()
    json.dump(o,open('lab/cache/after_tests.json','w'))

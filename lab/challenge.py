"""Phrases that include rests during the release, repetitions and slurs."""
from touch import *
def generate(index,style,run):
    g=np.random.default_rng(np.random.SeedSequence([run,index,style]))
    n=int(g.integers(52,83));t=.173
    notes=[]
    for j in range(9):
        interval=int(g.choice([-12,-10,-7,-5,-4,-3,-2,-1,0,1,2,3,5,7,9,12]))
        n=n+interval if 52<=n+interval<=82 else n-interval
        dur=int(g.integers(278,584))*.001
        notes.append((t,t+dur,n))
        t+=dur+g.choice([0,0,0,.027,.079,.107,.158,.234,.318,.6,.9])
    seed=int(g.integers(1,2**31))
    energy=g.uniform(.916,1.076)
    x=performance(notes,style,energy,motion=g.uniform(.41,.87),air=g.uniform(.59,1.15),
                room=.39,vibrato=g.uniform(.007,.133),gain=.145)
    return notes,seed,energy,x
def phrase(group):
    index,st,run=group
    notes,seed,energy,x=generate(*group)
    y,z=action(x,notes,st,energy,seed=seed)
    out=[]
    for j,(t,end,n) in enumerate(notes):
        a,b=round(t*fs),round(end*fs);f=hz_of(n)
        prev=notes[j-1] if j else (0,0,n)
        actual=z[a:b,0];audio=y[a:b].mean(1).astype(float)
        def measure(x):
            h=hz(x)
            return round(1200*np.log2(h/f),2) if h else 4800.
        early=measure(actual[int(.074*fs):int(.171*fs)])
        late=measure(actual[-int(.137*fs):])
        out.append([index,st,j,prev[2],n,round((t-prev[1])*1000),round(energy,4),early,late,
            round(float(db(actual.std())),2),round(float(z[b,12]),3),round(float(z[a,2])),round(float(z[a-200:a,4].std())),round(float(db(audio.std())),2)])
    return out
def trials(run=149,n=56):
    with ThreadPoolExecutor(8) as ex:
        rows=[v for seq in ex.map(phrase,[(i,s,run) for i in range(n) for s in range(3)]) for v in seq]
    Path(f'build/phrasing-{run}.json').write_text(json.dumps(rows))
    for s in range(3):
        data=np.array([r for r in rows if r[1]==s])
        for i,name in [(7,'early'),(8,'settled')]:
            e=abs(data[:,i])
            print(name,s,len(data),'miss >35c',int(sum(e>35)),'>80c',int(sum(e>80)),'p50,90,99,max',np.percentile(e,[50,90,99,100]).round(2),flush=True)
    misses=[x for x in rows if abs(x[8])>35]
    if misses: print('index style event prev note rest gain early late dB L Pa cupSD heard')
    for x in misses[:32]:print(*x)
    return rows
if __name__=='__main__':trials(*map(int,sys.argv[1:]))

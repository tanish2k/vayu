"""Unrehearsed sequences to complement the fixed 789 calibration checks.

This set draws independent note starts and a wide range of intervals. The
observer sees only radiated pressure. The intended pitch is used for the
error calculation after estimation. Report late and missed notes separately.
"""
from play import *
from measure import db,pitch,spectrum
def hz(y):
    x=np.asarray(y,dtype=float)
    if np.std(x)<.004:return 0.
    return pitch(*spectrum(x,fs))
def random_phrase(args):
    ix,st,src=args
    g=np.random.default_rng(1803+ix*1391+st*3)
    n=int(g.integers(52,83));t=.15
    notes=[]
    for j in range(12):
        options=np.arange(52,83)
        options=options[(np.abs(options-n)<=12)&(n!=options)]
        n=int(g.choice(options))
        dur=int(g.integers(258,526))*.001
        notes.append((t,t+dur,n))
        t+=dur+g.choice([.0,.0,.0,.018,.072,.21])
    energy=g.uniform(.92,1.09)
    x=performance(notes,st,energy,motion=g.uniform(.44,.83),air=g.uniform(.72,1.13),room=.39,vibrato=g.uniform(.018,.128),gain=.145)
    if src is None:y,z=synth(x,int(g.integers(1,3000000)),diag=True)
    else:y,z=src(x,notes,st,energy)
    output=[]
    for j,(a,b,n) in enumerate(notes):
        offset=lambda s:round(fs*s)
        pre=notes[j-1] if j else (0,0,n)
        dest=hz_of(n)
        y0=z[offset(a):offset(b),0]
        f1=hz(y0[round(.073*fs):round(.172*fs)])
        f2=hz(y0[-round(.121*fs):])
        def error(f):return round(1200*np.log2(f/dest),2) if f else 4800.
        output.append([ix,j,st,pre[2],n,round((a-pre[1])*1000),round(energy,3),error(f1),error(f2),
            round(float(db(y0.std())),2),float(z[offset(b),12])])
    return output
def run(count=40,source=None,path='build/holdout.json'):
    args=[(i,st,source) for st in (0,1,2) for i in range(count)]
    with ThreadPoolExecutor(8) as ex:
        results=[row for group in ex.map(random_phrase,args) for row in group]
    Path(path).write_text(json.dumps(results))
    z=np.array(results)
    for i in range(3):
        data=z[z[:,2]==i]
        early=abs(data[:,7]); late=abs(data[:,8])
        print('style',i,len(data),'early >35c',int((early>35).sum()),'late >35c',int((late>35).sum()),'>80c',int((late>80).sum()),'error',np.round(np.percentile(late,[50,90,99,100]),1))
    bad=z[abs(z[:,8])>35]
    for a in bad[:14]:print('phrase %d.%d style %d  %d -> %d  %dms %.2f  %.1f %.1f  %.1fdB %.2fL'%tuple(a))
    return z
if __name__=='__main__':run(int(sys.argv[1]) if len(sys.argv)>1 else 40)

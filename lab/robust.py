from play import *
def cents(a,n):
    obs=list(analyze(a.astype(float),fs,.08,.033))
    f=hz_of(n)
    p=np.array([1200*np.log2(v['f']/f) for v in obs if v['rms']>-44])
    return np.median(p) if len(p) else 1200
def trial(args):
    st,n,k,delta,press,tag=args
    dur=.335
    notes=[(.0,dur,n)] if not k else [(0,.22,n+k),(.22+delta,.22+delta+dur,n)]
    x=performance(notes,st,press)[:round(notes[-1][1]*1000)]
    j=round(notes[-1][0]*1000)
    if k and tag:
        span,adj,gesture=tag
        h=keys.index('hz')
        x[j:j+span,h]*=(1+adj*(1 if k<0 else -1))
        x[j:j+span,keys.index('seal')]=gesture
    y,z=synth(x,1031+n,True)
    a=z[-int(dur*fs):,0]
    f=cents(a[-7600:],n)
    return st,n,k,delta,press,float(f),float(db(a[-7600:].std()))
def trials(tag=None,notes=range(52,83),styles=(0,1,2),path=None):
    choices=path or [(0,0,1.),(-1,0,1.),(1,0,1.),(-1,.015,1.),(-3,0,1.),(3,0,1.),(-7,0,1.),(0,0,.85),(0,0,1.15)]
    with ThreadPoolExecutor(8) as p:
        obs=list(p.map(trial,[(st,n,k,d,v,tag) for st in styles for n in notes for k,d,v in choices if n+k>=52 and n+k<=82]))
    bad=[(st,n,k,d,v,round(c)) for st,n,k,d,v,c,a in obs if abs(c)>25 or a<-40]
    print('trials',len(obs),'over 25 cents',len(bad),'over 50',sum(abs(z[-1])>50 for z in bad),bad[:20],flush=True)
    return obs
if __name__=='__main__':
    for t in (None,(12,.035,.8),(11,.066,.67),(19,.027,.87)):
        trials(t,notes=range(71,83))

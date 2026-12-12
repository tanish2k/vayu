"""Test unobserved key-downs and the entire audible release. Use complete
live notes, including opening, residual motor movement and release."""
from concert import *
from scipy.ndimage import gaussian_filter1d,median_filter
def evaluate(n,y,z,start=113,off=884):
    f=hz_of(n)
    # Blind periodicity measurement on complete windows. No frequency
    # range determined by the score, including when the wrong mode starts.
    x=z[:,0].astype(float)
    e=np.array([hz(x[48*(start+j-43):48*(start+j+43)]) for j in [144,228,331,459,622]])
    blind=cents(e/f)
    # Phase motion on the heard portions of each edge. Measured on the
    # outgoing wave, leaving separate statistics for the microphone.
    t,a,p,g,h=texture.trace(x,f,True)
    t=t*1000.
    a=gaussian_filter1d(a,2.4)
    p=gaussian_filter1d(median_filter(cents(p/f),5),2.)
    core=(t>start+290)&(t<off-30)
    a-=np.median(a[core])
    sustain=np.std(p[core])
    def edge(mask):
        if not mask.any():return 500.,500.,0
        active=p[mask]
        return np.percentile(abs(active),94),np.max(abs(active)),mask.sum()*2
    l,r,k=edge((t>=start)&(t<start+183)&(a>-19.))
    q,w,o=edge((t>off+5)&(a>-19.))
    at=np.flatnonzero((t>=start)&(a>=-6))
    rise=t[at[0]]-start if len(at) else 1100.
    at=np.flatnonzero((t>off)&(a>=-6))
    end=t[at[-1]]-off if len(at) else 0.
    return np.r_[blind,l,r,k,rise,q,w,o,end,sustain,np.std(a[core]),abs(y).max(),z[:,14].max()]
def assess(n,s,seed=3191,effort=1.,ms=771,**kw):
    pre=71+seed%79
    args=dict(seed=seed,pre=pre,tail=855 if s<.9 else 645)
    return evaluate(n,*live(n,s,ms*.001,effort,**args,**kw),start=pre,off=ms+pre)
def run(stem='try',trials=((625849,1.),),notes=order,steps=4,workers=4,**kw):
    def job(n):
        if not all(prepare.file(n,s,0).exists() for s in range(3)):return
        f=dest/f'{stem}{n}.npz'
        if f.exists():return
        rows=[]
        for seed,effort in trials:
            for s in np.linspace(0.,2.,steps+1):
                a=assess(n,s,seed,effort,**kw)
                rows.append([s,seed,effort,*a])
        z=np.array(rows)
        worst=z[np.argmax(abs(z[:,4:8]).max(1))]
        print(n,'max settled %.1f early %.1f rise %d release %.1f peak %.2f'%
            (abs(worst[4:8]).max(),abs(z[:,3]).max(),z[:,11].max(),z[:,12].max(),z[:,-1].max()),flush=True)
        np.savez(f,z=z)
    with ThreadPoolExecutor(workers) as t:list(t.map(job,notes))
fields=['note','s','seed','effort','early','late','third','fourth','last','left','max_left','attack','rise','right','max_right',
    'release','end','sdF','sdA','peak','load']
def read(stem='try'):
    a=[]
    for n in sorted(order):
        f=dest/f'{stem}{n}.npz'
        if not f.is_file():continue
        z=np.load(f)['z']
        a.append(np.c_[np.full(len(z),n),z])
    return np.vstack(a)
def overview(a):
    x=np.c_[a[:,0:2],abs(a[:,4]),abs(a[:,5:9]).max(1),a[:,9],a[:,12],a[:,13],a[:,15],a[:,19],a[:,20]]
    print('N',len(a),'n d early settled rise_pitch rise_ms end_pitch end_ms peak load')
    print(np.percentile(x,[10,50,90,99,100],axis=0).round(2))
    return x
if __name__=='__main__':run()

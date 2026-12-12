"""Matched gesture measurements across a live model and human sensor traces."""
from parcours import *
import subprocess
from session import score,params,fs
from touch import action,live_render,performance
from scipy.special import expit

@lru_cache(1)
def definitions():
    c='import {patches} from "./scripts/kit.mjs";console.log(JSON.stringify(patches))'
    return {a['id']:a['body'] for a in json.loads(subprocess.check_output(['node','--input-type=module','-e',c]))}
def strike(what='line',n=58,st=1,seed=823,body=None,d=.14,start=.415,
           seconds=1.621,pressure=None,**over):
    a=start;b=a+seconds
    if what=='bb' and body is None:
        seq=[(a,b,n)]
        x=performance(seq,st,1.,motion=.59,air=.9,vibrato=.077,room=.36,gain=.145)
        y,z=action(x,seq,st,seed=seed,**{**dict(fieldModel=1),**over})
    else:
        v=dict(definitions()[what]) if body is None else body.copy()
        v.update(over)
        if pressure is not None:v['pressure']=pressure
        tail=max(.51,v.get('release',240)*.001+.45)
        x=score(b+tail,**v)
        on,off=round(a*1000),round(b*1000)
        x[:on,list(params).index('pressure')]=0
        x[off:,list(params).index('pressure')]=0
        events=np.full(len(x),-999,dtype=np.int32)
        events[on]=n;events[off]=0
        y,z=live_render(x,events,seed)
    return y,z,(a,b)
def probe(y,z,ab,n=58,sensor=1736,phase=0.,check=False):
    a,b=ab
    # Compare pressure envelopes at similar rates. For medium-term trends
    # there is little benefit in attempting to reproduce a particular sensor.
    t=np.arange(phase,len(y)*sensor/fs)/sensor
    j=np.minimum(len(y)-1,np.floor(t*fs).astype(int))
    v=np.zeros((len(t),6))
    v[:,4:]=z[j,3:5]
    q,_=curves(t,v)
    loud=q[1,round((a+.28)*1000):round((b-.14)*1000)]
    if not len(loud) or loud.mean()<57.:return
    hits=np.flatnonzero(q[1]>np.median(loud)*.12)
    if not len(hits):return
    start=max(round(a*1000),hits[0])*.001
    duration=(hits[-1]*.001-start)
    goal=440*2**((n-69)/12)
    r=capture(q,start,duration,True,True,goal,fs,y.mean(1),start,duration,{})
    if r is None:return
    for k in list(r):
        if k.startswith('f_') or 'force' in k:del r[k]
    if check:
        r.update(v_on=start-a,v_off=start+duration-b,crest=abs(y).max(),
              max_cup=max(abs(z[:,4])),jet_peak=np.max(abs(z[:,10])))
    return r
def single(i,**kw):
    y,z,t=strike(seed=13411+18429*i+2014*i**2,**kw)
    return probe(y,z,t,kw.get('n',58),1698+(i*31%93),i*.712%1,True)
def cluster(count=12,**kw):
    definitions()
    return [r for r in batch(lambda i:single(i,**kw),items=range(count)) if r is not None]
def show(r):
    print(len(r),end=' ')
    for key in ['pressure_pa','cup_pa','ratio','on_time_ms','off_time_ms','on_lead_ms','pitch_sd','tone_sd','p_rel_sd','c_rel_sd','v_on','v_off','crest']:
        print(key.split('_')[0],center(r,key,3),end=' ')
    print()
    for key in ['pitch_bands','p_bands','level_bands','on_pressure','off_pressure']:
        print(key,center(r,key,4))
if __name__=='__main__':
    show(cluster())
    show(cluster(8,what='bb',st=0))
    show(cluster(8,what='bb',st=1))
    show(cluster(8,what='bb',st=2))

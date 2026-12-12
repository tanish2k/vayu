"""Compare the live straight tube with the B-flat sensor condition.

Only summary statistics are saved in docs. Recompute with the verified
DigiMouth archive and lab/digimouth.py, lab/parcours.py, lab/comparison.py.
"""
from hand import *
import math
def timing(i):
    t,v,y,s,events=trial(i)
    q,offset=curves(t,v)
    last=round(len(y)*1000/s)
    knots=np.arange(last+1)*s/1000.
    # Log envelopes on a common 1 ms grid. Each sensor keeps its own clock.
    integ=np.r_[0,np.cumsum(y*y,dtype=np.float64)]
    wav=np.sqrt(np.maximum(0.,smooth(np.diff(integ[np.minimum(len(y),np.round(knots).astype(int))]),5)))
    def edges(sig):
        z=np.log(1.+sig/np.maximum(np.quantile(sig,.7)*.05,1.e-8))
        return z-smooth(z,38.)
    A,B=edges(q[1]),edges(wav)
    offsets=np.arange(-74,75)
    best=[]
    for ev in events:
        c=round(ev['sensor']*1000);j=round(ev['time']*1000)
        if j<126 or j+159>=len(B) or c<201 or c+237>=len(A):continue
        a=A[c-200:c+234]
        b=B[j-126:j+160]
        if np.std(b)<.12:continue
        e=np.r_[0,np.cumsum(a*a)]
        m=np.sqrt((e[len(b):]-e[:-len(b)])*np.sum(b*b)+1.e-8)
        coeff=np.correlate(a,b,mode='valid')/m
        where=coeff.argmax()
        best.append((offsets[where],coeff[where]))
    best=np.asarray(best)
    delta=best[best[:,1]>.69,0]
    # Low-information pressure channels and large negative excursions
    # produce implausible DC levels in some sessions. Other sensors remain.
    complete=[r for r in events if int(r['id'].split('n')[1])<26]
    central=[np.median(q[0,round(e['sensor']*1000)+182:round(e['end']*1000)-93]) for e in complete]
    valid=bool(central and np.median(central)>400 and np.quantile(v[:,4],.002)>-2500
          and np.abs(offset[0])<600)
    return dict(n=len(events),start=[e['sensor']-e['time'] for e in events],
        lag=delta.tolist(),usable=valid,low=len(complete))
def simple(i,style='Bloom'):
    setup=live()
    if style=='Direct':setup.update(leadIn=0,attack=32,release=143,shaping=.376,tonguing=.72,voiceOn=.27,letGo=.41,taper=.32)
    if style=='Air':setup.update(leadIn=288,attack=465,release=1220,shaping=.978,tonguing=.114,voiceOn=.92,letGo=.62,taper=.67)
    a,b=365,1968
    seed=13411+18429*i+2014*i**2
    x,y=run(3480,on=a,off=b,seed=seed,full=True,**setup)
    rng=np.random.default_rng(8214+i)
    # The lab has the simulated cup and mouth at 48 kHz. Approximate a
    # 1.7 kHz transducer and the two slightly different sampling intervals.
    t=np.cumsum(np.maximum(.00043,.000576+np.repeat([-1.,1.],3110)*
        np.tile((np.arange(3110)%2*2.-1.)*.000084,2)+rng.normal(0.,.000012,6220)))
    t=t[t<len(y)/fs]
    j=np.minimum(len(y)-1,np.floor(t*fs).astype(int))
    v=np.zeros((len(j),6))
    v[:,4:6]=y[j,1::-1]
    q,_=curves(t,v)
    q[2]=smooth(x[:q.shape[1],4],4.8)
    core=np.median(q[1,a+640:b-190])
    hits=np.flatnonzero(q[1]>.12*core)
    if core<60 or not len(hits):return None
    start=max(a,hits[0])
    end=hits[-1]
    r=capture(q,start*.001,(end-start)*.001,True,True,440*2**(-11/12),fs,y[:,2],
              start*.001,(end-start)*.001,dict(seed=seed,onset_ms=int(start-a),tail_ms=int(end-b)))
    if not r:return
    r['peak']=max(abs(y[:,2]))
    r['volume_l']=x[-1,14]
    return r
def percentiles(rows,k):
    x=values(rows,k)
    if not len(x):return None
    return np.round(np.percentile(x,[10,50,90],axis=0),6).tolist()
def report(rows):
    params='pressure_pa cup_pa force_n ratio on_time_ms off_time_ms on_lead_ms off_lead_ms on_pressure off_pressure on_force off_force pitch_sd tone_sd p_rel_sd c_rel_sd f_rel_sd p_bands f_bands pitch_bands level_bands onset_ms tail_ms peak volume_l'.split()
    out={}
    for k in params:
        if not len(values(rows,k)):continue
        out[k]=dict(n=len(values(rows,k)),p10_p50_p90=percentiles(rows,k))
    return out
def reference():
    rows=read()
    info=batch(timing)
    ok=[i for i,x in enumerate(info) if x['usable']]
    subset=choose(rows,code=lambda code:code<26)
    assert len(subset)==558
    human={}
    for n in (46,53,58):
        for style in ('piano','forte'):
            a=choose(subset,key=n,dyn=style)
            for row in a:
                if row['trial'] not in ok:
                    for k in ['ratio','pressure_pa','p_rel_sd','p_bands','on_pressure','off_pressure','on_lead_ms','off_lead_ms']:
                        row.pop(k,None)
            human[str(n)+' '+style]=report(a)
    timing_info=dict(events=sum(x['n'] for x in info),windows=len(rows),trials=len(info),
        first_block_trials=sum(x['low']==18 for x in info),retained_pressure=len(ok),
        clock_offset_range_s=np.round(np.percentile(sum((x['start'] for x in info),[]),[0,100]),4).tolist(),
        edge_matches=sum(len(x['lag']) for x in info),
        edge_lag_ms=np.round(np.percentile(sum((x['lag'] for x in info),[]),[10,50,90]),2).tolist())
    print('Timing',timing_info)
    return dict(alignment=timing_info,sensors=human)
def model(count=32):
    definitions()
    blocks={}
    for name in ('Air','Bloom','Direct'):
        samples=batch(lambda i:simple(i,name),items=range(count))
        assert all(samples)
        print(name,compact(samples,'on_time_ms off_time_ms pressure_pa cup_pa force_n pitch_sd tone_sd onset_ms tail_ms'),flush=True)
        assert max(values(samples,'peak'))<.71
        assert min(values(samples,'volume_l'))>1.8
        blocks[name]=report(samples)
    return blocks
if __name__=='__main__':
    x=reference()
    x['simulated']=model()
    Path('docs/results/digimouth.json').write_text(json.dumps(x,allow_nan=False,indent=2,default=serialize)+'\n')

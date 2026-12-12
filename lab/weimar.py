"""Study anonymous distributions of note and rest lengths, pitch modulation,
relative intensity and note endings. No audio or melodic sequences are exported.
Requires CSV archives from https://github.com/jazzomat/article_2016.
"""
import numpy as np
from pathlib import Path
import csv,json,io,zipfile
from scipy.ndimage import median_filter,gaussian_filter1d
from scipy.signal import lombscargle
from collections import defaultdict
top=Path('lab/cache/weimar')
def meta():
    f=zipfile.ZipFile(top/'pandas_data_frames.zip')
    table=csv.DictReader(io.StringIO(f.read('df_solos.csv').decode('utf-8')))
    return {r['base_name']:r for r in table if r['instrument']=='tp'}
def read(name,base):
    with zipfile.ZipFile(top/(name+'.zip')) as a:
        suffix='solo' if name=='score' else name
        return np.loadtxt(io.BytesIO(a.read(name+'/'+base+'_'+suffix+'.csv')),delimiter=',').T
def contour(t,y,a,seconds):
    """Use the centre to check stability and note edges to assess approach.
    The automatic tracker may include contributions from other sounds."""
    r=t/seconds
    mid=(r>=.193)&(r<=.818)
    ref=np.median(y[mid])
    da=np.median(a[mid])
    if abs(ref)>65. or da<-10.:return
    if (abs(y[mid]-ref)<53).mean()<.891 or (a[mid]>da-18).mean()<.926:return
    q=median_filter(y,3)
    level=gaussian_filter1d(a,1.4)
    f=gaussian_filter1d(q,1.17)
    m=np.quantile(q[mid],[.05,.95])
    pitch=np.std(f[mid])
    if pitch>29.:return
    obs=dict(centre=float(ref),spread_cents=float(m[1]-m[0]),rms_cents=float(pitch),
        rms_db=float(np.std(level[mid])),swell_db=float(np.max(level[mid])-da),
        slope_cents=float(np.polyfit(r[mid]-.5,f[mid],1)[0]),
        slope_db=float(np.polyfit(r[mid]-.5,level[mid],1)[0]))
    if pitch>.5 and obs['rms_db']>.03:
        obs.update(correlation=float(np.corrcoef(f[mid],level[mid])[0,1]))
    for name,d in [('rise',t),('tail',seconds-t)]:
        def band(interval):
            sel=(d>interval[0])&(d<interval[1])&(abs(y-ref)<121.)&(a>da-25.)
            if sel.sum()>=3:
                obs[name+str(int(1000*interval[0]))+'_cents']=float(np.median(q[sel])-ref)
                obs[name+str(int(1000*interval[0]))+'_dB']=float(np.median(a[sel])-da)
        band((.018,.056))
        band((.078,.128))
    if seconds>.697:
        region=(r>.111)&(r<.911)
        z=t[region]
        x=q[region]
        v=x-np.polyval(np.polyfit(z,x,1),z)
        if np.std(v)<.1:
            obs['periodic']=0.
            return obs
        # A periodic estimate is accepted only if enough of the note is
        # covered and the best sinusoid accounts for a substantial variance.
        rates=np.arange(3.15,8.56,.05)
        power=lombscargle(z,v,2*np.pi*rates,normalize=True)
        i=int(np.argmax(power));rate=rates[i]
        b=np.column_stack([np.sin(2*np.pi*rate*z),np.cos(2*np.pi*rate*z)])
        amp=np.linalg.norm(np.linalg.lstsq(b,v,rcond=None)[0])
        good=rate>3.25 and rate<8.47 and power[i]>.373 and amp>5.1 and np.ptp(z)*rate>2.67
        obs['periodic']=float(good)
        if good:
            obs.update(pulse_Hz=float(rate),extent_cents=float(amp),amplitude_stability=float(power[i]))
    return obs
def solo(base,ref):
    pitch,start,d=read('score',base)
    ft,f=read('f0',base)
    it,I=read('intensity',base)
    nxt=np.r_[start[1:],np.nan]-start-d
    prev=np.r_[np.nan,nxt[:-1]]
    fields=[]
    for i,n in enumerate(pitch):
        j,k=np.searchsorted(ft,[start[i],start[i]+d[i]])
        if d[i]<.435 or d[i]>5.5 or k-j<45:continue
        t=ft[j:k]-start[i]
        a=np.interp(ft[j:k],it,I)
        y=1200*np.log2(np.maximum(10.,f[j:k])/ref)-100.*(n-69)
        test=contour(t,y,a,d[i])
        if test:
            test['seconds']=d[i]
            test['breath_after']=bool(nxt[i]>.144)
            test['breath_before']=bool(prev[i]>.144)
            fields.append(test)
    return d,nxt,fields
def quantify(x):
    x=np.asarray(x,dtype=float)
    x=x[np.isfinite(x)]
    return [] if not len(x) else np.round(np.percentile(x,[10,50,90]),3).tolist()
def describe(takes):
    rows=[v for d,nxt,g in takes for v in g]
    after=[v for v in rows if v['breath_after']]
    before=[v for v in rows if v['breath_before']]
    d=np.hstack([t[0] for t in takes]);nxt=np.hstack([t[1] for t in takes])
    def brief(rows):
        columns=sorted(set(k for r in rows for k in r)-{'periodic','breath_before','breath_after'})
        return {k:quantify([r.get(k,np.nan) for r in rows]) for k in columns}
    periods=[v['periodic'] for v in rows if 'periodic' in v]
    return dict(solos=len(takes),notes=len(d),all_seconds=quantify(d),gap_seconds=quantify(nxt),
        rests=quantify(nxt[nxt>.144]),rest_count=int(np.sum(nxt>.144)),
        in_range=int(np.sum((d>=.435)&(d<=5.5))),accepted=len(rows),periodic=sum(periods),
        long_notes=len(periods),stats=brief(rows),after_rest=len(before),before_rest=len(after),
        entry={k:v for k,v in brief(before).items() if k.startswith('rise')},
        ending={k:v for k,v in brief(after).items() if k.startswith('tail')})
def groups():
    groups=defaultdict(list)
    for base,m in meta().items():
        tag=m['performer'] if m['performer'] in ('Chet Baker','Miles Davis') else 'Others'
        v=solo(base,float(m['tuning_frequency']))
        groups[tag].append(v)
    return {k:describe(v) for k,v in groups.items()}
if __name__=='__main__':
    data=groups()
    p=Path('build/weimar.json')
    p.write_text(json.dumps(data,indent=2)+'\n')
    for name,v in data.items():
        print(name,v['solos'],v['notes'],v['accepted'],v['long_notes'],v['periodic'])
        for k in ['rms_cents','rms_db','slope_db','pulse_Hz','extent_cents','rise18_cents','tail18_cents']:
            print('  ',k,v['stats'].get(k,'—'))

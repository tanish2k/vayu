"""Pressure, force, pitch movement and articulation, using DigiMouth.
Process the same features on a simulated player. All event durations and
offsets below are in seconds, except feature rows ending with _ms.
"""
from digimouth import *
from collections import defaultdict,Counter
names=['blowing','cup','force']
def sampled(t,v,x,sd,step):
    return np.interp(x,t,smooth(v,float(sd)/step))
def curves(t,v):
    duration=t[-1]
    grid=np.arange(0,duration,.001)
    step=duration/(len(t)-1)
    cup=v[:,5].astype(float)
    wave=cup-smooth(cup,.0042/step)
    rms=np.sqrt(np.maximum(0.,sampled(t,wave**2,grid,.0038,step)))
    mouth=sampled(t,v[:,4].astype(float),grid,.0059,step)
    force=sampled(t,v[:,:4].astype(float).sum(1)*.001,grid,.0048,step)
    # Estimate pressure and load offsets while the player is off the rim.
    cold=(rms<33)
    cold &= force<(np.quantile(force[cold],.15)+1.) if cold.any() else 0.
    offset=np.median(mouth[cold]) if cold.sum()>100 else 0.
    f0=np.median(force[cold]) if cold.sum()>100 else 0.
    return np.asarray([mouth-offset,rms,force-f0]),(offset,f0)
def audio_slice(y,rate,start,goal):
    # Complex demodulation. Limit use to notes where the annotated partial
    # is present and the median is within a semitone.
    t=np.arange(len(y))/rate
    signal_rate=1000
    x=y*np.exp(-2j*np.pi*goal*t)
    g=np.gcd(signal_rate,rate)
    base=signal.resample_poly(x,signal_rate//g,rate//g)
    z=smooth(base,.64*1000/goal+1.3)
    phase=np.unwrap(np.angle(z))
    hz=smooth(np.gradient(phase),3.2)*1000/(2*np.pi)+goal
    cents=1200/np.log(2)*np.log(np.maximum(hz/goal,.17))
    logamp=20.*np.log10(abs(z)+1.e-10)
    return cents,logamp
def block(x):
    return np.median(x) if len(x) else np.nan
@lru_cache(20)
def band(lo,hi):
    return signal.butter(3,[lo,hi],fs=1000,btype='band',output='sos')
def fluct(x,a,b):
    traces=[]
    for lo,hi in [(2.,5.),(5.,12.),(12.,28.),(28.,52.)]:
        v=signal.sosfiltfilt(band(lo,hi),x,axis=1,padlen=min(345,len(x[0])//2))
        traces.append(np.std(v[:,a:b],axis=1))
    return np.stack(traces,axis=1)
def shift(x,j,left,width):
    mid=x[j-left:j+width]
    return mid if len(mid)==left+width else None
def cross(start,stop,x,threshold):
    g=np.flatnonzero(x[start:stop]>threshold)
    return None if not g.size else start+g[0]
def capture(q,t,d,isolated,nextIsolated,target,rate,y,tau,seconds,attrs):
    a=round(1000*t);n=round(1000*d)
    if n<102 or a<170 or a+n+32>q.shape[1]:return
    mid=slice(a+round(.25*n),a+round(.75*n))
    p,c,f=np.mean(q[:,mid],axis=1)
    if c<45:return
    vals=attrs.copy()
    vals.update(pressure_pa=p,cup_pa=c,force_n=f,ratio=c/(p+1.e-5),length_ms=n)
    if target<20:return
    # Attack and release metrics use only the pressure sensors. The acoustic
    # amplitude is from the cup. A separate microphone supplies pitch variation.
    for is_end,enabled in enumerate([isolated,nextIsolated]):
        if not enabled or c<120:continue
        j=a if not is_end else q.shape[1]-a-n
        v=q if not is_end else q[:,::-1]
        name=('on','off')[is_end]
        start=max(j-190,0)
        stop=min(j+max(round(.51*n),173),j+540,v.shape[1]-25)
        if j<185 or v.shape[1]-j<184:continue
        if np.percentile(v[1,j-163:j-110],75)>max(.21*c,60):continue
        # Track the final rise to 50% after a valley, to avoid including
        # a preliminary leak when computing the 10% and 80% crossing times.
        h=cross(start,stop,v[1],.5*c)
        if h is None or h<180 or h>v.shape[1]-152:continue
        low=np.flatnonzero(v[1,start:h]<.10*c)
        high=cross(h,stop,v[1],.80*c)
        if high is None or low.size==0:continue
        left=start+low[-1]
        vals[name+'_time_ms']=high-left
        vals[name+'_center_ms']=h-j
        vals[name+'_floor_pa']=np.mean(v[0,h-145:h-105])
        vals[name+'_pressure_pa']=v[0,h]
        for k,z in [('force',2),('pressure',0)]:
            if abs([p,c,f][z])<.3:continue
            profile=[np.mean(v[z,h+b-6:h+b+7])/[p,c,f][z] for b in (-130,-70,-30,0,30,70,130)]
            vals[name+'_'+k]=np.asarray(profile)
        if p>150:
            ii=np.flatnonzero(v[0,h-180:h]<.5*p)
            if ii.size:vals[name+'_lead_ms']=180-ii[-1]
    if n<565 or y is None:return vals
    ma=round(tau*rate);mb=round((tau+seconds)*rate)
    if ma<0 or mb>len(y) or mb-ma<rate*.55:return vals
    cents,db=audio_slice(y[ma:mb],rate,ma,target)
    b=round(len(db)*.239)
    body=slice(b,len(db)-b)
    pitch=block(cents[body])
    if abs(pitch)>99 or np.std(cents[body])>70 or np.percentile(db[body],10)<-87:return vals
    vals['cents']=pitch
    vals['pitch_sd']=np.std(cents[body])
    vals['tone_sd']=np.std(db[body])
    vals['p_rel_sd']=np.std(q[0,mid])/max(p,65.)
    vals['c_rel_sd']=np.std(q[1,mid])/c
    vals['f_rel_sd']=np.std(q[2,mid])/max(f,1.)
    if n>870 and p>400:
        x=np.vstack([q[0,a:a+n]/p,q[1,a:a+n]/c,q[2,a:a+n]/max(f,1.)])
        bp=fluct(x,n//4,n-n//4)
        ba=fluct(np.stack((cents,db)),body.start,body.stop)
        for k,r in zip(('p','c','f','pitch','level'),list(bp)+list(ba)):
            vals[k+'_bands']=r
    return vals
def whole_trial(i):
    t,v,y,rate,events=trial(i)
    q,offset=curves(t,v)
    notes=catalog()[1]
    rows=[]
    for j,e in enumerate(events):
        item=notes[e['id']]
        start,end=e['sensor'],e['end']
        before=start-events[j-1]['end'] if j else 2.
        after=events[j+1]['sensor']-end if j+1<len(events) else 2.
        num=int(e['id'].split('n')[-1])
        pose=dict(trial=i,key=e['key'],code=num,dyn=item['dyn'],art=item['art'],dur=item['dur'],
            before=before,after=after,offset_pa=offset[0],offset_n=offset[1],alignment=start-e['time'])
        r=capture(q,start,end-start,before>=.245,after>=.245,
            440.*2**((e['key']-69)/12),rate,y,e['time'],e['duration'],pose)
        if r:rows.append(r)
    return rows
def serialize(z):
    if isinstance(z,np.ndarray):return z.tolist()
    if isinstance(z,np.integer):return int(z)
    return float(z)
bank=work/'traits.json'
def derive():
    rows=sum(batch(whole_trial,5),[])
    bank.write_text(json.dumps(rows,default=serialize,allow_nan=False))
    return rows
def read():
    return json.loads(bank.read_text())
def choose(rows,**filters):
    def test(row):
        for k,v in filters.items():
            if k not in row:return False
            if callable(v):
                if not v(row[k]):return False
            elif v!=row[k]:return False
        return True
    return [r for r in rows if test(r)]
def values(rows,k):
    return np.asarray([r[k] for r in rows if k in r])
def center(rows,k,nd=2):
    m=values(rows,k)
    if not len(m):return None
    return np.round(np.median(m,axis=0),nd)
def compact(rows,keys,nd=2):
    return [len(rows),*[center(rows,k,nd) for k in keys.split()]]
if __name__=='__main__':
    rows=derive()
    print(len(rows),'events measured',flush=True)
    for k in [46,53,58]:
        for dyn in ('piano','forte'):
            a=choose(rows,code=lambda v:v<26,dyn=dyn,key=k)
            print(k,dyn,*compact(a,'pressure_pa cup_pa force_n ratio on_time_ms off_time_ms on_lead_ms pitch_sd tone_sd'))

"""Real-time contract expressed in arrays, also useful for composing etudes."""
from train import *
from functools import lru_cache
@lru_cache(None)
def table(style):
    return json.load(open(f'data/keymap{style}.json'))
def recipe(note,style=1):
    return table(style)[note-52]
def gesture(note=58,style=1,**kwargs):
    return {**brass,**recipe(note,style)['settings'],**kwargs}
def performance(notes,style=1,energy=1.,motion=.59,air=.8,room=.33,vibrato=.054,gain=.125):
    duration=notes[-1][1]+.9
    s=score(duration,**{**gesture(notes[0][2],style),'pressure':0,'motion':motion,'air':air,'vibrato':vibrato,'room':room,'gain':gain})
    names=list(params)
    for j,(start,end,n) in enumerate(notes):
        a,b=round(start*1000),round(end*1000)
        v=recipe(n,style)
        d=v['settings']
        for k,t in d.items():
            if k=='pressure':s[a:b,names.index(k)]=t*energy
            else:s[a:,names.index(k)]=t*(1+v['flex']*(energy-1) if k=='hz' else 1.)
    return s
def test(style,notes,detail=False,energy=1.,seed=45363,**options):
    s=performance(notes,style,energy,**options)
    y,z=synth(s,seed,diag=True)
    err=[];response=[]
    for i,(start,end,n) in enumerate(notes):
        a,b=round(fs*start),round(fs*end)
        raw=z[a:b,0].astype(float)
        obs=list(analyze(raw,fs,.072,.04))
        cents=[1200*np.log2(v['f']/hz_of(n)) for v in obs if v['t']>.13 and v['rms']>-54]
        mean=np.median(cents) if cents else 1200
        lo,hi=np.percentile(cents,[10,90]) if cents else [0,0]
        idx=next((v['t'] for v in obs if abs(1200*np.log2(v['f']/hz_of(n)))<41 and v['rms']>-36),.999)
        err.append(mean);response.append(idx)
        if detail or abs(mean)>16 or abs(lo)>39 or abs(hi)>39 or idx>.18:
            print(' %d   %+.1f   %.1f…%.1f   %.0fms  %.2fdB'%(n,mean,lo,hi,1000*idx,db(raw.std())))
    print('style',style,'peak',round(float(abs(y).max()),3),'load',round(float(z[:,14].max()),3),'cents',np.percentile(np.abs(err),[50,90,100]).round(1),'delay',np.percentile(response,[50,90,100]),'L',round(float(z[-1,12]),2),flush=True)
    return y,z
def scale(n=31,down=False,duration=.4,gap=.1,start=52):
    steps=list(range(start,start+n))
    if down:steps.reverse()
    return [(.1+i*(duration+gap),.1+i*(duration+gap)+duration,note) for i,note in enumerate(steps)]
if __name__=='__main__':
    for name,sequence in [('short',scale()),('slur',scale(gap=0)),('down',scale(down=True,gap=0))]:
        y,z=test(1,sequence)
        sf.write('lab/cache/'+name+'.wav',y,fs)

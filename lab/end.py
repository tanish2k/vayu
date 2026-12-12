"""Estimate the player's effort to keep a soft note centred as air falls."""
from play import *
from holdout import hz
def trajectory(st,n,tilt=.10,curve=.0,openness=0.,muscle=0.,move=0.,stretch=0.,dur=.42,body=None):
    a=round(dur*1000)
    u=np.clip((np.arange(a+510)-350)/a,0,1.)
    z=u*u*(3.-2.*u)
    v=np.clip((u-.44)*2.05,0,1.)
    late=v*v*(3.-2.*v)
    v=np.clip((u-.19)*2.1,0,1.)
    middle=v*v*(3.-2.*v)
    poses=gesture(n,st,room=.31,air=.81,motion=.43,vibrato=.03,gain=.125)
    poses.update(body or {})
    x=score(len(z)*.001,**poses)
    x[:,keys.index('pressure')]*=1-z
    x[:,keys.index('hz')]*=1+tilt*z+curve*late
    x[:,keys.index('gap')]+=openness*middle+.18*late
    x[:,keys.index('quality')]*=1+muscle*middle
    x[:,keys.index('lean')]+=move*middle
    x[:,keys.index('stretch')]*=1+stretch*middle
    return x
def study_end(params):
    s=trajectory(*params)
    y,q=synth(s,diag=True)
    a=q[:,0].astype(float)
    d=hz_of(params[1])
    ref=db(a[9600:fs//3].std())
    errs=[]
    for k in np.arange(.32,len(s)*.001-.06,.018):
        w=a[int(k*fs):int((k+.05)*fs)]
        level=db(w.std())-ref
        if level<-29:break
        f=hz(w)
        err=1200*np.log2(max(f,.1)/d)
        errs.append((k,level,err))
    r=np.array(errs)
    if not len(r):return 'no note'
    return ['%d/%d'%(round(err),round(lvl)) for _,lvl,err in r[::3]]
if __name__=='__main__':
    for n in [58,60,65,70,77]:
        params=[(0,n,x,y,.0,0) for x,y in [(0,0),(.055,0),(.12,0),(.18,0),(.07,.091),(.17,.091)]]
        with ThreadPoolExecutor(7) as p:
            for z,s in zip(params,p.map(study_end,params)):print(z,' '.join(s))

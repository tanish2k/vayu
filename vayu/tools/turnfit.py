"""Match a playable smooth bell. Linearize about the current shape using
paired controlled gestures. Validate candidates with independent gestures.
"""
import json,sys
from mandrel import *
from belltest import peaks
from seat import sensitivity,read,stats
from scipy.fft import idct
def baseline(key):return np.load(work/('turn-'+key+'.npy'))
# A global offset cancels when the integral is normalized, so omit it.
change=idct(np.eye(len(u)),axis=0,norm='ortho')[...,1:8]*np.array([.052,.111,.152,.199,.236,.27,.34])
def shape_name(prefix,sign,i):return prefix+('A' if sign>0 else 'B')+str(i)
def system(name):
    c=np.array([v['cents'] for v in read('turn-'+name+'-trial')])
    assert np.max(abs(c))<60
    x=peaks(name)
    return np.r_[c,x[0][1:10],20*np.log10(x[1][1:10]),x[2][1:10]]
def prepare(prefix):
    q=baseline(prefix)
    for i in range(change.shape[1]):
        for sign in (1,-1):
            x=q+sign*change[:,i]
            save(shape_name(prefix,sign,i),x)
if __name__=='__main__' and sys.argv[1]=='make':
    prepare(sys.argv[2])

def gradient(prefix):
    b=system(prefix)
    columns=[]
    for j in range(change.shape[1]):
        p,m=(system(shape_name(prefix,s,j)) for s in [1,-1])
        columns.append(.5*(p-m))
        print('column',j,'Hz',np.round(.5*(p-m)[93:102],2),'nl cents',np.round([np.mean(abs(p[:93]+m[:93]-2*b[:93])),np.max(abs(p[:93]+m[:93]-2*b[:93]))],2))
    np.savez(work/(prefix+'-gradient.npz'),base=b,J=np.array(columns).T)
def optimize(prefix,name,wav=.6,slide=0,smooth=1.,control=.8,match=.7,balance=1.,clamp=1.):
    load=np.load(work/(prefix+'-gradient.npz'))
    b=load['base']
    J=load['J']
    q=baseline(prefix)
    n=len(q)
    models=change.shape[1]
    # Mean frequencies of several published playing tests. Tolerances
    # reflect the fact that they are different instruments.
    f=np.array([229,343,460,574,689,801,912,1029,1151])
    # Approximate levels digitised by lab/axial.py, JASA 149, p. 2706.
    impedance=20*np.log10(np.array([52.4,65.4,91.7,102.2,115.8,89.9,68.9,44.5,31.8]))
    gain=np.array([-55.9,-50.3,-49.5,-47.7,-47.1,-42.4,-38.7,-36.,-34.8])
    levels=b[:93].reshape(-1,3)
    def statsout(q):
        x,y,p=make(q)
        pred=np.interp(-d,-x,y)
        far=np.interp(-np.array([190,152,116,90,71,48,37,26,19,12,8,5,2]),-x,y)
        return pred,far
    photo=bench()
    # For comparison, the photographic estimate is much wider. Stay
    # within a range that includes our smaller equivalent bore.
    x1,y1,s1=photo
    x1=x1[::3];y1=y1[::3];s1=s1[::3]
    b1,B,events=sensitivity(read('slide'))
    def residual(v,show=False):
        delta=v[:models]
        df=v[models:]
        new=q+change@delta
        xx,rr,p=make(new)
        drawing=np.interp(x1,xx[::-1],rr[::-1])
        dr=(drawing-y1)/(s1+.04+.12*y1)
        c=b+J@delta
        play=c[:93]+B@df
        lam=np.diff(new)/np.diff(u)
        bend=np.gradient(np.arctan(p),-xx)/np.hypot(1.,p)
        smoothness=np.diff(lam)
        res=np.r_[(play/2.6)*np.hypot(.91,play/17.)/np.hypot(1.,play/5.)**(1.-balance),
                .4*(c[93:102]-f)/np.linspace(1.7,6,9),
                wav*np.r_[(c[102:111]-impedance)/1.75,(c[111:]-gain)/1.32],
                control*delta,df/max(.001,slide),
                (p[0]-.015685)*1140*clamp,np.minimum(lam-.117,0.)*15.,
                .75*smooth*smoothness,18.*np.maximum(bend[::30]-.049,0.),
                match*dr, (p[-1]-3.2)*.46]
        if show:
            print(name,'norm',round(float(np.linalg.norm(res)),2),'sigma', np.round(delta,3),'slide',df.round(2))
            print('    cents',stats(play),'magnitude, transfer rms',np.round([np.linalg.norm(c[102:111]-impedance)/3,np.linalg.norm(c[111:]-gain)/3],3))
            print('    slope gradients',lam.round(2),'minimum curvature radius',round(1/bend.max(),3))
            if slide>0:
                from belltest import nominal
                gap=nominal['length']-261*346.2/96-40
                setting=dict(length=nominal['length']+.6+df[0],station=1-(1-nominal['station'])*gap/(gap+.6+df[0]))
                for i in range(3):setting[f'loop{i+1}']=nominal[f'loop{i+1}']+df[i+1]
                (work/('turn-'+name+'-change.json')).write_text(json.dumps(setting)+'\n')
            save(name,new)
        return res
    sol=least_squares(residual,np.zeros(models+4),bounds=(-2.63,2.63),max_nfev=120)
    residual(sol.x,True)
if __name__=='__main__':
    if sys.argv[1]=='derive':gradient(sys.argv[2])
    if sys.argv[1]=='opt':
        prefix=sys.argv[2]
        optimize(prefix,'spun',1)
        optimize(prefix,'grace',1.6,1.25)
        optimize(prefix,'soft',.77,1.25,1.7,.76)
        optimize(prefix,'voice',.74,.72,.62,.64)
        optimize(prefix,'song',.77,.67,1.56,.8,.28,.18,3.)
        optimize(prefix,'lyric',1.04,0,1.45,.83,.23,.16,3.)
        optimize(prefix,'rest',1.1,0,2.06,1.37,.11,.45,4.)

def fair(prefix,weights,name):
    from scipy.optimize import brentq
    q=baseline(prefix)+change@np.asarray(weights)
    # Exact tangency where the 1-D guide opens into the measured field.
    # Match the first chord on both the acoustic and visible surfaces.
    def join(v):
        q[0]=v
        x,y=curve(q)[:2].T
        return (y[1]-y[0])/(x[1]-x[0])-(9.31-7.5)/(32.*3.60625)
    q[0]=brentq(join,q[0]-.9,q[0]+.9)
    save(name,q)
if __name__=='__main__' and sys.argv[1]=='fair':
    fair('corner',[0,0,0,0,0,0,0],'first')
    fair('corner',[.05,.28,-.19,.51,-.31,.16,-.06],'drawn')
    fair('corner',[.2,.48,-.04,.31,-.12,.27,-.02],'throat')

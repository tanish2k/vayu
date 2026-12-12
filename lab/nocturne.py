"""Continuous close-up studies of a straight cylinder. No gain envelopes."""
from shimmer import *
from intake import features
from grain import measure
P=list(params)
def interpolate(points,t):
    u,v=np.asarray(points).T
    return PchipInterpolator(u,v)(np.clip(t,u[0],u[-1]))
def remap(x,grid,seconds):
    t=np.arange(round(seconds*1000))*.001
    w=interpolate(grid,t)
    j=np.minimum(w*1000,len(x)-1)
    a=np.minimum(j.astype(int),len(x)-2)
    return x[a]+(j-a)[:,None]*(x[a+1]-x[a])
def adjust(x,tracks):
    t=np.arange(len(x))*.001
    for k,v in tracks.items():
        if isinstance(v,(float,np.number,int)):x[:,P.index(k)]=v
        else:x[:,P.index(k)]=interpolate(v,t)
def close(body,reach=1.,open=1.,heat=1.,end=1.,rise=1.,leak=.57,noise=1.,space=.269,
          stretch=1.,speed=1.,fading=.331,release=1.,slope=1.,settle=0.,**kw):
    a=lean_in(body,swelling=heat,pitchreach=reach,release=end,
              fog=noise,room=space,**kw)
    x=veil(body,**a)
    t=np.arange(len(x))*.001
    x[:,P.index('pressure')]*=interpolate([(0,1.),(1.51,rise),(1.98,rise),
        (2.6,1.),(7.26,1.),(8.96,slope),(9.46,release),(10.,release),(10.68,1.)],t)
    x[:,P.index('gap')]+=interpolate([(0,0.),(1.52,.05*open),(2.17,.128*(open-1.)),(2.6,0.),
                                      (8.76,0.),(9.45,settle),(10.059,0.)],t)
    # The lateral rim seal changes as the face takes and lets go of the load.
    adjust(x,dict(
       inhale=[(.094,0),(.203,.17),(.26,.44),(.385,.626),(.474,.618),(.555,.721),
               (.63,.769),(.707,.627),(.8,.406),(.91,.172),(1.019,.0)],
       nasal=[(.17,.317),(.344,.179),(.521,.259),(.664,.187),(.877,.234)],
       intake=[(.155,49),(.258,57),(.386,83),(.526,77),(.654,79),(.772,61),(.873,62),(1.04,41)],
       air=[(.141,.76),(.857,.865),(1.36,noise), (2.218,1.12*noise),(3.25,.98*noise),
            (5.355,1.201*noise),(6.625,.86*noise),(8.93,1.096*noise),(9.64,1.319*noise),(11.31,noise)],
       corner=[(0,.095),(1.04,.17),(1.498,.46),(1.816,.38),(2.197,.175),(3.316,.095),
               (4.55,.123),(5.196,.291),(5.66,.193),(6.474,.071),(7.21,.104),
               (8.678,.192),(9.16,.34),(9.574,leak),(9.993,leak*1.48),
               (10.168,leak*1.31),(10.672,leak*1.48),(11.051,leak*.92),(11.569,.134)],
       shear=[(0,.765),(1.346,1.113),(2.16,1.252),(3.538,.97),(4.555,.816),(5.204,1.183),
              (6.735,.795),(8.529,.954),(9.37,1.294),(10.222,1.236),(10.834,1.074)],
       eddy=[(0,1.),(2.711,.939),(5.277,1.112),(6.54,.813),(8.49,.978),(9.766,1.241),(10.89,.856)],
       sway=1.23,azimuth=[(0,-4.2),(1.882,-5.6),(3.52,-5.1),(5.233,-6.1),(6.65,-3.8),
                          (8.114,-3.14),(9.523,-4.3),(11.312,-6.4)],
       aim=[(0,-23.),(1.851,-16.),(3.265,-12.),(4.19,-12.5),(5.518,-18.),
            (6.738,-10.4),(7.948,-9.4),(9.362,-15.3),(10.381,-18.4),(11.684,-24.)],
       gain=2.37,decay=.493))
    length=8.33+.61/speed
    t0=length+stretch*.835
    t1=t0+stretch*fading
    t2=t1+stretch*.612
    grid=[(0,0),(.851,.807),(1.047,1.043),(1.919,1.923),(2.593,2.43),(3.534,3.516),
          (4.585,4.21),(5.227,5.182),(6.12,5.891),(7.03,6.726),(8.124,8.041),
          (length,8.916),(t0,9.393),(t1,9.637),(t2,9.904),(t2+.329,10.395),(t2+1.59,11.84)]
    return remap(x,grid,t2+1.974)
def times(y,z):
    y=y.mean(axis=1).astype(float)
    n=len(y)//960
    def flat(x):return x[:n*960].reshape(-1,960)
    t=(np.arange(n)+.5)*.02
    def env(x):return db(gaussian_filter1d(flat(x.astype(float)).std(1),2.1))
    mouth=env(z[:,4]);ear=env(y)
    def pos(thr):
        hit=np.flatnonzero(mouth>thr)
        return t[hit[0]],t[hit[-1]]
    attack,release=pos(34)
    aa,rr=pos(55)
    core=(t>3.43)&(t<8.83)
    pause=mouth[core].min()
    pressure=ear[core].max()
    f=features(y[:int(1.13*fs)],fs)
    return np.array([attack,aa-attack,release,release-rr,pause,
            pressure,ear[core].min(),ear[abs(t-release)<.16].min(),abs(y).max(),
            f[0],f[2],f[5],z[-1,12]])
def try_one(i,x,seed,name):
    y,z=synth(x,seed,True)
    if name:sf.write('lab/cache/'+name+str(i)+'.wav',y,fs,subtype='PCM_24')
    t=times(y,z)
    y=y.mean(1)
    m=measure(y[round(6.228*fs):round(7.65*fs)])
    return (('%2d  '%i)+' '.join(('%5.2f'%n if abs(n)<15 else '%4d'%n) for n in t)
            +' | '+' '.join('%d'%n for n in m['harm'][:7])) if m else 'none'
def suite(rows,name,workers=6):
    print('    start bloom release tail trough peak quiet hiss peak inhale duration centroid litres | H',flush=True)
    with ThreadPoolExecutor(workers) as p:
        for row in p.map(lambda task:try_one(*task,name),rows):print(row,flush=True)
def contrasts(players=(1,11),seed=86719):
    trials=[{},dict(fading=.741,end=.911,settle=-.021,slope=.929),
        dict(fading=1.,leak=.89,stretch=1.1,settle=.016,open=1.2),
        dict(fading=.756,reach=1.2,heat=.863,release=.879,end=.795,rise=.965),
        dict(fading=.6,reach=.68,stretch=1.32,leak=1.216,release=.916,rise=.939),
        dict(fading=.858,stretch=.967,leak=.91,open=1.16,reach=1.48,heat=.96,end=1.255)]
    a=ensemble()
    return [(j+len(trials)*k,close(a[n],**opt),seed) for k,n in enumerate(players) for j,opt in enumerate(trials)]
if __name__=='__main__':suite(contrasts(),'closeup')

def trace(body,lip=1.47,drift=.032,fog=.8,shed=.25,duration=1.,**opts):
    v=dict(fading=.756,reach=1.2,heat=.863,release=.879,end=.795,rise=.965)
    x=close(body,**{**v,**opts})
    t=np.arange(len(x))*.001
    def shape(seq):return interpolate(seq,t)
    def set(k,y):x[:,P.index(k)]=y
    def get(k):return x[:,P.index(k)]
    # Let the corners relax before the end of the last phrase. Release
    # effort through an open embouchure into the rest, without a tongue stop.
    f=shape([(8.35,0),(9.55,.446),(10.34,1.)])
    set('corner',get('corner')*(1.-f)+f*shape([(8.48,.14),(9.47,.42*lip),(10.23,.724*lip),
                        (10.656,.955*lip),(10.94,lip),(11.218,.937*lip),
                        (11.55,.883*lip),(12.23,.22*lip),(12.86,.117)]))
    set('gap',get('gap')+shape([(8.55,0),(9.617,.4*drift),(10.424,drift),(10.975,drift*.575),
                              (11.51,0)]))
    set('air',get('air')*(1.+(fog-1.)*shape([(9.97,0),(10.5,.072),(10.813,.434),(11.34,1.),(11.935,.94)])))
    set('pressure',get('pressure')*(1.-shed*shape([(10.27,0),(10.654,.126),(10.969,.318),
                                        (11.287,.791),(11.697,1.)])))
    set('vibrato',get('vibrato')+shape([(8.59,0),(9.176,.02),(9.551,.034),(10.79,0)]))
    if duration!=1:
        x=remap(x,[(0,0),(7.,7.),(8.5,8.5),(8.5+2.5*duration,11.),
                    (10.541+2.5*duration,13.1)],10.62+2.5*duration)
    return x
def relax():
    trials=[{},dict(lip=.69),dict(lip=2.55),dict(lip=1.83,drift=-.028),dict(lip=2.01,fog=.964,shed=.143),dict(lip=1.71,shed=.324,drift=.079)]
    return [(i*6+j,trace(ensemble()[k],**v),86719) for i,k in enumerate((1,11)) for j,v in enumerate(trials)]

def players():
    return json.loads(Path('data/players.json').read_text())
def eclipse(p=0,lateral=2.43,breath=.982,help=.09,ripple=1.,hold=1.,weight=1.,root=1.,rim=.07,
            scale=1.,reach=1.145,press=1.,distance=.914,rise=1.,gain=2.92,**other):
    body=players()[p] if isinstance(p,int) else p
    x=trace(body,lip=lateral,drift=.011,reach=reach,heat=.918,rise=rise)
    t=np.arange(len(x))*.001
    def around(seq):return interpolate(seq,t)
    adjust(x,dict(air=breath,shear=1.09,eddy=.854,gain=gain,distance=distance,motion=1.164*ripple))
    x[:,P.index('pressure')]*=press*around([(1.21,1.),(4.32,1.),(4.87,1.+.76*help),(5.203,1.+help),
        (5.492,1.+.68*help),(6.65,1.),(7.91,1.),(9.42,root),(10.468,hold),(11.258,hold),(11.721,1.)])
    x[:,P.index('hz')]+=around([(0,0.),(2.192,-1.127),(2.95,.57),(3.666,.186),(4.313,-2.41),
                                  (4.794,-1.35),(5.242,.26),(5.992,.485),(6.753,-.485),(7.673,-.728),
                                  (8.415,.554),(9.16,-.183),(9.558,-1.6),(10.16,.387),(11.45,-1.12)])*scale
    x[:,P.index('corner')]+=around([(0,0.),(1.59,.216),(2.58,rim),(4.23,.062),(5.12,.289),(6.10,.137),
                                     (7.063,.032),(8.927,.416),(10.07,.138),(10.723,.018),(11.99,0.)])
    x[:,P.index('gap')]+=around([(0,0.),(1.899,.075),(2.399,.032),(2.843,0.),(4.85,-.014),
                   (5.114,-.01),(5.73,.014),(6.521,.013),(7.99,-.017),(8.917,0.),(9.973,.011),
                   (10.75,.074*weight),(11.092,.060*weight),(11.42,-.065),(11.719,-.14),(12.5,.03)])
    adjust(x,other)
    return x
def screen():
    trials=[{},dict(help=.154),dict(lateral=2.88,breath=1.225,ripple=1.22,weight=1.36,rim=.366),
        dict(hold=1.1,weight=.32,root=.911,lateral=2.731),dict(hold=.923,weight=-.52,reach=1.39),
        dict(lateral=2.38,help=.167,scale=1.9,ripple=1.26,reach=1.521),dict(help=.186,weight=2.35,root=.89,breath=1.327),
        dict(help=.056,weight=.142,root=.986,reach=.746,ripple=.886),
        dict(lateral=1.5,help=.181,breath=1.229,rim=.695,press=.937,reach=1.567)]
    return [(j,eclipse(**v),86719) for j,v in enumerate(trials)]

def first_air(**over):
    # A single straight tube, one player, just enough pressure to keep
    # the note alive through a very quiet first valley.
    x=eclipse(**{**dict(lateral=2.688,help=.13,scale=1.56,ripple=1.207,
             reach=1.393,root=.916,hold=1.049,weight=.328,breath=1.053),**over})
    x[:,P.index('inhale')]*=.902
    return x

def variations():
    seeds=[86719,488231,18473,2828059,1159093,367381,4803259,301277]
    return [(i,first_air(),s) for i,s in enumerate(seeds)]

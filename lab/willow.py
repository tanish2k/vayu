"""Design an original cylindrical two-register woodwind with a vent
and 18 chromatic holes. Upper notes use a small opening of the first tone
hole or the dedicated register key. All pitches are concert pitches."""
from reed import *
from touch import live_render,feel
import json
mouth={**cane,'caneArea':140,'caneHz':2050.,'throat':5.44,'quality':3.33,'width':14.1,'gain':.302,'aim':67,'vibrato':.026,'motion':.66,'air':.95}
stock=layout([43,134.8,148.1,162.2,177.3,191.8,207.4,224.3,241.7,259.6,279.3,299.4,321.3,343.7,367.2,392.4,419.1,447.2,478.3,525.4])
stock={**mouth,**stock,'vent0':1.55,'holes':1,'horn':0}
def simple(n,st=1,amt=1):
    r=(n-50)/18.
    h=(n-69)/13.
    pads=finger(n,stock)
    if 69<=n<=74:
        pads.update(lift0=0.,lift1=.133-(n-69)*.009)
    elif n>74:
        pads['lift0']=np.interp(n,[75,76,77,79,82],[.38,.44,.57,.89,.97])
    ht=n>=69
    u=(st-1)
    delta=np.interp(n,[50,62,68,69,72,74,76,79,82],[0,.02,-.036,.015,.045,.118,.074,.12,.237])
    force=.388+delta-u*.025
    # The player can control the effective gap in addition to bracing the reed.
    gap=[.236,.437,.635][st]-(.026+.043*h if ht else 0.)
    fraction=[.575,.654,.781][st]+(.085 if ht else .0)
    if ht and st==0:fraction=.728
    gap=max(.118,gap*amt)
    pressure=gap*11500*(1+.54*(force-.4))*fraction
    return {**pads,'pressure':pressure,'jaw':force,'gap':gap+.52*(force-.4),
            'tongue':.45+.14*(h if ht else r)+.09*ht,'vibrato':.031,'air':1.02}
def single(n,st=1,amt=1,seed=243519,duration=.62,pose=simple,**over):
    p={**pose(n,st,amt),**over}
    return synth(score(duration,**p),seed=seed,diag=True)
def metrics(y,z):
    y=y.mean(1).astype(float)
    a,d=spectrum(y,fs)
    f=pitch(a,d)
    pc=z[:,4].std()
    if pc<14 or f<1:return np.array([0,db(y.std()),pc,0,0,0,0,0,0,0,0])
    h=db(np.interp(np.arange(1,7)*f/d,np.arange(len(a)),a)/max(a))
    w=np.arange(len(a))*d
    c=(w@np.square(a))/np.sum(np.square(a))
    band=db(np.linalg.norm(a[w>4000])/np.linalg.norm(a))
    return np.array([f,db(y.std()),pc,c,band,*h])
def runone(job):
    n,st,amt,seed,duration,pose,over=job
    y,z=single(n,st,amt,seed,duration,pose,**over)
    return metrics(y[-7660:],z[-7660:])
def trials(ns=range(50,83),styles=range(3),amt=1.,seed=243519,duration=.62,pose=simple,quiet=False,**over):
    arr=[(n,st,amt,seed,duration,pose,over) for n in ns for st in styles]
    with ThreadPoolExecutor(8) as pool:data=np.array(list(pool.map(runone,arr))).reshape(len(ns),len(styles),-1)
    if not quiet:
        print('n     cents    dB  cup rms   CoG   upper   H2   H3')
        for n,can in zip(ns,data):
            print('%d '%n+' | '.join('%6d %4.0f %5d %5d %4.0f %4d %4d'%(round(cents(n,d[0])),*d[1:5],int(d[6]),int(d[7])) for d in can))
    return data
if __name__=='__main__':trials()

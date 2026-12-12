"""Understory. Original study for Willow, one breath and two registers."""
from willow import *
from phrases import Player,keys
class ReedPlayer(Player):
    def __init__(self,duration,first,style=1,seed=53713,**args):
        self.style=style
        self.x=score(duration,**{**pose(first,style),**args,'pressure':0.,'vibrato':0.})
        self.events=np.full(len(self.x),-999,dtype=np.int32)
        self.seed=seed
        self.prev=-1.
        self.times=[]
    def key(self,t,dur,n,amp=1.,st=None,attack=.078,lead=0.,release=.413,art=.44,reach=.0,vib=.085,dip=.0,pulse=4.79,
            bend=None,bloom=.053,relax=.049):
        st=self.style if st is None else st
        p=pose(n,st)
        a=round(t*1000);b=round((t+dur)*1000)
        early=max(0,a-round(1000*min(.12,max(0.,t-self.prev-.48))))
        for k,v in willow['notes'][st][n-50].items():
            if k=='pressure':self.x[a:b,keys.index(k)]=v*amp
            else:self.place(k,early,v)
        self.events[a]=n;self.events[b]=0
        self.times.append((a,b,n))
        for k,v in dict(attack=1000*attack,release=1000*release,tonguing=art,leadIn=1000*lead).items():self.place(k,a,v)
        self.line('pressure',t,dur,[(0,1),(.17,1-.52*dip),(.4,1.-dip),(.7,1.+bloom),(.84,1.+bloom*.6),(1.,1.-relax)],'multiply')
        self.line('gap',t,dur,[(0,0.),(.31,-dip*.16),(.73,.26*bloom),(1,-.08*relax)],'add')
        self.line('tongue',t,dur,[(0,.018),(.15,.045),(.68,-.026),(1,-.05)],'add')
        self.line('vibrato',t,dur,[(0,vib*.38),(.28,.41*vib),(.61,vib),(.92,vib*.76),(1.,vib*.48)])
        self.line('pulse',t,dur,[(0,pulse-.13),(.66,pulse),(1.,pulse+.26)])
        self.place('vibrato',b,vib*.48)
        if bend is None:bend=[(0,reach),(.36,.11),(.48,-.086),(.88,.02),(1.,.18)]
        self.line('freeSpan',t,dur,bend,'add')
        self.prev=t+dur
def leaf():
    g=ReedPlayer(23.19,50,0,air=1.19,motion=.81,room=.439,aim=64,decay=.86,space=5.38,distance=.86,
        azimuth=5,sway=.85,shaping=.854,gain=.451)
    g.intake(.137,.879,.697)
    g.key(1.147,2.181,50,1.058,attack=.185,lead=.166,art=.102,vib=.116,dip=.047,reach=.28,relax=.016,bloom=.135)
    g.key(3.328,.634,57,1.12,vib=.099,bloom=.063)
    g.key(3.962,.479,58,1.12,vib=.066,relax=.014)
    g.key(4.441,1.482,53,1.03,release=.943,dip=.067,vib=.151,pulse=4.47)
    g.intake(6.954,.547,.52)
    g.key(7.793,.384,55,1.01,1,art=.48,attack=.054)
    g.key(8.177,.294,57,1.016,1,vib=.076)
    g.key(8.471,1.416,62,.974,1,dip=.078,vib=.097,reach=.74,bloom=.122,release=.136)
    g.key(10.108,.648,65,.997,1,attack=.065,vib=.11)
    g.key(10.756,.37,67,1.055,1)
    g.key(11.126,.977,69,.972,1,vib=.115,relax=.095)
    g.key(12.103,.53,72,.933,1)
    g.key(12.633,1.182,70,1.021,1,dip=.086,release=.688,vib=.135,pulse=5.)
    g.intake(14.744,.617,.596)
    g.key(15.615,.735,74,1.035,0,art=.286,attack=.107,vib=.098)
    g.key(16.350,.176,76,1.026,0)
    g.key(16.526,.875,72,1.093,0,vib=.139,dip=.046)
    g.key(17.401,.41,69,1.032,0,vib=.062)
    g.key(17.811,.594,65,.997,0)
    g.key(18.405,.325,62,1.067,0)
    g.key(18.73,2.516,57,1.07,0,dip=.085,reach=-.08,vib=.134,pulse=4.61,bloom=.121,relax=.079,release=1.017)
    g.line('aim',0.,23.,[(0,74),(.145,63),(.25,71),(.42,54),(.58,71),(.67,62),(.83,67),(1.,75)])
    return g
if __name__=='__main__':leaf().listen('limb-song')

"""Original performance studies. Times in seconds. All pitch change comes
from lip movement, air and valve routes through one persistent instrument."""
from play import *
class Music:
    def __init__(self,seconds,style,initial,room=.48,air=.94,gain=.18,motion=.75,distance=.92):
        self.x=score(seconds,**{**gesture(initial,style),'pressure':0,'air':air,'room':room,'motion':motion,'distance':distance,'vibrato':.0,'gain':gain})
        self.style=style
        self.prev=-1
    def line(self,k,start,duration,points,blend='write'):
        j=keys.index(k)
        first=max(0,round(1000*start))
        end=min(len(self.x),round(1000*(start+duration)))
        if end<=first:return
        a,b=np.array(points).T
        t=(np.arange(first,end)-start*1000)/(duration*1000)
        y=PchipInterpolator(a,b)(np.clip(t,a[0],a[-1]))
        if blend=='add':self.x[first:end,j]+=y
        elif blend=='multiply':self.x[first:end,j]*=y
        else:self.x[first:end,j]=y
    def breathe(self,t,duration=.7,intensity=.72):
        self.line('inhale',t,duration,[(0,0),(.17,.42*intensity),(.43,.93*intensity),(.64,intensity),(.9,.24*intensity),(1.,0)])
    def note(self,t,dur,n,amp=1., *,vib=.11,accent=.2,fall=0.,attack=.07,release=.12,bend=0.,style=None,pulse=5.,dip=0.):
        r=recipe(n,self.style if style is None else style)
        v=r['settings']
        pose=t-min(.122,max(0.,t-self.prev)*.76)
        for k,z in v.items():
            if k!='pressure':self.x[round(pose*1000):,keys.index(k)]=z
        p=round(t*1000);end=round((t+dur)*1000)
        effort=amp*v['pressure']
        self.x[p:end,keys.index('pressure')]=effort
        self.line('pressure',t,dur,[(0,.96+accent*.18),(.18,1+accent*.13),(.42,.985),(.65,1.-dip),(.86,1.04-dip*.63),(1,.91-dip*.67)],'multiply')
        if attack:
            self.line('pressure',t,min(dur*.44,attack),[(0,.0),(.48,.71),(1,1)],'multiply')
            if accent:self.line('seal',t,.027,[(0,accent*.76),(.21,accent),(.53,accent*.35),(1,0)])
        if release:
            self.line('pressure',t+dur-min(release,dur*.76),min(release,dur*.76),[(0,1),(.58,.51),(1,0)],'multiply')
        self.line('vibrato',t,dur,[(0,.018),(.34,vib*.26),(.69,vib),(.91,vib*.75),(1,.016)])
        self.line('pulse',t,dur,[(0,pulse-.21),(.65,pulse),(1,pulse+.43)])
        self.line('hz',t,dur,[(0,1-bend),(.12,1-.28*bend),(.26,1.003),(.51,.996),(.77,1.003),(.91,1-fall*.27),(1,1-fall)],'multiply')
        comp=1+r['flex']*(amp-1)
        self.x[p:end,keys.index('hz')]*=comp
        self.line('gap',t,dur,[(0,.018 if attack else 0),(.24,-.012),(.62,.015),(.82,.009),(1,.085 if release else 0)],'add')
        self.line('tongue',t,dur,[(0,.02),(.37,.0),(.82,-.046),(1,-.074)],'add')
        self.prev=t+dur
def blue():
    a=Music(17.9,0,65,gain=.235,motion=.63,room=.5,distance=.89)
    a.breathe(.17,.68,.65)
    a.note(1.09,1.69,65,1.08,vib=.26,bend=.044,accent=.1,attack=.25,release=0,dip=.083)
    a.note(2.78,.42,63,.94,vib=0,attack=0,release=0)
    a.note(3.2,.39,60,1.,attack=0,release=.084)
    a.note(3.72,1.89,58,1.04,accent=.37,vib=.29,fall=.073,attack=.046,release=.61,dip=.136)
    a.breathe(5.92,.64,.54)
    a.note(6.72,.42,60,1.01,bend=.024,accent=.55,attack=.053,release=0)
    a.note(7.14,.25,65,.94,vib=.03,attack=0,release=0)
    a.note(7.39,1.73,67,1.09,vib=.269,bend=.015,accent=.27,attack=.021,release=0,dip=.076)
    a.note(9.12,.49,65,1.,attack=0,release=.065)
    a.note(9.72,.57,63,1.,accent=.4,release=0)
    a.note(10.29,1.16,62,.96,attack=0,vib=.18,fall=.054,release=.36)
    a.breathe(11.73,.72,.61)
    a.note(12.59,.65,58,.96,accent=.2,bend=.051,release=0)
    a.note(13.24,.52,60,1.015,attack=0,release=0)
    a.note(13.76,2.96,65,1.052,attack=0,vib=.34,dip=.124,release=.96,fall=.06)
    return a.x
def arc():
    a=Music(11.6,1,58,gain=.193,motion=.69,room=.51)
    a.breathe(.06,.62,.75)
    a.note(.89,.88,58,1.04,accent=.57,attack=.035,release=0)
    a.note(1.77,.64,62,1.04,attack=0,release=0)
    a.note(2.41,.36,65,.92,attack=0,release=0)
    a.note(2.77,1.92,70,1.02,attack=0,release=.34,vib=.274,dip=.137,pulse=5.23)
    a.breathe(4.81,.43,.43)
    a.note(5.36,.69,69,.95,accent=.62,release=0)
    a.note(6.05,.52,67,.92,attack=0,release=.09)
    a.note(6.65,.295,65,.92,attack=.034,accent=.67,release=0)
    a.note(6.945,.27,62,.9,attack=0,release=0)
    a.note(7.215,1.03,60,1.02,attack=0,vib=.19,release=.23)
    a.note(8.58,2.099,58,.89,accent=.07,attack=.23,release=.63,vib=.31,fall=.064)
    return a.x
if __name__=='__main__':
    for name,fn in [('blue',blue),('arc',arc)]:
        y,z=synth(fn(),diag=True)
        print(name,'peak',np.max(abs(y)),'raw',z[:,14].max(),'L left',z[-1,12])
        sf.write('lab/cache/'+name+'.wav',y,fs,subtype='PCM_24')

"""Sparse performance events and continuous controls for the live player."""
from touch import *
from music import Music
class Player(Music):
    def __init__(self,duration,first=58,style=0,seed=13817,**pose):
        super().__init__(duration,style,first)
        self.events=np.full(len(self.x),-999,dtype=np.int32)
        self.seed=seed
        self.times=[]
        for k,v in {**feel[style],**pose}.items():self.x[:,keys.index(k)]=v
    def place(self,k,ms,v):
        self.x[ms:,keys.index(k)]=v
    def enter(self,t,dur,n,amp=1.,st=None,start=.146,end=.634,v=.12,voice=1.,lead=0.,
              tongue=.175,sustain=1.,tilt=None,bend=None,into=0.0,swivel=0,pre=None,rate=4.54):
        st=self.style if st is None else st
        a=round(1000*t);b=round(1000*(t+dur))
        pose=recipe(n,st)
        connected=abs(self.prev-t)<.002
        # The fingers can find a note before the breath reaches the lips.
        ahead=0 if connected else min(.124,max(0.,(t-self.prev-.46))*.7)
        if pre is not None:ahead=pre
        for k,val in pose['settings'].items():
            if k=='pressure':
                self.x[a:b,keys.index(k)]=val*amp
            elif k=='hz':
                self.place(k,a,val*(1+pose['flex']*(amp-1)))
            else:
                self.place(k,a-round(1000*ahead) if k.startswith('valve') or k=='loop3' else a,val)
        for k,z in dict(attack=start*1000,release=end*1000,tonguing=tongue,voiceOn=voice,
                        leadIn=lead*1000,support=sustain).items():self.place(k,a,z)
        self.events[a]=n; self.events[b]=0
        self.times.append((a,b,n))
        self.line('pulse',t,dur,[(0,rate-.12),(.44,rate-.043),(.8,rate+.174),(1,rate+.61)])
        self.line('vibrato',t,dur,[(0,v*.14),(.17,v*.07),(.48,v*.6),(.75,v),(.915,v*.87),(1,v*.61)])
        self.place('vibrato',b,.61*v)
        if tilt is None:tilt=[(0,1),(.26,.986),(.6,1.038),(.84,1.),(1,.96)]
        if bend is None:bend=[(0,into),(.379,-.002),(.59,.0015),(.88,.004),(1,swivel)]
        self.line('pressure',t,dur,tilt,'multiply')
        self.line('hz',t,dur,[(at,1+x) for at,x in bend],'multiply')
        if abs(bend[-1][1])>.002:self.line('hz',t+dur,.218,[(0,1+bend[-1][1]),(1,1)],'multiply')
        self.prev=t+dur
    def intake(self,t,duration=.7,intensity=.72):
        self.breathe(t,duration,intensity)
        self.events[round(t*1000)]=-2
    def take(self,identity,name,notes,patch='bb'):
        from export import clip
        c=clip(identity,name,notes,patch,self.x,self.seed)
        c['touches']=[[int(i),int(n)] for i,n in enumerate(self.events) if n!=-999]
        return c
    def audio(self):return live_render(self.x,self.events,self.seed)
    def listen(self,name,details=True):
        y,z=self.audio()
        print('Peak %.4f  ear %.1f dB  before %.3f  remaining %.2f L'%(np.max(abs(y)),db(y.std()),z[:,14].max(),z[-1,12]))
        sf.write('lab/cache/'+name+'.wav',y,fs,subtype='PCM_24')
        if details:
            for a,b,n in self.times:
                pitch=hz(z[max(a*48,b*48-6300):b*48,0])
                off=1200*np.log2(max(pitch,.01)/hz_of(n))
                print('%5d %d %+.1f c %5.1f dB  %.0f Hz'%(a,n,off,db(y[a*48:b*48].std()),pitch))
        return y,z
def window():
    g=Player(25.94,62,air=1.13,gain=.315,motion=.783,room=.414,decay=.79,space=5.9,
             distance=.932,aim=24,azimuth=-8,sway=.94,hardware=.76,shaping=.84)
    g.intake(.21,.72,.53)
    g.enter(1.117,1.95,62,.98,v=.277,lead=.165,start=.19,tongue=.096,
            tilt=[(0,1),(.16,.945),(.37,.986),(.52,.94),(.81,1.117),(1,1.028)],
            bend=[(0,-.018),(.19,-.002),(.42,-.01),(.79,.012),(1,.003)])
    g.enter(3.067,.213,63,1.01,v=.035)
    g.enter(3.280,.54,65,1.041,v=.086)
    g.enter(3.82,1.164,60,1.024,v=.197,end=.596,swivel=-.026)
    g.intake(5.58,.417,.443)
    g.enter(6.272,.488,58,1.073,v=.055,start=.08,tongue=.54)
    g.enter(6.76,.275,60,.993,v=.063)
    g.enter(7.035,.447,62,.949,v=.103,end=.113)
    g.enter(7.61,.88,60,1.045,v=.182,start=.068,tongue=.42,end=.829,sustain=.87)
    g.intake(9.65,.811,.59)
    g.enter(10.733,1.793,67,1.073,v=.243,start=.226,lead=.163,voice=.875,
           tilt=[(0,.926),(.16,.963),(.57,1.014),(.84,1.088),(1,1.04)])
    g.enter(12.526,.671,65,.967,v=.087,into=-.012)
    g.enter(13.197,1.512,62,1.025,v=.282,end=.236,rate=5.)
    g.enter(14.972,.691,60,.977,v=.097,start=.068,tongue=.39)
    g.enter(15.663,.37,58,1.016,v=.033)
    g.enter(16.033,1.193,55,.985,end=.746,swivel=-.025,v=.14)
    g.line('letGo',16.,2.2,[(0,.57),(.29,1.),(.93,1.),(1.,.57)])
    g.intake(18.352,.693,.618)
    g.enter(19.415,.646,58,.965,start=.101,lead=.137,tongue=.108)
    g.enter(20.061,.307,60,1.05,v=.06)
    g.enter(20.368,3.312,62,1.023,v=.345,rate=4.68,end=1.068,sustain=1.,
        tilt=[(0,.96),(.17,.98),(.31,.927),(.56,1.111),(.67,1.087),(.83,1.),(1,.963)],
        bend=[(0,-.024),(.12,-.006),(.47,.018),(.72,.005),(.87,-.004),(1,-.002)])
    g.line('aim',.0,25.9,[(0,25),(.17,18),(.32,29),(.38,21),(.441,14),(.711,28),(.881,13),(1,32)])
    g.line('azimuth',.0,25.9,[(0,-7),(.12,-8),(.4,-4),(.68,-6.5),(.79,-8),(1,-8.9)])
    g.line('letGo',23.,2.,[(0,.57),(.26,.13),(1.,.21)])
    return g
if __name__=='__main__':window().listen('window')

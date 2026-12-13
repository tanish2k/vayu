// Compile the same solver with the physical return lead and additional
// read-only observations. No renderer or wall clock enters this module.
#ifndef COMPARE_STRAIGHT
#define SOTTO_RETURN_LEAD
#define SOTTO_TURNED
#ifndef COMPARE_LUMPED
#define SOTTO_DRILLED
#endif
#endif
#define SOTTO_FLUX
#include "Voice.h"
namespace sotto {
struct Branches {
    static constexpr int stride=80, bins=32, summary=3*stride, bores=summary+8;
    static constexpr int streams=bores+128, cup=streams+128, shortFlow=cup+34;
    static constexpr int edges=shortFlow+24, physiology=edges+6, common=physiology+16, walls=common+6;
    static constexpr int sinus=walls+Airway::N+Airway::Nose::common+2*Airway::Nose::paired, lung=sinus+8, chrono=lung+18, aperture=chrono+2, beam=aperture+1, history=1024, regular=beam+1+history;
#ifdef SOTTO_CAVITY
    static constexpr int size=regular+2*Bell::Cavity::modes;
#else
    static constexpr int size=regular;
#endif
    // One time coordinate for a moving valve, tongue, duct and lip.
    // The fast part of a strike lasts about 10 ms. Read its measured
    // history at 1/8 speed. Rejoin the live view once it has settled.
    struct Motion {
        static constexpr int N=2048;
        double previous[4]{},lag{};
        int still{},events{};
        bool ready=false;
        void observe(const Branches &b,const Voice &v){
           double p[4]={b.x[70],b.x[stride+70],b.x[2*stride+70],v.human.tipSeal};
           int changed=0;
           for(int i=0;i<4;i++){
              if(ready&&fabs(previous[i]-p[i])>(i==3?.00046:.000017))changed|=1<<i;
              previous[i]=p[i];
           }
           ready=true;
           if(changed){
              events|=changed;
              still=0;
           }else if(events)still++;
           if(events){
              lag=fmin(lag+.875,N-3.);
              if(still>lag+28.){lag=0;events=0;}
           }
        }
        void stamp(float *out)const{
           out[chrono]=lag/12000.;out[chrono+1]=events;
        }
    };
    float x[size];
    #include "Moments.inc"
    // This read happens after a write. tap(1) is the present sample.
    // At sub-sample delays the centred interpolator would require a
    // future value. Use the closest two samples there.
    template<int N>
    static double at(const Delay<N> &l,double s){
        return s<=1.?mix(l.tap(1),l.tap(2),s):l.read(1.+s);
    }
    template<int N>
    static void line(const Delay<N> &r,const Delay<N> &l,double d,double t,
                     double z,float &pressure,float &flow){
        double a=at(r,t*d),b=at(l,(1.-t)*d);
        pressure=float(a+b);flow=float(1000.*(a-b)/z);
    }
    template<int N,int Step>
    static void mesh(const Mesh<N,Step> &h,int j,float &pressure,float &flow){
        auto a=h.forward[h.slot][j],b=h.back[h.slot][j];
        pressure=float(a+b);flow=float(1000.*(a-b)*area(h.radial[j])/(rho*c));
    }
    void sample(const Voice &voice){
        x[chrono]=x[chrono+1]=0;
        const auto &s=voice.s;
        const Pipe &p=s.pipe;
        const auto &h=p.horn;
        const auto &l=s.lips;
        const auto &t=s.tract.air;
        float *a=x+summary;
        a[0]=p.delay;a[1]=p.flared?h.post:0;
        a[2]=h.leadEnd;a[3]=h.returning;a[4]=p.flux()*1000.;
        a[5]=p.incident;a[6]=p.straightBack;a[7]=p.z;
        float *e=x+physiology;
        e[0]=s.cup.pc;e[1]=s.tract.mouth;e[2]=1000.*l.flow;
        e[3]=1000.*l.mouthFlow;e[4]=1000.*l.sweep;e[5]=1000.*l.storage;
        e[6]=l.portPower;e[7]=l.jetPower;e[8]=l.tissuePower;
        e[9]=l.openFraction;e[10]=l.touchForce*1000.;
        e[11]=voice.human.emb.arch;e[12]=voice.human.emb.lean;
        e[13]=t.node[t.tip].areaMM;
        e[14]=p.flared||!p.ported?128:0;
        x[aperture]=p.flared&&h.exterior?float(h.bell.pressure()):0;
        // Copy the incident wave at the bell inlet at this exact time.
        // The view can reconstruct any point from its radiation kernel
        // without sampling this instrument again or executing on this thread.
        x[beam]=0;
#ifdef SOTTO_CAVITY
        __builtin_memset(x+regular,0,(size-regular)*sizeof(float));
#endif
        if(p.flared&&h.exterior&&h.bell.portion>=1.){
            const Bell &bell=h.bell;
            x[beam]=bell.now==Bell::concert?2:bell.now==Bell::standard?3:4;
#ifdef SOTTO_TURNED
            if(bell.now==Bell::spun)x[beam]=1;
#endif
#ifdef SOTTO_CAVITY
            const auto &m=bell.cavity;
            if(m.weights){
                x[beam]=float(4+m.which);
                __builtin_memcpy(x+regular,m.film[m.cursor],sizeof(m.film[0]));
            }
#endif
            __builtin_memcpy(x+beam+1,bell.input+bell.head,history*sizeof(float));
        }else __builtin_memset(x+beam+1,0,history*sizeof(float));
        e[15]=s.cup.detailed?17:0;
        // Signed wall displacement, mm. Not included in areaMM, which
        // is the resting area after voluntary motion, in square mm.
        int site=walls;
        const auto &nose=t.nose;
        for(const auto &cell:t.node)x[site++]=s.tract.distributed?float(cell.D*1000.):0;
        for(const auto &cell:nose.duct)x[site++]=nose.active?float(cell.D*1000.):0;
        for(const auto &cell:nose.left.tube)x[site++]=nose.active?float(cell.D*1000.):0;
        for(const auto &cell:nose.right.tube)x[site++]=nose.active?float(cell.D*1000.):0;
        auto cavity=[&](const Airway::Nose::Sinus &vol){
           x[site++]=nose.active?float(vol.P):0;x[site++]=nose.active?float(vol.q*1000.):0;
        };
        cavity(nose.left.maxillary);cavity(nose.left.sphenoid);
        cavity(nose.right.maxillary);cavity(nose.right.sphenoid);
        const auto &chest=voice.human;
        const double bodyVolume=(chest.volume+1.25)*101325./(101325.+fmax(0.,chest.alveolar));
        x[lung]=chest.exertion;x[lung+1]=bodyVolume;x[lung+2]=chest.regulator;
        x[lung+3]=chest.target;x[lung+4]=s.tract.inlet*1000.;
        x[lung+5]=t.vent.alpha;x[lung+6]=t.vent.v;x[lung+7]=nose.active?nose.velocity:0.;
        x[lung+8]=t.cheek;x[lung+9]=t.throat;
        x[lung+10]=chest.rim.velocity*1000.;x[lung+11]=chest.rim.areaMM;
        const auto &arm=chest.rim;
        x[lung+12]=arm.arm;x[lung+13]=arm.tendon;x[lung+14]=arm.lip;
        x[lung+15]=arm.load;x[lung+16]=chest.pulsePhase;x[lung+17]=chest.cavity;
        if(s.cup.detailed){
          for(int j=0;j<=Bowl::N;j++){
             const auto &k=s.cup.bowl.state[j];
             x[cup+j]=float(k.p);x[cup+17+j]=float(1000.*k.u);
          }
        }else for(int j=0;j<34;j++)x[cup+j]=0.f;
        float *pr=x+bores,*q=x+streams;
        if(!p.flared){
            for(int j=0;j<summary;j++)x[j]=0;
            for(int j=shortFlow;j<physiology;j++)x[j]=0;
            for(int j=common;j<walls;j++)x[j]=0;
            for(int j=0;j<128;j++){
              const double axial=(j+.5)/128.*(p.delay+(p.ported?p.board.length:0.));
              if(p.ported&&axial>=p.delay){
                pr[j]=p.board.observe(axial-p.delay);q[j]=0.f;
              }else line(p.forward,p.back,p.delay,axial/p.delay,p.z,pr[j],q[j]);
            }
            return;
        }
        for(int i=0;i<3;i++){
            const Valve &v=h.valves[i];
            float *o=x+stride*i;
#ifdef SOTTO_WINDOWS
            // Knots 4 / 5 and 26 / 27 coincide in space. Flow is
            // continuous. Pressure steps across each conducting window.
            // At either end use the actual incident wave after wall loss.
            auto drum=[](const Port &p){return 2.*p.incident+p.flow;};
            auto tap=[&](int j,double pressure,double flow){
                o[j]=float(pressure);o[j+bins]=float(1000.*flow/p.z);
            };
            tap(0,drum(v.left.loop),v.left.loop.flow);
            tap(4,drum(v.start.window),-v.start.window.flow);
            tap(5,v.start.pressure,-v.start.window.flow);
            tap(26,v.end.pressure,v.end.window.flow);
            tap(27,drum(v.end.window),v.end.window.flow);
            tap(31,drum(v.right.loop),-v.right.loop.flow);
            for(int k=1;k<4;k++){
#ifdef SOTTO_CONTOURS
                int l=2*k-2;
                tap(k,v.start.shape.field(l),v.start.shape.field(l+1));
                tap(k+27,v.end.shape.field(l),v.end.shape.field(l+1));
#else
                line(v.start.outward,v.start.inward,v.start.samples,k*.25,p.z,o[k],o[bins+k]);
                line(v.end.inward,v.end.outward,v.end.samples,k*.25,p.z,o[k+27],o[bins+k+27]);
#endif
            }
            for(int k=1;k<21;k++)line(v.longR,v.longL,v.slide(),k/21.,p.z,o[5+k],o[bins+5+k]);
#else
            for(int k=0;k<bins;k++)line(v.longR,v.longL,v.len,k/(bins-1.),p.z,o[k],o[k+bins]);
#endif
            o[64]=v.left.pressure;o[65]=v.right.pressure;
            o[66]=v.areaA;o[67]=v.areaB;
            o[68]=v.left.through.flow*1000./p.z;
            o[69]=v.left.loop.flow*1000./p.z;
            o[70]=v.pos;o[71]=v.speed;
#ifdef SOTTO_CONTOURS
            for(int j=1;j<7;j++){
                o[72+j]=float(v.bore.field(2*j-2));
                x[shortFlow+8*i+j]=float(1000.*v.bore.field(2*j-1)/p.z);
            }
#else
            for(int j=0;j<8;j++)line(v.shortR,v.shortL,v.direct,j/7.,p.z,o[72+j],x[shortFlow+8*i+j]);
#endif
#ifdef SOTTO_WINDOWS
            o[72]=float(drum(v.left.through));o[79]=float(drum(v.right.through));
            x[shortFlow+8*i]=o[68];
            x[shortFlow+8*i+7]=float(-1000.*v.right.through.flow/p.z);
#endif
            // From the two waves on the common side. Compare against
            // the independent sums of the two port flow measurements.
            x[common+2*i]=(v.left.pressure-2.*v.toLeft)*1000./p.z;
            x[common+2*i+1]=(2.*v.toRight-v.right.pressure)*1000./p.z;
            x[edges+2*i]=-v.right.through.flow*1000./p.z;
            x[edges+2*i+1]=-v.right.loop.flow*1000./p.z;
        }
        // Independent scales for the mouthpiece, lead, main slide, short
        // return and flare. A valve's long and direct branches are above.
        for(int j=0;j<20;j++){
            if(h.lined)mesh(h.entranceMesh,4*j+1,pr[j],q[j]);
            else mesh(h.lead,j,pr[j],q[j]);
        }
        for(int j=20;j<72;j++)
            line(p.forward,p.back,p.delay,(j-20)/51.,p.z,pr[j],q[j]);
        for(int j=72;j<80;j++)
            line(h.afterF,h.afterB,h.post,(j-72)/7.,p.z,pr[j],q[j]);
        double pressure[Bell::taps],flow[Bell::taps];
        if(h.exterior)for(int k=0;k<Bell::taps;k++){
            pressure[k]=h.bell.sample(Bell::views+k);
            flow[k]=1000.*h.bell.sample(Bell::views+Bell::taps+6+k);
        }
        for(int j=80;j<128;j++){
            double d=160.*(j-80+.5)/48.;
            if(!h.exterior)mesh(h.flare,(j-80)*80/48,pr[j],q[j]);
            else if(d<87.)mesh(h.branch,int(d),pr[j],q[j]);
            else {
               // Centreline pressure and disk-integrated volume
               // flow come from the same finite-element experiment.
               const double tap=d<=99.?(d-87.)/3.:4.+(d-99.)*(11./61.);
               const int k=int(tap);
               pr[j]=mix(pressure[k],pressure[k+1],tap-k);
               q[j]=mix(flow[k],flow[k+1],tap-k);
            }
        }
    }
    void write(float *out,const Branches &b,float w)const{
        if(!w){__builtin_memcpy(out,x,sizeof(x));return;}
        for(int i=0;i<size;i++)out[i]=x[i]+(b.x[i]-x[i])*w;
    }
};
}
#define SOTTO_OBSERVER Branches
#include "Bridge.cpp"
#ifdef SOTTO_RECITAL
#ifdef SOTTO_CAVITY
// Immutable geometry responses. init() builds a new Voice with no mute
// and no ringing state. A score may seat an insert before its first tick.
namespace {
#include "Inserts.inc"
}
EXPORT(mute) const float *mute(int which){
    if(which<1||which>3)return nullptr;
    auto &bell=player.s.pipe.horn.bell;
    auto h=inserts[which-1];
    bell.install(h);
    bell.portion=1.;
    bell.cavity.weights=h+Bell::size;
    bell.cavity.which=which;
    return h;
}
// Separate optional payload. The normal snapshot layout is unchanged.
EXPORT(ringing) const float *ringing(){
    const float *x=meter+222+count+Scope::airValues;
    return x[Branches::beam]>4?x+Branches::regular:nullptr;
}
#endif
// A fresh Voice defaults to the released instrument. The new musician
// and listener are requested only by scores that carry the new setting.
EXPORT(recital) void recital(int active){
    player.phrasing.enhanced=active!=0;
    player.studio.nearField(active!=0);
}
#endif
static_assert(222+count+Scope::airValues+Branches::size<=sizeof(meter)/sizeof(float));
EXPORT(both) void both(int active){
    scope.showColumn=scope.showPlayer=active>0;
    scope.motion={};scope.filmLength=scope.airLength=0;
}
namespace {
float levels[Branches::Moments::count];
}
EXPORT(metering) int metering(int active){
    bool on=active!=0;
    if(on&&!scope.moments.enabled)scope.moments.clear();
    scope.moments.enabled=on;
    return Branches::Moments::count;
}
EXPORT(measure) float *measure(){
    scope.moments.write(levels);
    return levels;
}
EXPORT(sensorCount) int sensorCount(){
    return 222+count+Scope::airValues+Branches::regular;
}

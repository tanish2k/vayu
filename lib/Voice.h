#pragma once
#include "Player.h"
#include "Studio.h"
#include "Respiration.h"
namespace sotto {
enum Index {
#define PARAM(name, v, lo, hi, ms) name,
#include "Controls.def"
#undef PARAM
    count
};
struct Controls {
    double v[count]={
#define PARAM(name, v, lo, hi, ms) v,
#include "Controls.def"
#undef PARAM
    };
    void set(int i,double x){
        static constexpr double lo[]={
#define PARAM(name, v, lo, hi, ms) lo,
#include "Controls.def"
#undef PARAM
        },hi[]={
#define PARAM(name, v, lo, hi, ms) hi,
#include "Controls.def"
#undef PARAM
        };
        if(i>=0&&i<count&&isfinite(x))v[i]=limit(x,lo[i],hi[i]);
    }
    void follow(const Controls &dest){
        // 1 kHz motor control rate
        static constexpr double alpha[]={
#define PARAM(name, v, lo, hi, ms) 1./(ms+.5),
#include "Controls.def"
#undef PARAM
        };
        for(int i=0;i<count;i++) v[i]+=alpha[i]*(dest.v[i]-v[i]);
    }
};
#include "Phrasing.h"
#include "Rim.h"
struct Human : Chest {
    Rim rim;
    RNG rng,convection,nares;
    JetNoise lipJet,backbore;
    double shearStrength{},eddyStrength{};
    bool seeded=false;
    double inspiration{},mouthWave{},origin{},inPose{},lagIn{},jawShape{},draw{};
    double cavity{},archHeight{},placement{},tipSeal{};
    // Bound commanded speed, independently of the acoustic wall response.
    // A 0.36 L/s volume slew corresponds to 180 mm/s at a 20 cm² surface.
    // The smaller active region at the tongue tip is allowed to move faster.
    void articulate(double cc,double high,double forward,double constrict){
        if(!cavity){cavity=cc;archHeight=high;placement=forward;tipSeal=constrict;}
        auto move=[](double &p,double x,double speed){
            double step=x-p;
            p+=step/sqrt(1.+sq(step/speed));
        };
        move(cavity,cc,.36);
        move(archHeight,high,.026);
        move(placement,forward,.019);
        move(tipSeal,constrict,.118);
    }
    Drift motor[10];
    double phase{},pulsePhase{},pTarget{},fTarget{},gTarget{};
    double drive{},leak{},turb{},tubeAir{},jetForce{},lipLevel{},flowMean{};
    double pDiff{},fDiff{},gDiff{};
    double intake1{},intake2{},intake3{},mouthShift{};
    Tone low,mid,upper,breeze,edge;
    Embouchure emb;
    void init(const Controls &ct){
        emb.hz=ct.v[source]==1?ct.v[caneHz]:ct.v[hz];emb.relax=ct.v[gap];
        if(!seeded){convection.seed=(rng.seed*1406758973u+2147483648u)|1u;nares.seed=(rng.seed*3025702099u+16019689u)|1u;seeded=true;}
        low.set(547,2.3);mid.set(1500,4.25);
        upper.set(2740,4.4);breeze.set(4170,3.2);edge.set(3850,1.);
    }
    void command(const double *v){
        // Control noise uses normalized Ornstein-Uhlenbeck processes.
        double a=motor[0].step(.0028,rng),b=motor[1].step(.016,rng),c0=motor[2].step(.073,rng);
        double d=motor[3].step(.0041,rng),e=motor[4].step(.027,rng),j=motor[5].step(.13,rng);
        double k=motor[6].step(.003,rng),l=motor[7].step(.018,rng);
        double m=v[motion];
        phase+=.001*(v[pulse]+m*(.24*k+.11*b));if(phase>=1.)phase-=1.;
        pulsePhase+=.001*(1.12+.054*k); if(pulsePhase>=1.)pulsePhase-=1.;
        double wiggle=v[vibrato]*(1+.14*m*l);
        double wave=sin(2*pi*phase);
        double breathPulse=sin(2*pi*pulsePhase)+.3*sin(4*pi*pulsePhase);
        double muscle=m*(.018*a+.009*b+.004*c0+.005*breathPulse);
        double tremor=m*(.0062*d+.0035*e+.0017*j+.0015*breathPulse);
        bool brass=v[source]<.5&&v[tissue]>.5;
        double coordination=brass?v[coordinate]:0.;
        if(brass)rim.tick(v,rng.seed,breathPulse);
        if(coordination){
            muscle=mix(muscle,m*(.0117*a+.0048*rim.tendon+.0015*c0+.0065*breathPulse),coordination);
            tremor=mix(tremor,rim.bend,coordination);
        }
        breathe(v[capacity],v[glottis],v[sotto::recoil],v[pressure],v[inhale],v[balance],
                1+muscle+.102*wave*wiggle,m*(.48*e+.32*j+.36*breathPulse));
        // A separate, open oral tract during inspiration.
        mouthShift+=.026*(fill-mouthShift);
        low.set(395+230*mouthShift+48*(1-v[tongue]),2.7);
        mid.set(1270+280*mouthShift+215*v[tongue]+24*m*k,4.95);
        upper.set(2480+540*v[tongue]+110*mouthShift,4.1);
        draw+=.135*(target-alveolar-draw);
        pTarget=v[airway]>.5?target-draw:target;
        shearStrength=.0175*v[shear];
        eddyStrength=.026*v[eddy];
        fTarget=(v[source]==1?v[caneHz]:v[hz])*(1+tremor+.044*wiggle*sin(2*pi*phase-.72));
        gTarget=v[gap]+mix(m*(.015*k+.009*l+.003*j),rim.pull,coordination)+.049*wiggle*wave;
        const double indent=brass?rim.coupling:0.;
        if(indent){
            gTarget=limit(gTarget-.059*indent,-.46,1.61);
            fTarget*=1.+.041*indent;
        }
        pDiff=(pTarget-drive)/96.;
        fDiff=(fTarget-emb.hz)/96.;gDiff=(gTarget-emb.relax)/96.;
        emb.source=int(v[source]+.5);
        emb.tissue=v[tissue]>.5;
        emb.axialMass=v[axialMass];emb.roll=v[roll];emb.wet=v[wet];
        emb.recruit=v[recruit];emb.channelArea=v[channelArea];emb.contraction=v[contraction];
        emb.caneK=v[caneK];emb.caneArea=v[caneArea];emb.vena=v[vena];
        emb.flexion=v[flexion]>=.5;emb.freeSpan=v[freeSpan];emb.facing=v[facing];emb.adhesion=v[adhesion];
        emb.tip=v[tip];emb.jaw=limit(v[jaw]+.059*wiggle*wave+.01*m*k,0.,1.);
        emb.lean=v[lean];emb.width=v[width];emb.thick=v[thick];
        emb.quality=v[quality];emb.weight=v[weight];emb.symmetry=v[asym];emb.depth=v[depth];
        emb.arch=v[arch];emb.stretch=v[stretch];emb.pivot=v[pivot];emb.contact=v[contact];
        if(indent){
            emb.weight*=1.-.054*indent;
            emb.quality*=1.-.048*indent;
            emb.lean*=1.-.035*indent;
        }
        // Inhalation passes outside the cup. A corner leak vents a small
        // fraction of the flow into the room as a weak, broad jet source.
        leak=v[air]*1.9e-7*sqrt(2*fmax(0.,pTarget)/rho);
        volume=limit(volume,0.,v[capacity]);
    }
    double push(Solver &s,double amount){
        drive+=pDiff;emb.hz+=fDiff;emb.relax+=gDiff;
        // Reynolds proxy of the moving slit; noise is pressure in the channel,
        // thus the tract, lips and air column all respond.
        if(s.tract.distributed){
            double a=convection.white(),b=convection.white(),c0=convection.white();
            s.tract.air.excite(a,b,c0,convection.white());
            auto &airway=s.tract.air;
            if(airway.nose.active){
                airway.nasalL=nares.white();
                airway.nasalR=nares.white();
                airway.nasalV=nares.white();
            }
            // Local hydraulic diameter of a moving rectangular aperture.
            double w=.001*emb.width;
            double depth=2.*s.lips.slit/(w+fmax(0.,s.lips.gap));
            double shear=lipJet.tick(s.lips.speed,depth,rng.white(),amount*shearStrength,.097);
            s.lips.noiseForce=shear;
            auto &cu=s.cup;
            if(cu.aperture>0.){
                double speed=cu.ut/cu.aperture;
                double wake=backbore.tick(speed,cu.size,convection.white(),amount*eddyStrength,.235);
                // The fluctuating part of the pressure drop may not exceed
                // half of the loss at the previous velocity.
                double loss=cu.maxWake*rho*sq(speed);
                cu.roughness=limit(wake,-loss,loss);
            }
        }else{
            double u=fmin(fabs(s.lips.speed),140.);
            double transition=smooth((u*fmax(0.,s.lips.gap)*125000.-350.)/1700.);
            double force=amount*transition*sq(u)*.0065;
            turb+=.30*(rng.white()-turb);
            jetForce+=.18*(force-jetForce);
            s.lips.noiseForce=turb*jetForce;
        }
        double out=s.tick(drive,emb);
        if(emb.source==0&&emb.tissue)rim.press+=s.cup.pc;
        if(s.tract.distributed){
            volume-=1000.*dt*s.tract.inlet;
            inspiration+=.00048*(-1000.*s.tract.inlet-inspiration);
            auto &airway=s.tract.air;
            double emission=airway.vent.emission+(airway.nose.active?airway.nose.pressure:0.);
            mouthWave+=.384*(emission-mouthWave);
        }else exchange(s.tract.inlet,leak);
        flowMean+=.001*(fabs(s.lips.jet)*1000.-flowMean);
        return out;
    }
    double radiate(const Solver &s,double amount){
        // Turbulent aspiration source with a finite spectral corner.
        double noise=rng.white();
        if(s.tract.distributed){
            origin+=.007*(mouthWave-origin);
            return mouthWave-origin;
        }
        intake1+=.312*(noise-intake1);
        intake2+=.312*(intake1-intake2);
        intake3+=.312*(intake2-intake3);
        double dust=low.band(intake3), throat=mid.band(intake3), palate=upper.band(intake3), mouth=breeze.band(intake3);
        double intake=.017*fill*(.57+.7*fill)*(1.+.12*motor[4].x);
        double exhale=amount*.0024*limit(drive*.0005,0,2)*sqrt(limit(flowMean/.16,0.,1.));
        lipLevel+=.008*(exhale-lipLevel);
        return intake*(.275*dust+throat+.35*palate+.31*mouth)+lipLevel*(.51*dust+1.7*throat+2.1*palate+1.1*mouth)+edge.band(turb)*jetForce*.000011;
    }
};
struct Voice {
    Solver s;
    Human human;
    Controls target,current;
    Phrasing phrasing;
    void touch(int n){
        if(n&&n!=-2)phrasing.hand.init(human.rng.seed);
        phrasing.touch(n,current,human.motor[4].x);
        if(n>0&&target.v[reflex]>.001&&target.v[lining]>.5&&target.v[horn]>.5&&
           target.v[coordinate]>.5&&target.v[source]<.5&&target.v[tissue]>.5&&target.v[airway]>.5)
            phrasing.feel.arm(n);
#ifdef SOTTO_RECITAL
        phrasing.feel.enhanced=phrasing.enhanced;
#endif
    }
    void place(double cupPeak){
        // With no remaining acoustic energy an idle player can prepare the
        // next aperture before the pressure rise. Preserve the state if live.
        if(!fresh&&cupPeak<5&&human.drive<12){
            fresh=true;clock=0;
            s.lips=Generator{};
        }
    }
    Studio studio;
    Fittings keys;
    KeyStrip levers;
    HalfBand decimate,angular;
    double listenerWave{};
    bool fresh=true;
    int clock=0;
    double raw{},breathP{};
    void control(){
        if(fresh){
            current=target;
            current.v[pressure]=0;current.v[inhale]=0;
            human.init(current);
            s.lips.top.x=s.lips.bottom.x=current.v[lean]*.001;
            s.lips.top.y=s.lips.bottom.y=current.v[gap]*.0005;
            fresh=false;
        }
        Controls command=target;
        phrasing.move(command);
        current.follow(command);
        auto v=current.v;
        human.command(v);
        Body b={v[length]*.001,v[radius]*.001,v[cup]*1e-6,v[throat]*.001,v[neck]*.001,v[loss],v[warp],v[horn]>.5};
        if(b.horn){
            b.exterior=v[fieldModel]>.5;b.lining=v[lining]>.5;
            b.receiver=v[receiver]*.001;b.venturi=v[venturi]*.001;
            b.leadQuarter=v[leadQuarter]*.001;b.leadTip=v[leadTip]*.001;
            b.spacing=v[portSpan];b.travelTime=v[actionTime];b.station=v[station];
            for(int j=0;j<12;j++)b.profile[j]=v[b0+j]*.001;
            for(int j=0;j<3;j++){b.extra[j]=v[loop1+j]*.001;b.valves[j]=v[valve1+j];}
        }
        b.profileCup=v[profileCup]>.5;b.rim=v[rimRadius]*.001;
        b.curvature=v[curvature];b.separation=v[separation];
        b.holes=v[holes]>.5;
        if(b.holes){
            b.hardware=v[hardware];b.travelTime=v[actionTime];
            b.distance=v[distance];b.aim=v[aim];b.shedding=v[shedding];
            for(int j=0;j<holesCount;j++){
                b.port[j]={v[at0+j]*.01,v[vent0+j]*.001,v[wall0+j]*.001,v[lift0+j]};
            }
        }
        s.set(b);
        const double endRadius=b.horn?b.profile[11]:b.radius;
        const double axial=b.horn?.48+.08*(b.length-1.355):b.length+.064;
        studio.pose(v[distance],endRadius,axial,v[azimuth],v[aim],v[sway],
                    human.motor[3].x,human.motor[0].x,v[space],v[decay]);
        if(b.horn&&b.exterior)s.pipe.horn.bell.look(studio.direct.beam.cosine);
        s.tract.distributed=v[airway]>.5;
        if(s.tract.distributed){
            auto &a=s.tract.air;
            // Anticipate the next embouchure on the way out of a breath.
            double h=v[inhale];
            human.inPose+=.047*(h-human.inPose);
            human.lagIn+=.009*(h-human.lagIn);
            double delta=human.inPose-human.lagIn;
            human.jawShape+=.035*(human.motor[6].x-human.jawShape);
            double shift=v[motion]*human.jawShape;
            double shape=limit(1.+.056*shift-.24*delta,.64,1.31);
            double leak=v[corner];
            if(human.emb.tissue&&human.emb.source==0&&v[grip]>0.)
                leak*=exp(-.524*human.rim.coupling);
            a.aspiration(v[intake]*shape,h,leak,v[air],v[nasal],v[palate]);
            double relax=smooth(h/.49);
            double dorsum=mix(v[tongue],.526-.141*delta+.033*shift,relax*.89);
            double place=mix(v[tonguePlace],.947-.15*fabs(delta)-.026*shift,relax*.938);
            double cc=mix(v[mouth],53.+5.*human.inPose-.88*shift,relax*.72);
            human.articulate(cc,limit(dorsum,0.,1.),limit(place,0.,1.),v[seal]*(1.-a.lift));
            a.set(human.cavity,human.archHeight,sq(1.-human.tipSeal),
                  mix(v[glottis],(125.+102.*h)*(v[drawArea]/227.),a.lift),v[tractLength],human.placement,v[wallMass],b.horn&&b.lining?.939:0.);
        }
        else s.tract.set(v[mouth],v[tongue],sq(1-v[seal]),v[glottis]);
    }
    void tick(float *pair){
        if(clock==0)control();
        if(++clock==48)clock=0;
        auto v=current.v;
        double a=human.push(s,v[air]);
        auto &h=s.pipe.horn;
        bool field=s.pipe.flared&&h.exterior;
        double x=h.bell.observer;
        auto &tract=s.tract.air;
        double skin=s.tract.distributed?v[bodySound]:0.;
        double c1=tract.cheek,n1=tract.throat;
        double b=human.push(s,v[air]);
        if(field)listenerWave=angular.tick(x,h.bell.observer);
        if(phrasing.feel.active)phrasing.feel.observe(s.lips.gap);
        raw=decimate.tick(a,b);
        breathP=human.radiate(s,v[air]);
        double metal=s.pipe.flared?keys.tick(s.pipe.horn.valves)*v[hardware]:0.;
        if(s.pipe.ported)metal+=levers.tick(s.pipe.board)*v[hardware];
        studio.tick(raw,breathP,v[distance],v[room],v[gain],pair,metal,field,listenerWave,
                    skin*c1,skin*tract.cheek,skin*n1,skin*tract.throat);
    }
};
} // namespace sotto

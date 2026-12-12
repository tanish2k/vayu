#pragma once
#include "Voice.h"
namespace sotto {
// A read-only view of the dynamics. No estimate, frame or control from this
// object enters the acoustic loop. The display slows the phase of a recent
// measured cycle. When the signal is irregular it shows the latest frame.
struct Scope {
#ifdef SOTTO_OBSERVER
    SOTTO_OBSERVER::Motion motion;
    SOTTO_OBSERVER::Moments moments;
    static constexpr int N=SOTTO_OBSERVER::Motion::N;
#else
    static constexpr int N=1024;
#endif
    static constexpr int maxLag=282, window=300, bins=128;
    static constexpr double fs=12000.;
    using Nose=Airway::Nose;
    static constexpr int sites=Airway::N+Nose::common+2*Nose::paired;
    static constexpr int header=24,airValues=header+3*sites;
    struct Frame {
        float pipe[bins];
#ifdef SOTTO_OBSERVER
        SOTTO_OBSERVER observer;
#endif
        float blade[14],air[airValues];
        float x,y,x2,y2,gap,jet,speed,sweep,area,pc,pm;
        void sample(const Voice &v){
            auto &l=v.s.lips;
            x=l.top.x*1000.;y=l.top.y*1000.;
            x2=l.bottom.x*1000.;y2=l.bottom.y*1000.;gap=l.gap*1000.;
            jet=l.jet*1000.;speed=l.speed;sweep=(l.sweep-l.storage)*1000.;
            area=l.slit*1e6;pc=v.s.cup.pc;pm=v.s.tract.mouth;
            if(v.human.emb.source==1){
                for(int j=0;j<10;j++)blade[j]=l.reed.gapAt(j)*1000.;
                blade[10]=l.reed.force;blade[11]=l.reed.load;
                blade[12]=l.reed.touch;blade[13]=l.reed.attached?1:0;
            }else{
                const auto &r=v.human.rim;
                blade[0]=r.actual;blade[1]=r.x*1000.;blade[2]=r.load;
                blade[3]=r.areaMM;blade[4]=r.coupling;blade[5]=r.creep*1000.;
                blade[6]=v.human.emb.relax;blade[7]=v.human.emb.quality;
                blade[8]=r.velocity*1000.;blade[9]=v.human.emb.hz;
                blade[10]=l.touchForce*1000.;blade[11]=l.openFraction;
                blade[12]=l.jetPower;blade[13]=l.tissuePower;
            }
        }
        void player(const Voice &v){
            const auto &h=v.human;
            const auto &t=v.s.tract;
            const auto &a=t.air;
            const auto &n=a.nose;
            const auto &l=v.s.lips;
            auto x=v.current.v;
            double info[header]={double(t.distributed),t.distributed?a.glottisArea*1.e6:x[glottis],
                t.distributed?a.oralVolume:x[mouth],a.dorsalArea,a.vent.a*1.e6,n.a*1.e6,
                n.active?n.flow*1000.:0.,a.vent.flow*1000.,t.distributed?h.inspiration:h.intakeRate,
                h.archHeight,h.placement,h.tipSeal,l.sweep*1000.,l.storage*1000.,
                l.touchForce*1000.,l.openFraction,a.cheek,a.throat,l.film,
                a.node[a.tip].areaMM,n.active?n.left.flow*1000.:0.,n.active?n.right.flow*1000.:0.,
                l.tissuePower,l.jetPower};
            for(int i=0;i<header;i++)air[i]=float(info[i]);
            int j=header;
            auto add=[&](double p,double q,double area){
                air[j]=float(p);air[j+sites]=float(1000.*q);air[j+2*sites]=float(area);
                ++j;
            };
            for(int i=0;i<Airway::N;i++){
                const auto &b=a.node[i];
                if(t.distributed)add(b.p,b.q,b.areaMM);
                else if(i<Airway::lower)add(t.rearP,t.inlet,0.);
                else add(t.mouth,t.pastTongue,0.);
            }
            for(auto &b:n.duct)add(n.active?b.p:0.,n.active?b.q:0.,b.areaMM);
            for(auto &b:n.left.tube)add(n.active?b.p:0.,n.active?b.q:0.,b.areaMM);
            for(auto &b:n.right.tube)add(n.active?b.p:0.,n.active?b.q:0.,b.areaMM);
        }
        void column(const Pipe &p){
            auto &h=p.horn;
            // For the mesh, use the section states. In the long straight
            // section both delay lines are sampled at the same location,
            // before the lumped end losses. The valves occupy nine positions.
            for(int j=0;j<bins;j++){
                double u=(j+.5)/bins,val;
                if(p.flared&&j<20)val=h.leadPressure(j);
                else if(p.flared&&j>=80)val=h.pressureAt(j-80);
                else {
                    double axial=p.flared?(p.delay+Horn::block+h.post)*(j-19.5)/60.:u*p.delay;
                    if(p.ported)axial+=u*p.board.length;
                    if(p.ported&&axial>=p.delay)val=p.board.observe(axial-p.delay);
                    else if(!p.flared||axial<p.delay){
                        val=p.forward.read(fmax(2,axial))+p.back.read(fmax(2,p.delay-axial));
                    }else if(axial<p.delay+Horn::block){
#ifdef SOTTO_DRILLED
                        double d=axial-p.delay;
                        val=h.valves[0].right.pressure;
                        for(int k=2;k>=0;k--){
                            const auto &a=h.valves[k];
                            if(d<a.direct){
                                val=mix(a.left.pressure,a.right.pressure,d/a.direct);
                                break;
                            }
                            d-=a.direct;
                            if(k){
                                double link=Drilling::link[k-1]*rate/c;
                                if(d<link){
                                    val=mix(a.right.pressure,h.valves[k-1].left.pressure,d/link);
                                    break;
                                }
                                d-=link;
                            }
                        }
#else
                        double v=(axial-p.delay)/7.;
                        int k=int(v);
                        auto &a=h.valves[Horn::portIndex(k)];
                        val=mix(a.left.pressure,a.right.pressure,v-k);
#endif
                    }else{
                        double d=axial-p.delay-Horn::block;
                        val=h.afterF.read(fmax(2,d))+h.afterB.read(fmax(2,h.post-d));
                    }
                }
                pipe[j]=float(val);
            }
        }
    };
    Frame film[N];
    float p[N];
    int ptr=0,samples=0,filmLength=0,airLength=0;
    bool showColumn=false,showPlayer=false;
    double period=0,confidence=0;
    void reset(){
#ifdef SOTTO_OBSERVER
        motion={};moments.clear();
#endif
        ptr=samples=filmLength=airLength=0;period=confidence=0;
    }
    void observe(double pressure,const Voice &v){
        // Sample every fourth audio frame. This buffer drives graphics only.
        if(samples++%4==0){
            ptr=(ptr+1)&(N-1);p[ptr]=float(pressure);
            auto &f=film[ptr];f.sample(v);
            if(showColumn){
                f.column(v.s.pipe);
#ifdef SOTTO_OBSERVER
                f.observer.sample(v);
                motion.observe(f.observer,v);
#endif
                if(filmLength<N)filmLength++;
            }else filmLength=0;
            if(showPlayer){
                f.player(v);
                if(airLength<N)airLength++;
            }else airLength=0;
#ifdef SOTTO_OBSERVER
            if(moments.enabled){
                if(!showColumn)f.observer.sample(v);
                if(!showPlayer)f.player(v);
                moments.update(f.observer,f.air+header,f.air,f.jet);
            }
#endif
        }
        if(samples>=48000000)samples=480000;
    }
    double pitch(double peak){
        if(peak<34||samples<4*(window+maxLag)){period=confidence=0;return 0;}
        // Normalized square difference. Interpolate the earliest strong peak.
        // No target note, valve position or lip frequency is used.
        float x[window+maxLag+2];
        for(int i=0;i<window+maxLag+2;i++)x[i]=p[(ptr-i)&(N-1)];
        double score[maxLag+2]{},power=0;
        for(int i=0;i<window;i++)power+=x[i]*x[i];
        double delayed=power,best=-1;
        for(int t=1;t<=maxLag+1;t++){
            delayed+=x[t+window-1]*x[t+window-1]-x[t-1]*x[t-1];
            double s=0;
            for(int i=0;i<window;i++)s+=x[i]*x[i+t];
            score[t]=2*s/(power+delayed+1.e-8);
            if(t>=8&&score[t-1]>=score[t]&&score[t-2]<score[t-1])best=fmax(best,score[t-1]);
        }
        if(best<.67||power<window*160){period=confidence=0;return 0;}
        for(int t=7;t<=maxLag;t++){
            if(score[t]<best*.93||score[t-1]>=score[t]||score[t+1]>score[t])continue;
            const double d=.5*(score[t-1]-score[t+1])/(score[t-1]+score[t+1]-2*score[t]-1.e-10);
            double value=t+d;
            if(period>.95*value&&period<1.05*value)period+=.64*(value-period);
            else period=value;
            confidence=score[t];
            return fs/period;
        }
        period=confidence=0;return 0;
    }
    void display(float *out,const Voice &v){
        double t=0;
        if(period>0&&confidence>.75){
            // Anchor to maximum cup pressure and move at 1.25 cycles/s.
            int imax=1;
            for(int i=2;i<period+1;i++)if(p[(ptr-i)&(N-1)]>p[(ptr-imax)&(N-1)])imax=i;
            double mod=double(samples%38400)/38400.;
            t=imax+period*(1-mod);
        }
#ifdef SOTTO_OBSERVER
        if(motion.events&&showColumn)t=motion.lag;
        if(!showColumn&&!showPlayer)t=0.;
#endif
        int d=int(t);
        if((showColumn&&d+1>=filmLength)||(showPlayer&&d+1>=airLength))t=d=0;
        auto &a=film[(ptr-d)&(N-1)],&b=film[(ptr-d-1)&(N-1)];
        float w=float(t-d);
#ifdef SOTTO_OBSERVER
        // Use the exact same instant for lips, tract, pressure and flow.
        Frame current;
        if(!showColumn&&!showPlayer){current.sample(v);}
        const auto &l=(!showColumn&&!showPlayer)?current:a;
#else
        const auto &l=a;
#endif
        if(samples>0){
            out[5]=mix(l.gap,b.gap,w);
            out[6]=mix(l.x,b.x,w);out[7]=mix(l.y,b.y,w);
            out[8]=mix(l.x2,b.x2,w);out[9]=mix(l.y2,b.y2,w);
            out[10]=mix(l.speed,b.speed,w);out[11]=mix(l.sweep,b.sweep,w);
            out[23]=mix(l.jet,b.jet,w);out[27]=mix(l.area,b.area,w);
        }
        if(!showColumn||filmLength<2){
            a.column(v.s.pipe);
#ifdef SOTTO_OBSERVER
            a.observer.sample(v);
#endif
            for(int j=0;j<bins;j++)out[32+j]=a.pipe[j];
        }else{
            for(int j=0;j<bins;j++)out[32+j]=mix(a.pipe[j],b.pipe[j],w);
        }
#ifdef SOTTO_OBSERVER
        a.observer.write(out+222+count+airValues,b.observer,showColumn&&filmLength>1?w:0.f);
        motion.stamp(out+222+count+airValues);
#endif
        // The instantaneous sensor readings stay available at 1 and 2.
        // These additional fields correspond to the frame shown in the viewer.
        float *extra=out+160+count;
        if(showPlayer&&airLength>1){
            for(int i=0;i<airValues;i++)extra[62+i]=mix(a.air[i],b.air[i],w);
        }else{
            a.player(v);
            for(int i=0;i<airValues;i++)extra[62+i]=a.air[i];
        }
        extra[0]=confidence;extra[1]=t>0?1:0;extra[2]=mix(l.pc,b.pc,w);extra[3]=mix(l.pm,b.pm,w);
        extra[4]=v.human.recoil;extra[5]=v.human.exertion;
        extra[6]=v.human.alveolar;extra[7]=v.s.tract.distributed?fmax(0.,v.human.inspiration):v.human.intakeRate;
        extra[8]=v.human.overload;extra[9]=v.human.demand;
        for(int j=0;j<14;j++)extra[10+j]=mix(l.blade[j],b.blade[j],w);
        if(!v.s.pipe.ported){
            const auto& h=v.phrasing.feel;
            extra[24]=h.active?float(h.pulse):0.f;
            extra[25]=float(h.tries);
            extra[26]=float(h.side);
            extra[27]=h.active?float(v.phrasing.elapsed-h.start):-1.f;
        }else{
            for(int j=0;j<holesCount;j++){
                auto &p=v.s.pipe.board.ports[j];
                extra[24+j]=p.lift;
                extra[43+j]=p.flow*1000./v.s.pipe.z;
            }
        }
    }
};
} // namespace sotto

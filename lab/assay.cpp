// Gesture laboratory. Take a snapshot, then give the same player several
// different motor commands. The observer only reads state. It never drives
// the generator, its valves or its boundary conditions.
#define SOTTO_TRIAL
#include "../lib/Voice.h"
#include <algorithm>
#include <vector>
#include <memory>
#include <cmath>
using namespace sotto;
namespace {
constexpr int step=4,rateMS=48,pad=60,wing=14;
struct Frame {
    double x=0.,y=0.,p=0.,energy=0.,level=0.,radiated=0.,hf=0.,jet=0.,oral=0.,grip=0.,gap=0.,closed=0.;
    Frame operator*(double w)const{
        return {x*w,y*w,p*w,energy*w,level*w,radiated*w,hf*w,jet*w,oral*w,grip*w,gap*w,closed*w};
    }
    Frame operator+(const Frame& q)const{
        return {x+q.x,y+q.y,p+q.p,energy+q.energy,level+q.level,radiated+q.radiated,
            hf+q.hf,jet+q.jet,oral+q.oral,grip+q.grip,gap+q.gap,closed+q.closed};
    }
    double amp()const{return 2*(sq(x)+sq(y));}
};
struct Experiment {
    double co[rateMS],si[rateMS],angle,dc=0.,peak=0.,rx=1.,ry=0.,cx,cy,last=0.;
    std::vector<Frame> history;
    std::vector<float> wave;
    Experiment(int end,double f):angle(2*pi*f*.001),history(pad+end+wing+step),wave(history.size()*rateMS){
        for(int j=0;j<rateMS;j++){
            co[j]=cos(angle*j/rateMS);si[j]=-sin(angle*j/rateMS);
        }
        cx=cos(angle);cy=-sin(angle);
    }
    void stepMS(int index,Voice& v){
        float out[2];
        Frame a{};
        for(int j=0;j<rateMS;j++){
            v.tick(out);
            auto &cup=v.s.cup;auto& lip=v.s.lips;
            dc+=.008*(cup.pc-dc);
            double p=cup.pc-dc;
            peak=fmax(peak*.9995,fabs(p));
            if(index>=-pad)wave[(pad+index)*rateMS+j]=float(p);
            a.x+=co[j]*p;a.y+=si[j]*p;
            a.p+=p;a.energy+=sq(p);
            a.level+=.5*(sq(out[0])+sq(out[1]));
            a.radiated+=sq(v.raw);a.hf+=sq(v.raw-last);
            last=v.raw;
            a.jet+=1000.*lip.jet;
            a.oral+=v.s.tract.mouth;
            a.grip+=v.human.rim.actual;
            a.gap+=lip.gap*1000.;
            a.closed+=lip.gap<0.;
        }
        double x=a.x;
        a.x=x*rx-a.y*ry;a.y=a.y*rx+x*ry;
        x=rx;rx=x*cx-cy*ry;ry=ry*cx+x*cy;
        if(index>=-pad)history[pad+index]=a*(1./rateMS);
    }
    double similarity(int sample,double period)const{
        // Cosine similarity of local pressure with a time-shifted copy.
        // A rapid, uniform growth in the carrier has little effect here.
        // A simultaneous competing mode or a noisy transient does.
        constexpr int half=10*rateMS;
        int m=int(period),offset=(m+1)/2;
        double f=period-m;
        double ab=0.,aa=0.,bb=0.;
        int mid=sample+offset;
        if(mid-half-m-1<0||mid+half>=int(wave.size()))return 1.;
        for(int j=mid-half;j<mid+half;j+=3){
            double a=wave[j],b=wave[j-m]*(1.-f)+wave[j-m-1]*f;
            aa+=a*a;bb+=b*b;ab+=a*b;
        }
        return ab/sqrt(1.e-16+aa*bb);
    }
    void measure(int ms,float *out){
        Frame lastBlock{};
        double w[2*wing];
        for(int k=0;k<2*wing;k++)w[k]=(.5-.5*cos(pi*(k+.5)/wing))/wing;
        for(int j=-pad+wing;j<ms;j+=step){
            Frame v{};
            for(int k=0;k<2*wing;k++)v=v+history[pad+j-wing+k]*w[k];
            double ph=atan2(v.y*lastBlock.x-v.x*lastBlock.y,v.x*lastBlock.x+v.y*lastBlock.y);
            double delta=1200.*log2(fmax(.01,1.+ph/(angle*step)));
            double z=fmax(1.e-12,v.energy-sq(v.p));
            double lag=2*pi*rateMS/angle;
            int pos=(j+pad)*rateMS;
            double best=fmax(similarity(pos,lag),fmax(similarity(pos,lag*.979),similarity(pos,lag*1.021)));
            double a[]={delta,10.*log10(v.level+1.e-16),10.*log10(v.radiated+1.e-16),
                10.*log10(z),v.amp()/z,v.jet,v.oral,v.grip,v.gap,v.closed,
                sqrt(v.hf/(v.radiated+1.e-16))*48000./(2*pi),best};
            for(double u:a)*out++=float(u);
            lastBlock=v;
        }
    }
};
}
extern "C" void assay(const double *cmd,int from,int before,int releaseBefore,int seed,
                       const double *test,int n,int event,int ms,double f,float *out,const double* modify,double* activity){
    if(ms<1||ms>4200||before<0||before>6200||f<45.||f>2100.)return;
    auto main=std::make_unique<Voice>();
    auto v=std::make_unique<Voice>();
    auto& a=*main;
    a.human.rng.seed=(unsigned)seed|1u;
    for(int k=0;k<count;k++)a.target.set(k,cmd[k]);
    if(from>0)a.touch(from);
    Experiment init(ms,f);
    for(int j=-before;j<0;j++){
        if(j==-releaseBefore){
            a.target.set(pressure,0.);
            a.touch(0);
        }
        init.stepMS(j,a);
    }
    auto curve=init;
    for(int i=0;i<n;i++){
        *v=a;curve=init;
        if(modify)v->phrasing.trial=modify+8*i;
        for(int k=0;k<count;k++)v->target.set(k,*test++);
        if(event>0&&(from==0||releaseBefore||from==-1))v->place(curve.peak);
        if(event==0&&from<0)v->phrasing.state=Phrasing::strike;
        if(event!=-999)v->touch(event);
        for(int j=0;j<ms+wing;j++)curve.stepMS(j,*v);
        curve.measure(ms,out);
        if(activity){
            const auto& f=v->phrasing.feel;
            *activity++=f.tries;*activity++=f.side;*activity++=f.start;
            *activity++=f.power;*activity++=f.distance;*activity++=f.confidence;
        }
        out+=((ms+pad-wing+step-1)/step)*12;
    }
}

// Stop immediately after the tactile decision. Re-use this state to see
// which small corrective efforts can change mode without stopping breath.
extern "C" int retry(const double *first,int from,int before,int gap,int seed,const double* second,int to,
                      double freq,int ms,const double* pattern,int n,float* out,double* readings){
    auto init=std::make_unique<Voice>();
    auto test=std::make_unique<Voice>();
    auto& v=*init;
    v.human.rng.seed=(unsigned)seed|1u;
    for(int k=0;k<count;k++)v.target.set(k,first[k]);
    v.touch(from);
    Experiment temp(ms,freq);
    for(int j=0;j<before+gap;j++){
        if(j==before){v.target.set(pressure,0.);v.touch(0);}
        temp.stepMS(-61,v);
    }
    for(int k=0;k<count;k++)v.target.set(k,second[k]);
    v.target.set(reflex,1.);
    if(gap)v.place(temp.peak);
    v.touch(to);
    for(int j=0;j<207;j++){
        temp.stepMS(-61,v);
        auto &f=v.phrasing.feel;
        if(f.tries){
            readings[0]=f.start;readings[1]=f.side;readings[2]=f.distance;
            readings[3]=f.confidence;readings[4]=f.power;
            break;
        }
        if(j==206)return 0;
    }
    for(int i=0;i<n;i++){
        auto &w=*test;w=v;
        w.phrasing.feel.pattern=pattern+8*i;
        w.phrasing.feel.tries=2;
        auto g=temp;
        for(int j=0;j<ms+wing;j++)g.stepMS(j,w);
        g.measure(ms,out);
        out+=((ms+pad-wing+step-1)/step)*12;
    }
    return 1;
}

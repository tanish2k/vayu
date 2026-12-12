// Repeat a transition with the exact same initial state. Compare upper
// partials and sub-threshold pressure through the real virtual player.
#include "../lib/Voice.h"
#include <memory>
#include <cmath>
using namespace sotto;
namespace {
struct Probe {
    double co[4608],si[4608],w[4608];
    double omega;
    Probe(double freq){
        omega=2*pi*freq/48000;
        for(int i=0;i<4608;i++){
            w[i]=.5-.5*cos(2*pi*i/4607.);
            co[i]=cos(i*omega);si[i]=-sin(i*omega);
        }
    }
    void fit(double* phases,int end,double* output){
        // A weighted phase regression on a 36 ms and a 96 ms segment with
        // a 2 ms hop supplies tuning. Coherence flags an adjacent register.
        double amp=0,prevX=0,prevY=0,change=0,total=0;
        double p=0;
        for(int i=0;i<4608;i++)p+=sq(phases[end+i])*w[i];
        for(int j=0;j<=30;j++){
            double x=0,y=0;
            for(int i=0;i<1728;i+=4){
                int offset=i+j*96;
                double weight=phases[end+offset]*w[i*8/3];
                x+=weight*co[offset];y+=weight*si[offset];
            }
            double e=x*x+y*y; amp+=e;
            if(j>0){
               double a=atan2(y*prevX-x*prevY,x*prevX+y*prevY);
               double factor=sqrt((prevX*prevX+prevY*prevY)*e);
               change+=factor*a;total+=factor;
            }
            prevX=x;prevY=y;
        }
        output[0]=1200*log2(fmax(.01,1.+change/(total+1.e-12)/(omega*96.)));
        output[1]=2.*amp*2304./(31.*216.*216.*(p+1.e-10));
        output[2]=sqrt(p/2304.);
    }
};
}
extern "C" void transition(const double *c0,int pitch,int firstMs,int delayMs,uint32_t seed,
                          const double *c1,int n,int note,double hz,double* data){
    auto t=std::make_unique<Voice>();
    auto v=std::make_unique<Voice>();
    t->human.rng.seed=seed|1u;
    float out[2];
    for(int k=0;k<count;k++)t->target.set(k,c0[k]);
    t->touch(pitch);
    double peak=0.,hp=0.;
    for(int ms=0;ms<firstMs+delayMs;ms++){
        if(ms==firstMs){t->target.set(pressure,0.);t->touch(0);}
        for(int i=0;i<48;i++){
            t->tick(out);
            hp+=.008*(t->s.cup.pc-hp);
            peak=fmax(.9995*peak,fabs(t->s.cup.pc-hp));
        }
    }
    Probe probe(hz);
    double buf[13248];
    for(int row=0;row<n;row++){
        *v=*t;
        for(int k=0;k<count;k++)v->target.set(k,*c1++);
        if(delayMs)v->place(peak);
        v->touch(note);
        for(int j=0;j<13248;j++){
            v->tick(out);
            buf[j]=v->s.cup.pc;
        }
        probe.fit(buf,3552,data);probe.fit(buf,8640,data+3);
        data[6]=v->human.volume;data+=7;
    }
}

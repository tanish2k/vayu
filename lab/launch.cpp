// Analysis of rising oscillation in a real physical player. Demodulate cup
// pressure at the intended frequency and check coherence against total AC.
#include "../lib/Voice.h"
#include <memory>
#include <cmath>
using namespace sotto;
namespace {
constexpr int fs=48000,h=480,step=192;
struct Scan {
    double w[2*h],re[2*h],im[2*h],angle;
    float out[30000],mouth[30000];
    explicit Scan(double f) {
        angle=2*pi*f/fs;
        for(int j=0;j<2*h;j++){
            w[j]=.5-.5*cos(pi*j/h);re[j]=w[j]*cos(j*angle);im[j]=-w[j]*sin(j*angle);
        }
    }
    void capture(double* z,int windows){
        double px=0,py=0;
        for(int j=0;j<windows;j++){
            double x=0,y=0,e=0,m=0,m0=0;
            for(int i=0;i<2*h;i++){
                float p=mouth[j*step+i],q=out[j*step+i];
                e+=w[i]*q*q;
                x+=re[i]*p;y+=im[i]*p;
                m+=w[i]*p*p;m0+=w[i]*p;
            }
            double d=remainder(atan2(y*px-x*py,x*px+y*py)-step*angle,2*pi);
            double f=1+d/(step*angle);
            *z++=j?1200.*log2(fmax(f,.1)):0.;
            *z++=10.*log10(e/h+1.e-14);
            *z++=10.*log10((x*x+y*y)/(h*h)+1.e-14);
            *z++=2.*(x*x+y*y)/fmax(1.e-9,m*h-m0*m0);
            px=x;py=y;
        }
    }
};
}
extern "C" void onset(const double *cmd,double freq,const double *params,int n,int ms,double *out,int seed){
    if(ms<12||ms>424)return;
    auto init=std::make_unique<Voice>();
    auto phrase=std::make_unique<Voice>();
    auto scan=std::make_unique<Scan>(freq);
    init->human.rng.seed=(uint32_t)seed|1u;
    for(int k=0;k<count;k++)init->target.set(k,cmd[k]);
    init->target.set(attack,ms);
    init->target.set(voiceOn,1.);
    init->touch(58);
    int windows=(ms+112)/4;
    for(int i=0;i<n;i++){
        *phrase=*init;
        for(int k=beginP;k<=beginLean;k++)phrase->target.set(k,*params++);
        float audio[2];
        for(int j=0;j<windows*step+2*h;j++){
            phrase->tick(audio);
            scan->out[j]=phrase->raw;scan->mouth[j]=phrase->s.cup.pc;
        }
        scan->capture(out,windows);out+=windows*4;
    }
}

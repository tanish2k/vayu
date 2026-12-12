// Measure short decrescendi after the same note has settled. The cost
// function sees only radiated pressure and mouthpiece pressure.
#include "../lib/Voice.h"
#include <memory>
#include <cmath>
using namespace sotto;
namespace {
constexpr int fs=48000, step=576, h=864;
struct Vector {double x,y;};
struct History {
    float p[41000]{},mouth[41000]{};
    int pos=0;
    void push(const Voice &v){
        p[pos]=v.raw;mouth[pos]=v.s.cup.pc;pos++;
    }
};
struct Look {
    double w[h*2],re[h*2],im[h*2],angular;
    explicit Look(double freq){
        angular=2*pi*freq/fs;
        for(int i=-h;i<h;i++){
            double t=.5+.5*cos(i*pi/h);
            w[i+h]=t;
            re[i+h]=cos(angular*i)*t;
            im[i+h]=-sin(angular*i)*t;
        }
    }
    void observe(const History &s,double *out,int windows)const{
        Vector prev{};
        double rms0=0,h0=0;
        // Start three frames before the gesture. Output dB relative to that
        // level and the local phase slope of the dominant pressure component.
        for(int j=0;j<windows;j++){
            Vector v{};
            double energy=0;
            const int pos=j*step;
            for(int k=0;k<h*2;k++){
                double p=s.mouth[pos+k],q=s.p[pos+k];
                energy+=w[k]*q*q;
                v.x+=p*re[k];v.y+=p*im[k];
            }
            if(j==0){
                rms0=fmax(energy,1.e-12);
                h0=fmax(v.x*v.x+v.y*v.y,1.e-12);
            }
            double diff=atan2(v.y*prev.x-v.x*prev.y,v.x*prev.x+v.y*prev.y);
            diff=remainder(diff-step*angular,2*pi);
            double f=1.+diff/(step*angular);
            *out++=j?1200.*log2(fmax(.1,f)):0;
            *out++=10.*log10(energy/rms0+1.e-14);
            *out++=10.*log10((v.x*v.x+v.y*v.y)/h0+1.e-14);
            prev=v;
        }
    }
};
}
extern "C" void evaluate_end(const double *p,double f,double *x,int n,int ms,double *out){
    if(ms<40||ms>550)return;
    auto init=std::make_unique<Voice>();
    init->human.rng.seed=331;
    auto v=std::make_unique<Voice>();
    auto hist=std::make_unique<History>();
    for(int i=0;i<count;i++)init->target.set(i,p[i]);
    float audio[2];
    constexpr int pre=h+3*step;
    for(int j=-int(.272*fs);j<0;j++){
        init->tick(audio);
        if(j>=-pre)hist->push(*init);
    }
    Look scan(f);
    int windows=(ms+100)/12+3;
    for(int i=0;i<n;i++){
        *v=*init;
        hist->pos=pre;
        for(int j=taper;j<=endQ;j++)v->target.set(j,*x++);
        v->target.set(pressure,0.);
        v->touch(0);
        v->phrasing.state=Phrasing::tail;
        v->phrasing.effort=p[pressure];
        v->phrasing.choice=0;
        for(int j=0;j<(ms+120)*48;j++){v->tick(audio);hist->push(*v);}
        scan.observe(*hist,out,windows);
        out+=windows*3;
    }
}

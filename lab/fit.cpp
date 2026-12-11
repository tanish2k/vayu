// A compact offline observer for parameter sweeps. No code from here ships
// with the audio worklet. The measured pitch is never sent to the solver.
#include "../lib/Voice.h"
#include <vector>
#include <algorithm>
#include <memory>
#include <cmath>
using namespace sotto;
constexpr double fs=48000;
static double db(double x){return 20*log10(std::max(x,1.e-12));}
struct Observer {
    static constexpr int samples=4800;
    double buf[samples],window[samples];
    Observer(){
        for(int j=0;j<samples;j++)window[j]=.5-.5*cos(2*pi*j/(samples-1));
    }
    double deviation(int lag){
        double err=0,scale=0;
        for(int j=0;j<samples-480;j+=2){
            double a=buf[j],b=buf[j+lag];
            err+=sq(a-b);
            scale+=sq(a)+sq(b);
        }
        return err/(scale+1.e-25);
    }
    double estimate(double period){
        int low=int(.79*period),high=int(1.26*period)+2;
        double best=1e30;int lag=0;
        for(int j=low;j<high;j+=3){
            double v=deviation(j);
            if(v<best){best=v;lag=j;}
        }
        int base=lag;
        for(int j=base-3;j<=base+3;j++){
            double v=deviation(j);
            if(v<best){best=v;lag=j;}
        }
        double a=deviation(lag-1),b=deviation(lag+1);
        double adjust=.5*(a-b)/(a+b-2*best+1e-23);
        double t=lag+limit(adjust,-.5,.5);
        return best<.22?fs/t:0;
    }
    double harmonic(double hz){
        // Goertzel, evaluated at the measured frequency
        double coef=2*cos(2*pi*hz/fs),a=0,b=0;
        for(int j=0;j<samples;j+=2){
            double tmp=a;
            a=buf[j]*window[j]+coef*a-b;
            b=tmp;
            tmp=a;
            a=buf[j+1]*window[j+1]+coef*a-b;
            b=tmp;
        }
        return sqrt(fabs(a*a+b*b-coef*a*b))*4/samples;
    }
    void trial(Voice &v,const double *c0,int ms,double hz0,double *out){
        for(int k=0;k<count;k++)v.target.set(k,c0[k]);
        float stereo[2];
        double amp[2000]{},rms=0,peak=0,flow=0,touch=0,p0=0,p1=0,vmax=0,effort=0;
        for(int m=0;m<ms;m++){
            for(int j=0;j<48;j++){
                v.tick(stereo);
                int index=m*48+j;
                double p=v.raw;
                if(!isfinite(p)||fabs(p)>500.)return;
                amp[m]+=p*p;
                if(index>=ms*48-samples){
                    buf[index-ms*48+samples]=p;
                    rms+=p*p;
                    peak=fmax(peak,fabs(p));
                    flow+=v.s.lips.jet*1000;
                    touch+=v.s.lips.gap<=0;
                    p0=fmin(p0,v.s.cup.pc);p1=fmax(p1,v.s.cup.pc);
                    vmax=fmax(vmax,fabs(v.s.lips.speed));
                    effort+=v.s.tract.mouth;
                }
            }
        }
        rms=sqrt(rms/samples);
        if(rms<.002)return;
        double hz=estimate(fs/hz0);
        if(hz<20.)return;
        double sum=0,centroid=0,top=0,ac=0;
        for(int j=0;j<24;j++){
            double f=hz*(j+1);
            double h=f<16500?harmonic(f):0;
            out[12+j]=h;
            sum+=h*h;centroid+=h*h*f;
            ac=fmax(ac,h);
            if(f>=4000)top+=h*h;
        }
        for(int j=0;j<24;j++)out[12+j]=db(out[12+j]/ac);
        double threshold=48*sq(.45*rms);
        int onset=0;
        while(onset<ms&&amp[onset]<threshold)++onset;
        out[0]=hz;out[1]=rms;out[2]=centroid/(sum+1e-15);out[3]=flow/samples;
        out[4]=touch/samples;out[5]=onset;out[6]=peak;out[7]=p0;out[8]=p1;
        out[9]=vmax;out[10]=sqrt(sum*.5)/rms;out[11]=effort/samples;
        double early=0,late=0;
        for(int j=0;j<50;j++){early+=amp[ms-100+j];late+=amp[ms-50+j];}
        out[36]=db(sqrt(late/(early+1.e-18)));
        out[37]=db(sqrt(top/(sum+1.e-18)));
    }
};
extern "C" void examine(const double *c0,int n,int ms,double f,double *out){
    auto obs=std::make_unique<Observer>();
    if(ms<110||ms>2000||f<140||f>1600)return;
    auto voice=std::make_unique<Voice>();
    for(int row=0;row<n;row++){
        new(voice.get())Voice{};
        obs->trial(*voice,c0,ms,f,out);
        c0+=count;out+=38;
    }
}

#include "../lib/Voice.h"
#include <memory>
using namespace sotto;
extern "C" Voice *hold(const double *p,int pitch,int ms,uint32_t seed){
    Voice *v=new Voice;
    for(int k=0;k<count;k++)v->target.set(k,p[k]);
    v->human.rng.seed=seed|1u;
    v->touch(pitch);
    float out[2];
    for(int i=0;i<ms*48;i++)v->tick(out);
    return v;
}
extern "C" void done(Voice *v){delete v;}
// Evaluate alternative physical gestures. No pitch correction in the player.
extern "C" void exchange(const Voice *before,const double *p,int note,double frequency,
          const double *values,int n,int ms,double *score){
    auto v=std::make_unique<Voice>();
    double args[640],co[640],si[640];
    for(int i=0;i<640;i++){
        co[i]=cos(2.*pi*frequency/12000.*i);
        si[i]=-sin(2.*pi*frequency/12000.*i);
        args[i]=sq(sin(i*pi/640.));
    }
    float out[2];
    double a[360*12];
    Controls base;
    for(int i=0;i<count;i++)base.set(i,p[i]);
    for(int j=0;j<n;j++,values+=9){
        *v=*before;
        v->target=base;
        v->touch(note);
        double last=0;
        for(int i=0;i<ms;i++){
            v->target=base;
            // Suppress the shipping cross-register gesture for comparison.
            v->target.v[slurring]=0.;
            double t=i+.5;
            double u=1.-smooth((t-values[0])/values[1]);
            double lift=1.-smooth((t-values[2])/(values[1]*.68));
            auto &d=v->target.v;
            d[pressure]*=1.-values[3]*u;
            d[gap]+=values[4]*u;
            d[jaw]=limit(d[jaw]-values[5]*u,0.,1.);
            d[tip]=values[6]*lift;
            d[seal]=values[7]*u;
            d[freeSpan]*=1.+values[8]*u;
            for(int k=0;k<48;k++){
                v->tick(out);
                if(k%4==0){
                    double x=v->s.cup.pc;
                    last+=.022*(x-last);
                    a[i*12+k/4]=x-last;
                }
            }
        }
        double arrival=ms,depth=1.e8,energy=0,coherence=0;
        for(int k=ms*12-640;k>=0;k-=72){
            double re=0,im=0,s=0;
            for(int m=0;m<640;m++){
                double x=a[k+m]*args[m];
                re+=x*co[m];im+=x*si[m];s+=x*a[k+m];
            }
            double power=2*(re*re+im*im)/(320*320);
            double ratio=power/(s/320.+1.e-12);
            if(k==ms*12-640){coherence=ratio;energy=s/320.;}
            if(ratio<.29||power<.092*energy||power<25000)break;
            arrival=(k+320)/12.;
        }
        for(int k=ms*12-144;k>=0;k-=72){
            double en=0;
            for(int m=0;m<144;m++)en+=sq(a[k+m]);
            depth=fmin(depth,en/144.);
        }
        *score++=arrival;*score++=sqrt(depth);*score++=sqrt(energy);*score++=coherence;
    }
}

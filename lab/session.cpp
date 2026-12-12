#include "../lib/Voice.h"
#include <memory>
using namespace sotto;
extern "C" void sweep(const double *p,int n,float *out){
    auto v=std::make_unique<Voice>();
    for(int k=0;k<count;k++)v->target.set(k,p[k]);
    v->control();
    auto &s=v->s;
    for(int i=-5000;i<n;i++){
        s.cup.prepare(s.pipe.input());
        double a=s.pipe.send(s.cup.tick(i==0?1e-10:0));
        if(i>=0){
            *out++=float(s.cup.pc*1e10);
            *out++=float(a*1e10);
        }
    }
}
// 1 ms target values. Optional half-rate phase space capture.
extern "C" void motion_run(const double* presets,int n,float *out,float *diag,uint32_t seed,const int *action){
    auto v=std::make_unique<Voice>();
    v->human.rng.seed=seed|1u;
    double hp=0,peak=0;
    bool held=false;
    for(int i=0;i<n;i++){
        for(int k=0;k<count;k++)v->target.set(k,*presets++);
        if(action&&action[i]!=-999){
            int next=action[i];
            if(!held&&next>0)v->place(peak);
            v->touch(next);held=next>0;
        }
        for(int j=0;j<48;j++){
            v->tick(out);out+=2;
            if(action){
                hp+=.008*(v->s.cup.pc-hp);
                peak=fmax(peak*.9995,fabs(v->s.cup.pc-hp));
            }
            if(diag){
                auto &a=*v;
                double z[]={a.raw,a.breathP,a.human.drive,a.s.tract.mouth,a.s.cup.pc,
                    a.s.lips.gap*1000,a.s.lips.top.x*1000,a.s.lips.bottom.x*1000,
                    (a.s.lips.sweep-a.s.lips.storage)*1000,a.s.lips.jet*1000,a.s.lips.speed,
                    a.s.pipe.flux()*1000,a.human.volume,a.human.emb.hz,a.studio.peak,
                    a.s.tract.inlet*1000};
                for(double d:z)*diag++=(float)d;
            }
        }
    }
}
extern "C" void run(const double *p,int n,float *out,float *diag,uint32_t seed){
    motion_run(p,n,out,diag,seed,nullptr);
}

extern "C" void axial(const double *p,int n,float *out){
    auto v=std::make_unique<Voice>();
    for(int k=0;k<count;k++)v->target.set(k,p[k]);
    v->control();
    auto &s=v->s;
    auto &h=s.pipe.horn;
    for(int i=-5000;i<n;i++){
        s.cup.prepare(s.pipe.input());
        double a=s.pipe.send(s.cup.tick(i==0?1.e-11:0.));
        if(i>=0){
            *out++=float(s.cup.pc*1e11);
            *out++=float((h.exterior?h.bell.pressure():h.dipole*h.bellZ)*1e11);
            *out++=float(s.pipe.flux()*1e11);
            *out++=float(a*1e11);
        }
    }
}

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

// Two experiments characterize the complete two-port. A fixed dissipative
// load at the narrow end keeps both impulse responses short.
extern "C" void isolate(const double *p,int n,double *out,double *profile){
    auto v=std::make_unique<Voice>();
    for(int k=0;k<count;k++)v->target.set(k,p[k]);
    v->control();
    auto &cu=v->s.cup;
    for(auto& s:cu.bowl.state){
        *profile++=s.at;
        *profile++=s.radius;
    }
    double z=rho*c/cu.aperture;
    Cup ready=cu;
    for(int end=0;end<2;end++){
        cu=ready;
        cu.Z=z;
        for(int i=0;i<n;i++){
            double a=i==0&&end==0?1.e-12:0.;
            double b=i==0&&end==1?1.e-12:0.;
            cu.prepare(b*z);
            double u=cu.tick(a);
            *out++=cu.pc*(1.e12/z);
            *out++=(b+u)*1.e12;
        }
    }
}

// Write just the motor commands produced by live interpretation, before
// muscle smoothing. The document can be edited and performed on its own.
extern "C" void annotate(const double* in,int n,const int* action,uint32_t seed,double* out){
    auto v=std::make_unique<Voice>();
    v->human.rng.seed=seed|1u;
    double hp=0,peak=0;
    bool held=false;
    for(int i=0;i<n;i++){
        for(int k=0;k<count;k++)v->target.set(k,*in++);
        if(action[i]!=-999){
            if(!held&&action[i]>0)v->place(peak);
            v->touch(action[i]);held=action[i]>0;
        }
        auto phrasing=v->phrasing;
        auto cmd=v->target;
        phrasing.move(cmd);
        for(double value:cmd.v)*out++=value;
        for(int j=0;j<48;j++){
            float pair[2];
            v->tick(pair);
            hp+=.008*(v->s.cup.pc-hp);
            peak=fmax(peak*.9995,fabs(v->s.cup.pc-hp));
        }
    }
}

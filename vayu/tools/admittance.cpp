// Drive the actual cup with one sample of weak volume velocity. As in
// lab/session.cpp, do not excite the lip or listener. Use the ported block.
#define SOTTO_RETURN_LEAD
#define SOTTO_DRILLED
#define SOTTO_FLUX
#include "Voice.h"
#include <memory>
using namespace sotto;

extern "C" int admittance(const double *p,int size,int n,float *out,const float *field,int width){
    if(size!=count || (field && width!=Bell::size))return -1;
    auto v=std::make_unique<Voice>();
    for(int k=0;k<count;k++)v->target.set(k,p[k]);
    v->control();
    auto &s=v->s;
    auto &h=s.pipe.horn;
    if(!h.exterior || !h.lined)return -2;
    if(field){h.bell.install(field);h.bell.portion=1.;}
    for(int i=-5000;i<n;i++){
        s.cup.prepare(s.pipe.input());
        double a=s.pipe.send(s.cup.tick(i==0?1.e-11:0.));
        if(i>=0){
            *out++=float(s.cup.pc*1e11);
            *out++=float(h.bell.pressure()*1.e11);
            *out++=float(s.pipe.flux()*1.e11);
            *out++=float(a*1.e11);
        }
    }
    return 0;
}

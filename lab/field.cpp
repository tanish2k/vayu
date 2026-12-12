// Diagnostic tap at each side of the main tube. Not used in playback.
#include "../lib/Voice.h"
#include <memory>
using namespace sotto;
extern "C" void track(const double *presets,int n,float *out,uint32_t seed){
    auto v=std::make_unique<Voice>();
    v->human.rng.seed=seed|1u;
    for(int i=0;i<n;i++){
        for(int k=0;k<count;k++)v->target.set(k,*presets++);
        v->control();
        auto &p=v->s.pipe;
        auto &h=p.horn;
        for(int j=0;j<48;j++){
            double aa[2];
            for(int k=0;k<2;k++){
                aa[k]=v->human.push(v->s,v->current.v[air]);
                auto &l=v->s.lips;
                double a[]={aa[k],v->s.cup.pc,v->s.tract.mouth,l.drop,l.gap*1000.,
                   l.top.x*1000.,l.top.y*1000.,l.bottom.x*1000.,l.bottom.y*1000.,
                   l.speed,l.sweep*1000.,l.jet*1000.,p.forward.tap(1),p.incident,p.back.tap(1),
                   p.straightBack,p.returning,h.flare.toRight(),p.outFlow*1000.,h.dipole*1000.,
                   p.delay,h.lead.dist*v->current.v[radius],h.flare.dist*v->current.v[radius],
                   v->s.cup.ut*1000.};
                for(double e:a)*out++=float(e);
            }
            float x[2];
            double raw=v->decimate.tick(aa[0],aa[1]);
            double breath=v->human.radiate(v->s,v->current.v[air]);
            v->studio.tick(raw,breath,v->current.v[distance],v->current.v[room],v->current.v[gain],x);
        }
    }
}

#include "../lib/Voice.h"
#include <memory>
using namespace sotto;
extern "C" void measure_tract(const double *controls,int n,float *out,double meanFlow){
    auto v=std::make_unique<Voice>();
    for(int k=0;k<count;k++)v->target.set(k,controls[k]);
    v->control();
    auto &t=v->s.tract;
    // Linearize about a steady flow by subtracting a second matched airway.
    auto reference=t;
    constexpr double strength=1.e-9;
    for(int i=-13510;i<n;i++){
        t.prepare(0.);
        reference.prepare(0.);
        t.tick(meanFlow+(i==0?strength:0.));
        reference.tick(meanFlow);
        if(i>=0){
            *out++=(reference.mouth-t.mouth)/strength;
            *out++=(reference.rearP-t.rearP)/strength;
            *out++=(t.inlet-reference.inlet)/strength;
        }
    }
    for(auto &j:t.air.node)*out++=j.areaMM;
    *out++=t.air.oralVolume;
}

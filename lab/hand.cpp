// Laboratory state traces. The input is one posture. With no smoothed
// gain, the listener hears the direct pressure, wall, air and room terms.
#include "../lib/Voice.h"
#include <memory>
using namespace sotto;
extern "C" int blow(const double *p,int ms,int start,int stop,int seed,double *features,float *acoustic){
    auto v=std::make_unique<Voice>();
    v->human.rng.seed=seed|1;
    for(int j=0;j<count;j++)v->target.set(j,p[j]);
    v->target.set(pressure,0.);
    double prev=0.;
    for(int i=0;i<ms;i++){
        if(i==start){
            v->target.set(pressure,p[pressure]);
            v->place(0.);
            v->touch(58);
        }
        if(i==stop){
            v->target.set(pressure,0.);
            v->touch(0);
        }
        double a=0.,b=0.,flow=0.,dtone=0.,f=0.,mouth=0.,g=0.,e=0.;
        auto &s=v->s;
        for(int k=0;k<48;k++){
            float out[2];
            v->tick(out);
            const double y=.5*(out[0]+out[1]),q=s.cup.pc;
            if(!(fabs(q)<154000.&&fabs(y)<.88&&fabs(v->raw)<4500.))return i+1;
            a+=q;b+=sq(q);flow+=s.lips.jet;dtone+=sq(y-prev);
            prev=y;
            mouth+=s.tract.mouth;g+=s.lips.gap;e+=sq(y);
            f+=v->human.rim.actual;
            if(acoustic){
                *acoustic++=float(q);*acoustic++=float(s.tract.mouth);
                *acoustic++=float(y);
            }
        }
        auto &h=v->human;
        const double field[]={a/48.,b/48.,flow*(1000./48.),dtone/48.,f/48.,
            mouth/48.,g*(1000./48.),e/48.,h.drive,h.rim.x*1000.,h.emb.hz,h.emb.relax,
            h.rim.load,h.rim.coupling,h.volume,h.emb.quality};
        for(double d:field)*features++=d;
    }
    return 0;
}

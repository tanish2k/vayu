// Response of a sounding instrument to one small shift of each muscle.
#include "../lib/Voice.h"
#include <memory>
using namespace sotto;
extern "C" void increments(const double *steady,int note,int seed,int hold,int span,
                             const double *commands,int n,float *out){
    auto first=std::make_unique<Voice>(),probe=std::make_unique<Voice>();
    auto &x=*first;
    x.human.rng.seed=seed|1u;
    for(int k=0;k<count;k++)x.target.set(k,steady[k]);
    x.touch(note);
    float pair[2];
    for(int j=0;j<hold*48;j++)x.tick(pair);
    // Stop automatic movements. Run to equilibrium under the same load.
    x.touch(-2);
    for(int j=0;j<181*48;j++)x.tick(pair);
    for(int i=0;i<n;i++){
        auto &v=*probe;v=x;
        for(int k=0;k<count;k++)v.target.set(k,*commands++);
        for(int j=0;j<span*48;j++){
            v.tick(pair);
            *out++=.5f*(pair[0]+pair[1]);*out++=float(v.s.cup.pc);
        }
    }
}

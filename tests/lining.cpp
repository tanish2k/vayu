// At fixed geometry a wall junction can only absorb energy.
#include "../lib/Pipe.h"
#include <cstdio>
#include <cassert>
#include <initializer_list>
#include <cmath>
using namespace sotto;
int main(){
    double peak=0.,settle=0.,total=0.;
    for(double ra:{1.56,2.85,6.,13.})for(double rb:{1.32,5.825,10.,18.}){
        for(double k:{.5,1.,3.5}){
            DiffusiveStep m;
            m.set(ra*.001,rb*.001,c/rate,k);
            for(int i=0;i<8711;i++){
                double before=m.energy();
                double a=i<5100?950.*sin(.32*i+.978)+330.*cos(.0268*i):0.;
                double b=i<2800?1100.*cos(.026*i)-200.*sin(.006*i):0.;
                double u,v;
                m.scatter(a,b,u,v);
                double work=dt*((sq(a)-sq(u))/m.left+(sq(b)-sq(v))/m.right);
                double r=m.energy()-before-work;
                assert(isfinite(m.energy())&&r<1.e-18);
                peak=fmax(peak,m.energy());
                settle=fmax(settle,r);
                total+=work;
            }
        }
    }
    printf("Maximum stored energy %g J, work %g J, worst surplus %g J\n",peak,total,settle);
    assert(total>0.);
}

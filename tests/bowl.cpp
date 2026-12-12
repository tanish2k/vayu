// Discrete energy and through-flow checks for the detailed mouthpiece.
#include "../lib/Pipe.h"
#include <cassert>
#include <cstdio>
#include <initializer_list>
using namespace sotto;
int main(){
    double worst=-1.,maxDC=0.,most=0.;
    for(double vol:{.25,1.42,5.6,10.})for(double rim:{5.7,8.35,15.4})
    for(double r:{1.1,1.83,3.2,6.})for(double shape:{-.86,0.,.86}){
        Body b;
        b.profileCup=true;b.cup=vol*1.e-6;b.rim=rim*.001;
        b.throat=r*.001;b.curvature=shape;b.neck=.005;
        Cup m;
        const double z=rho*c/area(b.throat);
        m.set(b,z);
        auto &w=m.bowl;
        double sum=0.;
        for(auto &j:w.state)sum+=j.V;
        assert(fabs(sum-b.cup-b.neck*m.aperture)<1.e-18);
        for(int i=0;i<3400;i++){
            double e=w.energy();
            double a=i<220?.00015*sin(.2762*i):0.;
            double back=i<320?-110.*cos(.1685*i):0.;
            m.prepare(back);
            double out=m.tick(a);
            double residual=w.energy()-e-dt*(m.pc*a-(2.*back+z*out)*out);
            assert(residual<1.e-15);
            worst=fmax(worst,residual);
            most=fmax(most,w.energy());
        }
        assert(isfinite(w.energy())&&w.energy()<1.e-8);
        if(r==1.83&&vol==1.42&&rim==8.35){
            for(double speed:{5.,10.,20.,30.}){
                double u=m.aperture*speed,level=0.;
                for(int i=0;i<46000;i++){
                    m.prepare(0.);
                    m.tick(u);
                    level=(m.pc-z*u)/u;
                }
                double expected=w.effective+w.loss*u;
                maxDC=fmax(maxDC,fabs(level/expected-1.));
                if(shape==0.)printf("%.2f mm deep. At %.0f m/s, steady cup resistance %.3f MOhm\n",
                    w.depth*1000.,speed,level*.000001);
            }
        }
    }

    printf("peak stored %.4g J, greatest residual %.4g J, DC error %.5g\n",most,worst,maxDC);
    assert(maxDC<1.e-6);
}

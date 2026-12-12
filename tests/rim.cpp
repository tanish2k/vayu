#include "../lib/Voice.h"
#include <initializer_list>
#include <cassert>
#include <cstdio>
using namespace sotto;
static double potential(double x,double depth,double A){
    double e=fmax(0.,x)/depth;
    return depth*A*sq(e)*(.5+1.95*sq(e));
}
int main(){
    for(double radius:{5.7,8.35,15.4})for(double width:{1.6,3.15,7.8})for(double mm:{3.,4.9,8.}){
        Rim r;
        double k=Rim::modulus*1.e-6*(area(radius+width)-area(radius));
        double pad=mm*.001;
        for(double f:{1.,7.2,38.,4.,17.,2.,5.}){
            double last=1.e4;
            for(int i=0;i<2490;i++){
                r.contact(f,pad,k);
                double z=.5*Rim::mass*sq(r.velocity)+potential(r.x,pad,k)
                        +.5*Rim::stiffness*sq(r.x-r.creep)-f*r.x;
                assert(z<=last+1.e-10);
                last=z;
                assert(r.actual>=0.&&r.actual<62.);
                assert(r.x<.011&&r.x>-.004);
            }
            assert(fabs(r.actual-f)<.001);
        }
    }
    printf("Nominal indentation %.4f mm. Force and energy checks passed.\n",Rim::resting());
}

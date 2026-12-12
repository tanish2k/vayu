// Numerical passivity at a moving valve end, continuous motion, felt stops.
#include "../lib/Voice.h"
#include <cstdio>
#include <cassert>
using namespace sotto;
// The wave-power difference is P U - (2 a + U) U. Substituting the
// trapezoidal inertance gives (memory_new^2 - memory_old^2)/4 + R U^2.
static double energy(const Port& p){return .25*sq(p.stored);}
int main(){
    Valve v;
    RNG random;
    double maxDeviation=-100.,maxSpeed=0.;
    int impacts=0,last=-100;
    double old=0.;
    for(int k=0;k<96000*3;k++){
        int phase=k/4800;
        double target=phase%2==0?0.:1.;
        if(phase>=20)target=.5+.5*sin(.000592*k);
        if(k%96==0)v.set(.179,.005825,1.,target,1.27,1.,0);
        auto &q=v.left;
        double before=energy(q.through)+energy(q.loop);
        double s=random.white()*3.e3,a=random.white()*4.e3,b=random.white()*4.e3;
        v.read();
        double i=1./fmax(.0005,v.areaA)-1.,j=1./fmax(.0005,v.areaB)-1.;
        q.prepare(a,b,i*v.sleeve,j*v.sleeve,i,j,.0062);
        double y=q.result(s);
        q.finish(s,v.shortR,v.longR);
        double after=energy(q.through)+energy(q.loop);
        double p=v.shortR.tap(1),r=v.longR.tap(1);
        double delta=after-before+sq(y)+sq(p)+sq(r)-sq(s)-sq(a)-sq(b);
        maxDeviation=fmax(maxDeviation,delta);
        assert(delta<1.e-4&&isfinite(delta));
        assert(v.pos>=0&&v.pos<=1.&&v.areaA>=0.&&v.areaB>=0.);
        assert(v.areaA+v.areaB<1.00000001);
        if(v.pos==0.)assert(fabs(y-a)<1.e-5&&fabs(p-s)<1.e-5);
        if(v.pos==1.)assert(fabs(y-b)<1.e-5&&fabs(r-s)<1.e-5);
        if(v.contact!=0.){
            if(phase<20){
                impacts++;
                assert(k-last>100);
                last=k;
            }
            v.contact=0.;
        }
        double speed=fabs(v.pos-old)*rate*v.stroke;
        maxSpeed=fmax(speed,maxSpeed);
        old=v.pos;
    }
    printf("Felt hits %d, peak piston speed %.3f m/s, maximum energy increment %.3g\n",impacts,maxSpeed,maxDeviation);
    assert(impacts==19&&maxSpeed>1.&&maxSpeed<5.);
}

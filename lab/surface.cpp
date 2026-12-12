// Continuous two-step drive into the actual coupled instrument. No microphone.
// Return either all diagnostics or a cheap time-decimated response for a scan.
#include "../lib/Voice.h"
#include <memory>
using namespace sotto;
extern "C" int audition(const double *input,int n,double soft,double strong,int stride,
                         float *out,double *quality){
    auto p=std::make_unique<Voice>();
    for(int i=0;i<count;i++)p->target.set(i,input[i]);
    p->control();
    auto &s=p->s;
    auto &l=s.lips;
    auto &e=p->human.emb;
    double high=0.,mismatch=0.,work=0.,air=0.,storage=0.,kinetic=0.;
    double drive=0.;
    for(int i=0;i<n;i++){
        double t=dt*i;
        double v=soft*smooth(t/.069)+(strong-soft)*smooth((t-.337)/.082);
        drive+=.0052*(v-drive);
        double x=s.tick(drive,e);
        double z=s.cup.pc;
        if(!(fabs(z)<25000&&fabs(l.gap)<.0065&&fabs(l.top.x)<.009&&fabs(l.bottom.x)<.009))
            return -(i+1);
        if(e.tissue){
            auto &a=s.tract;
            double pm=a.p0-a.res*l.mouthFlow;
            double err=pm*l.mouthFlow-z*l.flow-l.tissuePower-l.jetPower;
            mismatch=fmax(mismatch,fabs(err));
            if(t>.51){
                work+=l.tissuePower;air+=l.jetPower;storage+=l.storage*z;kinetic+=l.sweep*l.drop;
            }
        }
        high=fmax(high,fabs(z));
        if(i%stride==0){
            const double row[]={x,s.tract.mouth,z,l.gap*1.e3,l.top.x*1.e3,l.bottom.x*1.e3,
                l.sweep*1.e3,l.jet*1.e3,l.flow*1.e3,l.slit*1.e6,l.storage*1.e3,
                l.top.y*1.e3,l.bottom.y*1.e3,l.speed,l.touchForce,l.openFraction};
            for(auto a:row)*out++=float(a);
        }
    }
    double norm=1./fmax(1.,n-.51*rate);
    quality[0]=high;quality[1]=mismatch;
    quality[2]=work*norm;quality[3]=air*norm;quality[4]=storage*norm;quality[5]=kinetic*norm;
    return 0;
}

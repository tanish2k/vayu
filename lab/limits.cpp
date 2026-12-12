// Follow a pressure step, an intentional interruption and a change of tract.
#include "../lib/Voice.h"
#include <memory>
using namespace sotto;
extern "C" int endurance(const double *input,int ms,double *peak){
    auto obj=std::make_unique<Voice>();
    auto &p=*obj;
    for(int i=0;i<count;i++)p.target.set(i,input[i]);
    auto &s=p.s;auto &l=s.lips;
    const double old=p.target.v[tongue],cc=p.target.v[mouth];
    for(int j=0;j<ms;j++){
        if(j==91)p.target.set(seal,.95);
        if(j==110)p.target.set(seal,0.);
        if(j==130){
            p.target.set(tongue,1.-old);
            p.target.set(mouth,124.-cc);
        }
        if(j==211)p.target.set(pressure,0.);
        if(j==224)p.target.set(inhale,.85);
        if(j==258)p.target.set(inhale,0.);
        for(int k=0;k<48;k++){
            float out[2]{};
            p.tick(out);
            double q[]={s.cup.pc,s.tract.mouth,l.gap*1e3,l.top.x*1e3,l.bottom.x*1e3,
                l.top.y*1e3,l.bottom.y*1e3,l.jet*1.e3,l.speed,l.top.vy,l.bottom.vy,
                p.raw,p.breathP,p.studio.peak,s.tract.inlet*1000.,p.human.volume};
            for(int k=0;k<16;k++){
                if(!isfinite(q[k]))return j+1;
                if(peak[k]<fabs(q[k]))peak[k]=fabs(q[k]);
            }
            if(fabs(s.cup.pc)>=175000||fabs(p.raw)>=5000||fabs(l.gap)>.05||
               fabs(out[0])>1.||fabs(out[1])>1.||fabs(s.tract.mouth)>1.e6)return j+1;
        }
    }
    return 0;
}

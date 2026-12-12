// The voluntary wall source must move the correct amount of air.
// With fixed geometry, a passive unforced airway can only lose energy.
#include "../lib/Voice.h"
#include <cassert>
#include <cstdio>
using namespace sotto;
static double energy(const Airway& a){
    double all=Airway::capacity*sq(a.terminal);
    for(const auto& j:a.node)
        all+=2.*j.layer.energy()+(j.mass*sq(j.U)+j.conduct*sq(j.P)+j.surface*j.body*sq(j.W))*Airway::d
           +j.spring*j.surface*sq(j.D);
    return .5*all;
}
static void init(Airway& a,double cc,double h,double tip,double place=.3){
    a.set(cc,h,tip,42,170,place,1.);
    a.aspiration(0,0,0,0);
}
int main(){
    Airway a;
    init(a,43.,.75,1.);
    double balance=0.,volume=0.,peak=0.,qmax=0.,storage=0.,tissue=0.;
    for(int ms=0;ms<990;ms++){
        const double t=smooth((ms-10.)/180.);
        double tip=1.-.999*smooth((ms-94.)/32.)*(1.-smooth((ms-149.)/24.));
        init(a,43.-9.*t,.75-.63*t,tip,.3+.51*t);
        for(int k=0;k<96;k++){
            for(auto &src:a.motion)balance+=dt*src.flow;
            for(auto &j:a.node){storage-=a.d*j.conduct*j.P+j.layer.gas();tissue-=j.surface*j.D;}
            a.prepare(0.);
            a.tick(0.);
            for(auto &j:a.node){storage+=a.d*j.conduct*j.P+j.layer.gas();tissue+=j.surface*j.D;}
            volume+=dt*a.inlet;
            peak=fmax(peak,fabs(a.mouth));
            qmax=fmax(qmax,fabs(a.inlet));
            for(auto &j:a.node)assert(isfinite(j.P));
        }
    }
    printf("9 cm3 contraction, integrated wall %.9f, inlet %.9f cm3, peak %.1f Pa, %.3f L/s\n",
           balance*1.e6,volume*1.e6,peak,qmax*1.e3);
    assert(fabs(balance+storage+tissue+9.e-6)<1.e-14);
    assert(fabs(volume+9.e-6)<1.e-12);
    printf("Tissue %.9g, gas %.9g, terminal %.9g cm3\n",tissue*1.e6,storage*1.e6,a.terminal*a.capacity*1.e6);
    assert(peak>0&&peak<6000);
    RNG rng;
    for(int i=0;i<12;i++){
        Airway tract;
        init(tract,45.+13.*rng.white(),.5+.26*rng.white(),i%2?.001:1.);
        double total=0.,worst=0.;
        for(int k=0;k<17000;k++){
            double p=k<5000?1570.*rng.white():0.;
            double u=k<5000?.00019*rng.white():0.;
            double old=energy(tract);
            tract.prepare(p);
            tract.tick(u);
            double work=dt*(p*tract.inlet-tract.mouth*u);
            total+=work;
            double newE=energy(tract);
            assert(isfinite(newE));
            worst=fmax(worst,newE-old-work);
        }
        printf("Tract %2d, boundary work %.4g J, residual %.3g, peak excess %.3g J\n",
               i,total,energy(tract)/total,worst);
        assert(total>0.);
        assert(energy(tract)<total*1.e-5);
        assert(worst<1.e-15);
    }
}

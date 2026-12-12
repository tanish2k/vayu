// Constitutive and junction checks independent of the instrument.
#include "../lib/Voice.h"
#include <cassert>
#include <initializer_list>
#include <cstdio>
using namespace sotto;
using Duct=Airway::Nose;
using Cell=Airway::Cell;
using Branch=Duct::Sinus;
constexpr double d=Airway::d;
static double E(const Cell &c){
    return c.layer.energy()+.5*(d*(c.mass*sq(c.U)+c.conduct*sq(c.P)+c.surface*c.body*sq(c.W))
               +c.spring*c.surface*sq(c.D));
}
static double E(const Branch& b){
    return .5*(b.mass*d*sq(b.U)+sq(b.P)/b.inverseC);
}
static double stored(const Duct &n){
    double v=.5*n.mass*d*n.a*sq(n.last);
    for(auto &e:n.duct)v+=E(e);
    for(auto &s:{&n.left,&n.right}){
        for(auto &e:s->tube)v+=E(e);
        v+=E(s->maxillary)+E(s->sphenoid);
    }
    return v;
}
static void resonance(Branch s,double reference){
    double peak=0.,f=0.;
    for(int k=100;k<1500;k++){
        double om=2.*pi*k;
        double loss=1./s.slope-s.mass-d*s.inverseC;
        double y=1./sqrt(sq(loss)+sq(om*s.mass*d-s.inverseC/om));
        if(y>peak){f=k;peak=y;}
    }
    printf("sinus %.0f Hz, paper %.0f Hz\n",f,reference);
    assert(fabs(f/reference-1.)<.027);
}
int main(){
    Duct n;
    n.set(165.,0.);
    resonance(n.right.sphenoid,534.);
    resonance(n.left.sphenoid,989.);
    resonance(n.right.maxillary,678.);
    resonance(n.left.maxillary,654.);
    for(int k=0;k<24000;k++){
        n.prepare(0.,0.,0.);
        n.tick(-150.);
    }
    double r=150./(n.flow*1.e6);
    printf("At 150 Pa, %.2f L/s, resistance %.3f Pa s/cm3\n",n.flow*1.e3,r);
    assert(.12<r&&r<.38);
    assert(fabs(n.left.flow+n.right.flow-n.flow)<1.e-9);
    RNG rng;
    for(double a:{.5,13.,29.,78.,135.,180.}){
        Duct b;b.set(a,0.);b.a=b.target;
        double total=0.,worst=0.,input=0.,output=0.;
        for(int k=0;k<96000;k++){
            double prev=stored(b);
            double p=k<4000?rng.white()*92.:0.;
            b.prepare(0.,0.,0.);
            b.tick(p);
            double work=-p*b.flow*dt;
            input+=dt*b.flow;
            output+=dt*(b.left.flow+b.right.flow);
            total+=work;
            double energy=stored(b);
            assert(isfinite(energy));
            worst=fmax(worst,energy-prev-work);
        }
        printf("Port %6.1f mm², residual %.2g, excess %.3g J, net volume %.3g m3\n",
               a,stored(b)/total,worst,output-input);
        assert(stored(b)/total<1.e-6);
        assert(worst<1.e-12);
        assert(fabs(input-output)<1.e-11);
    }
}

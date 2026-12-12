// Audit the six openings per valve using only the public wave states.
// No pressure from the player's lips is fed back in this test.
#include <cmath>
#include <cstdio>
#include <cstdint>
#include <cstdlib>
#include <algorithm>
#include <array>
#define SOTTO_RETURN_LEAD
#define SOTTO_DRILLED
#include "Pipe.h"
using namespace sotto;
static double leak=0,mass=0,power=0,passive=0,maxP=0,shut=0,thru=0;
static int tests=0,active=0,both=0;
static void check(bool ok){if(!ok)std::abort();}
using Cache=std::array<double,6>;
static Cache memory(const Valve &v){
   return {v.left.through.stored,v.left.loop.stored,
           v.start.window.stored,v.end.window.stored,
           v.right.loop.stored,v.right.through.stored};
}
static void ledger(const Port &e,double p,double out,double prev,double aperture){
   tests++;
   double q=e.flow;
   // The shutter has no mass source. The two travelling pressures on
   // the inside of a port independently determine volume velocity.
   mass=std::max(mass,fabs((out-e.incident)-q));
   if(aperture==0.)leak=std::max(leak,fabs(out-e.incident));
   if(aperture>0.&&aperture<1.)active++;
   maxP=std::max(maxP,fmax(std::abs(p),std::abs(out+e.incident)));
   // Upstream - downstream work is the change in stored energy plus
   // positive loss. Include intentional damping of the storage state.
   double work=q*(p-(out+e.incident));
   double change=.25*(e.stored*e.stored-prev*prev);
   double loss=work-change;
   double coeff=fmin(.99965,e.root*3.);
   double unfiltered=2.*e.root*q-prev;
   double dissipated=e.drop*q*q+.25*(1.-coeff*coeff)*unfiltered*unfiltered;
   passive=std::max(passive,-loss);
   power=std::max(power,fabs(loss-dissipated));
}
static void audit(const Valve &v,const Cache &cache){
    const auto &a=v.start,&b=v.end;
    const auto &l=v.left,&r=v.right;
    ledger(l.through,l.pressure,v.shortR.tap(1),cache[0],v.areaA);
    ledger(l.loop,l.pressure,a.outward.tap(1),cache[1],v.areaB);
    ledger(a.window,a.pressure,a.inward.tap(1),cache[2],v.areaB);
    ledger(b.window,b.pressure,b.inward.tap(1),cache[3],v.areaB);
    ledger(r.loop,r.pressure,b.outward.tap(1),cache[4],v.areaB);
    ledger(r.through,r.pressure,v.shortL.tap(1),cache[5],v.areaA);
    mass=std::max(mass,fabs(a.pressure-2.*v.longR.tap(1)-a.window.flow));
    mass=std::max(mass,fabs(b.pressure-2.*v.longL.tap(1)-b.window.flow));
    if(v.areaA>0&&v.areaB>0)both++;
    if(v.areaB==0.){
       leak=std::max(leak,fabs(a.window.flow)+fabs(b.window.flow));
       shut=std::max(shut,fabs(a.pressure));
    }
    if(v.areaB>.8)thru=std::max(thru,fabs(a.window.flow));
}
int main(){
  // Alternate broadband drive from either end. Reverse in mid-stroke,
  // hover about half-travel, then release. Sweep slide sizes too.
  uint32_t state=62171;
  auto rng=[&](){state=1664525u*state+1013904223u;return double(state)/4294967296.;};
  const double standard[]={.177,.09,.286};
  for(int j=0;j<3;j++)for(int sweep=0;sweep<4;sweep++){
     Valve v;
     double loss=sweep?1.:0.;
     double len=sweep==2?.025:sweep==3?.43:standard[j];
     double travel=sweep==3?2.:1.;
     for(int n=0;n<112000;n++){
        if(n%700==0){
           const double presses[]={0.,1.,0.,.50,.43,.58,.72,.29,1.,.18,0.,1.};
           double x=presses[(n/700)%12];
           v.set(len,.005825,loss,x,1.27,travel,j);
        }
        double a=1210.*sin(.048*n)+520.*sin(.0137*n)+305.*(2*rng()-1);
        double b=724.*sin(.086*n)+860.*sin(.034*n)+75.*(2*rng()-1);
        const Cache mem=memory(v);
        v.read();v.tick(a,b);
        audit(v,mem);
     }
  }
  const double t=1000.*area(.005825)/(rho*c);
  std::printf("%d interface solves, %d moving, %d with both branches open.\n",tests,active,both);
  std::printf("Peak pressure %.5g Pa, isolated %.5g Pa, bypass flux %.4g L/s.\n",maxP,shut,t*thru);
  std::printf("Continuity error %.6g L/s, shut leakage %.6g L/s.\n",t*mass,t*leak);
  std::printf("Power balance error %.6g mW, energy created per sample %.6g J.\n",t*power,passive*t*dt*.001);
  check(active>1000&&both>1000&&mass<1.e-9&&leak==0);
  check(thru>500&&shut>10&&maxP<100000&&passive<1.e-6&&power<1.e-6);
}

// Check the same wave variables and actuator equations as the worklet.
// Inject a pressure pulse before piston 3 and terminate piston 1 in
// a matched load. The first moment measures low-frequency delay after
// allowing inter-valve reflections and trapped high modes to die out.
#include <cmath>
#include <cstdio>
#include <algorithm>
#include <cstdlib>
#define SOTTO_RETURN_LEAD
#ifndef COMPARE_LUMPED
#define SOTTO_DRILLED
#endif
#include "Pipe.h"
using namespace sotto;
static double errP=0,errU=0,leak=0,strokeError=0;
static int partial=0;
static void check(const Horn &h){
#ifdef SOTTO_DRILLED
  for(int j=0;j<3;j++){
     const auto &v=h.valves[j];
     for(int k=0;k<2;k++){
       const auto &e=k?v.right:v.left;
       const double r=k?v.toRight:v.toLeft;
       const double q=e.through.flow+e.loop.flow;
       // At the face of the piston, p = incident + reflected and
       // q = incident - reflected in impedance-normalised units.
       errU=std::max(errU,std::abs(e.pressure-2.*r-q));
       const double p=(q-e.through.freeFlow-e.loop.freeFlow)/std::max(1.e-12,e.through.admit+e.loop.admit);
       errP=std::max(errP,std::abs(e.pressure-p));
     }
  }
#else
  for(int j=0;j<2;j++){
    const auto &a=h.valves[2-j].right,&b=h.valves[1-j].left;
    errP=std::max(errP,std::abs(a.pressure-b.pressure));
    double q=a.loop.flow+a.through.flow+b.loop.flow+b.through.flow;
    errU=std::max(errU,std::abs(q));
  }

#endif
  for(const auto &v:h.valves){
    for(auto end:{v.left,v.right}){
       if(!v.areaA)leak=std::max(leak,std::abs(end.through.flow));
       if(!v.areaB)leak=std::max(leak,std::abs(end.loop.flow));
    }
    if(v.areaA>0&&v.areaB>0)partial++;
  }
}
static Body setup(int mask){
  Body b;
  b.horn=true;b.length=1.351;b.station=.84;b.radius=.005825;
  b.extra[0]=.177;b.extra[1]=.09;b.extra[2]=.286;
  b.spacing=1.27;
  for(int i=0;i<3;i++)b.valves[i]=(mask>>i)&1;
  return b;
}
static double evaluate(int mask){
  Horn h;
  Body spec=setup(mask);
  spec.loss=0;
  h.set(spec);
  Radiation rad;
  rad.set(spec.profile[11]);
  double moment=0,net=0,flow=0;
#ifdef SOTTO_DRILLED
  // Band-limit the test pulse. With closed walls, a lossless pair
  // of facing cavities can retain ultrasonic energy for seconds.
  // A binomial pulse has unit sum and exact first moment 32 samples.
  double pulse=std::ldexp(1.,-64);
  for(int n=0;n<12000;n++){
    for(auto &v:h.valves)v.read();
    h.scatterBlock(pulse,0.);
    pulse*=double(64-n)/(n+1);
#else
  for(int n=0;n<=320;n++){
    h.prepare(n==0?1.:0.,rad,flow);
#endif
    if(n==0&&h.valves[2].left.pressure<=0.)std::abort();
    double x=h.valves[0].toRight;
    net+=x;moment+=x*n;
    check(h);
  }
  double delay=moment/net;
#ifdef SOTTO_DRILLED
  delay-=32.;
#endif
  const double mm=(delay-Horn::block)*c*1000/rate;
  double target=0;
  for(int j=0;j<3;j++){
    target+=1000*spec.extra[j]*spec.valves[j];
#ifdef SOTTO_CONTOURS
    // Never equate the physical length of an inclined port with its
    // propagation delay. The average of static compliance and inertance
    // is the DC phase length between matched leads.
    auto excess=[](int m,double length){
       return .5*(contours[m].mass+contours[m].volume)-1000.*length;
    };
    if(spec.valves[j])target+=excess(3*j+1,Drilling::start[j])+excess(3*j+2,Drilling::end[j]);
    else target+=excess(3*j,Drilling::direct[j]);
#endif
  }
  if(std::abs(1.-net)>1.e-6)std::abort();
  strokeError=std::max(strokeError,std::abs(target-mm));
  std::printf(" %d%d%d   DC increment %9.5f mm   error %+.6f mm   transmitted %.6f\n",mask&1,mask>>1&1,mask>>2,mm,mm-target,net);
  return delay;
}
int main(){
 for(int i=0;i<8;i++)evaluate(i);
 for(int start=0;start<8;start++)for(int end=0;end<8;end++){
    if(start==end)continue;
    Horn h;
    Body b=setup(start);
    h.set(b);
    Radiation r;
    r.set(b.profile[11]);
    double flow=0;
    for(int n=0;n<5250;n++){
       if(n==1497)h.set(setup(end));
       h.prepare(1274.*std::sin(2*pi*n/219.)+413.*std::cos(2*pi*n/73.),r,flow);
       check(h);
    }
    for(int i=0;i<3;i++)if(std::abs(h.valves[i].pos-((end>>i)&1))>1.e-4)return 3;
 }
 std::printf("56 transitions. Simultaneous overlaps %d. Max pressure residual %.4g Pa, sum of flows %.4g L/s, shut port %.4g L/s\n",
             partial,errP,errU*1.e3*area(.005825)/(rho*c),leak*1.e3*area(.005825)/(rho*c));
 return !(partial>0&&strokeError<.0001&&errP<1.e-8&&errU<1.e-8&&leak==0);
}

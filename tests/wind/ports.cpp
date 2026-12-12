// Check the same wave variables and actuator equations as the worklet.
// Inject a pressure pulse before the third piston and read the output of
// the first. The radiation load is far enough away that no bell reflection
// reaches the block during the measurement.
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
  for(int n=0;n<=320;n++){
    h.prepare(n==0?1.:0.,rad,flow);
    if(n==0&&h.valves[2].left.pressure<.9)std::abort();
    double x=h.valves[0].toRight;
    net+=x;moment+=x*n;
    check(h);
  }
  const double delay=moment/net;
  const double mm=(delay-Horn::block)*c*1000/rate;
  double target=0;
  for(int j=0;j<3;j++)target+=1000*spec.extra[j]*spec.valves[j];
  strokeError=std::max(strokeError,std::abs(target-mm));
  std::printf(" %d%d%d   added length %9.5f mm   error %+.6f mm   transmitted %.6f\n",mask&1,mask>>1&1,mask>>2,mm,mm-target,net);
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

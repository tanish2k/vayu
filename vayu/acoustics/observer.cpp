// VĀYU configures the physical return lead, a read-only tap on the valve
// branches, and simultaneous phase sampling of the body and horn.
// The real-time solver and all published Sotto presets remain shared.
#ifndef COMPARE_STRAIGHT
#define SOTTO_RETURN_LEAD
#endif
#include "Voice.h"
namespace sotto {
struct Branches {
    static constexpr int stride=80, bins=32, size=3*stride+8;
    float x[size];
    void sample(const Pipe &p){
        const auto &h=p.horn;
        if(!p.flared)return;
        for(int i=0;i<3;i++){
            const Valve &v=h.valves[i];
            float *o=x+stride*i;
            for(int k=0;k<bins;k++){
                double t=(k+.5)/bins;
                double f=v.longR.read(fmax(2.,t*v.len));
                double b=v.longL.read(fmax(2.,(1.-t)*v.len));
                o[k]=float(f+b);
                o[k+bins]=float(1000.*(f-b)/p.z);
            }
            o[64]=v.left.pressure; o[65]=v.right.pressure;
            o[66]=v.areaA;o[67]=v.areaB;
            o[68]=v.left.through.flow*1000./p.z;
            o[69]=v.left.loop.flow*1000./p.z;
            o[70]=v.pos;o[71]=v.speed;
            for(int j=0;j<8;j++){
                double u=2.+j*(5./7);
                o[72+j]=v.shortR.read(u)+v.shortL.read(9.-u);
            }
        }
        float *a=x+3*stride;
        a[0]=p.delay; a[1]=h.post;
        a[2]=h.leadEnd; a[3]=h.returning; a[4]=p.flux()*1000.;
        a[5]=p.incident; a[6]=p.straightBack; a[7]=p.z;
    }
    void write(float *out,const Branches &b,float w)const{
        for(int i=0;i<size;i++)out[i]=x[i]+(b.x[i]-x[i])*w;
    }
};
}
#define SOTTO_OBSERVER Branches
#include "Bridge.cpp"
static_assert(222+count+Scope::airValues+Branches::size<=1024);
EXPORT(both) void both(int active){
    scope.showColumn=scope.showPlayer=active>0;
}
EXPORT(sensorCount) int sensorCount(){
    return 222+count+Scope::airValues+Branches::size;
}

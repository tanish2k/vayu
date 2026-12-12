#include "../lib/Studio.h"
#include <memory>
using namespace sotto;
extern "C" void impulse(double distance,double radius,double heading,double aim,double wet,double width,double rt,int air,double level,float *output,int frames){
    auto s=std::make_unique<Studio>();
    s->pose(distance,radius,.48,heading,aim,0.,0.,0.,width,rt);
    for(int j=0;j<frames;j++){
        double x=j?0:level;
        s->tick(air?0.:x,air?x:0.,distance,wet,1.,output);
        output+=2;
    }
}

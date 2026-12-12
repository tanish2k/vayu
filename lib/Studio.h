#pragma once
#include "Pipe.h"
namespace sotto {
struct RNG {
    uint32_t seed=143;
    double white(){
        seed^=seed<<13;seed^=seed>>17;seed^=seed<<5;
        return (double(seed)/2147483648.-1.)*1.73205080757;
    }
};
struct Drift {
    double x{};
    double step(double alpha,RNG &rng){
        x+=(rng.white()*sqrt(alpha*(2.-alpha))-alpha*x);
        return x;
    }
};
struct Tone {
    double a1{},a2{},gain{},z1{},z2{};
    void set(double center,double Q){
        double f=2*pi*center/48000.;
        double a=sin(f)*.5/Q;
        a1=-2*cos(f)/(1+a);a2=(1-a)/(1+a);gain=a/(1+a);
    }
    double band(double input){
        double y=gain*input+z1;
        z1=-a1*y+z2;z2=-input*gain-a2*y;
        return y;
    }
};
struct HalfBand {
    Delay<64> d;
    double tick(double x,double y){
        static constexpr double k[]={-8.2557975724e-05,0.00053710608914,-0.0017027883173,0.0041153524661,-0.0085213275268,0.016008660084,-0.028464985634,0.050323924861,-0.097577464305,0.31536971561};
        d.write(x); d.write(y);
        double out=.5*d.tap(20);
        for(int i=0;i<10;i++) out+=k[i]*(d.tap(1+2*i)+d.tap(39-2*i));
        return out;
    }
};
#include "Room.h"
#include "Fittings.h"
} // namespace sotto

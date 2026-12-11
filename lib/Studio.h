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
struct Studio {
    // Direct air and aperture radiation are separate spatial sources.
    // Six early returns and a damped eight-path Householder diffuse tail.
    Delay<4096> bell,breath;
    Delay<4096> field[8];
    double damp[8]{},side{},wall{},hp{},low{},peak{};
    void tick(double signal,double air,double distance,double wet,double level,float *stereo){
        hp+=.0049*(signal-hp);
        signal-=hp;
        bell.write(signal);
        breath.write(air);
        double samples=distance*48000/c;
        double d=bell.read(samples);
        double l=d/distance;
        double r=bell.read(samples+1.45)/distance;
        side+=.53*(r-side);
        r=.81*r+.18*side;
        l+=breath.read(samples+62.)*1.1/(distance+.3);
        r+=breath.read(samples+69.)*.91/(distance+.3);
        double earlyL=.29*bell.tap(490)+.24*bell.tap(666)+.195*bell.tap(893)-.17*bell.tap(1153)+.13*bell.tap(1454)+.12*bell.tap(1792);
        double earlyR=.27*bell.tap(492)+.23*bell.tap(689)+.2*bell.tap(872)-.15*bell.tap(1144)+.14*bell.tap(1471)+.12*bell.tap(1782);
        double sum=0.;
        constexpr int sizes[]={1093,1277,1367,1669,1777,1951,2341,2551};
        constexpr double decay[]={.707,.665,.646,.587,.569,.537,.476,.444};
        for(int j=0;j<8;j++){
            damp[j]+=.64*(field[j].tap(sizes[j])-damp[j]);
            sum+=damp[j];
        }
        wall+=.55*(.23*(earlyL+earlyR)+.19*breath.tap(830)-wall);
        for(int j=0;j<8;j++){
            field[j].write((j&1?1.:-1.)*wall+(damp[j]-.25*sum)*decay[j]);
        }
        double lateL=damp[0]+damp[3]-damp[5]+damp[6];
        double lateR=damp[1]-damp[2]+damp[4]+damp[7];
        // High frequencies scatter and are absorbed by the walls.
        low+=.58*(.5*(earlyL+earlyR)-low);
        l+=wet*(.55*earlyL+.45*low+.72*lateL);
        r+=wet*(.55*earlyR+.45*low+.72*lateR);
        l*=level;r*=level;
        // Linked instantaneous safety ceiling. Unity gain below -2.5 dBFS.
        double hot=fmax(fabs(l),fabs(r));
        peak=fmax(hot,peak*.99970);
        double gain=peak>.75?.75/peak:1.;
        stereo[0]=float(gain*l);
        stereo[1]=float(gain*r);
    }
};
} // namespace sotto

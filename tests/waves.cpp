// Test the finite volume progressive wave against the analytic
// Bessel-Fubini series for a sinusoidal source before shock formation.
#include "../lib/Pipe.h"
#include <algorithm>
#include <cassert>
#include <cstdio>
#include <complex>
using namespace sotto;
int main(){
    constexpr double A=2300;
    for(double sigma:{0.01,.2,.6,.9,1.,1.7,3.5}){
        for(int period:{96,191}){
            double w=2*pi/period;
            double a=sigma/(A*w);
            const double distance=342.327;
            Delay<2048> d;
            Progressive wave;
            double e=0,mean=0;
            std::complex<double> z[11]{};
            for(int i=-period*70;i<period*8;i++){
                auto p=wave.read(d,distance,a)/A;
                assert(isfinite(p));
                d.write(A*sin(w*i));
                if(i<0)continue;
                double wt=w*(i-distance);
                mean+=p/(8.*period);
                e+=p*p/(4.*period);
                for(int k=1;k<11;k++)z[k]+=p*std::polar(1.,k*wt)/(4.*period);
            }
            double err=0;
            if(sigma<=1){
                for(int k=1;k<11;k++){
                    double v=2*jn(k,k*sigma)/(k*sigma);
                    err=fmax(err,fabs(v-abs(z[k])));
                }
            }
            printf("sigma %4.2f period %3d  dc %+.5f  E/E0 %.6f  max harmonic error %.6f\n",sigma,period,mean,e,err);
            assert(fabs(mean)<.00005);
            if(sigma<=1.){assert(err<.001);assert(fabs(e-1)<.003);}
            else if(sigma>1.1){assert(e<1&&e>.05);}
        }
    }
    // A steady pressure produces no added ripple, regardless of delay.
    for(double offset:{-2300.,150.,4900.}){
        Delay<2048> line;Progressive wave;
        for(int i=0;i<2048;i++)line.write(offset);
        for(int i=0;i<4000;i++){
            double x=wave.read(line,120+.0014*i,.0021);
            line.write(offset);
            assert(fabs(x-offset)<.000001);
        }
    }
}

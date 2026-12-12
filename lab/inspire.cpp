// Small-signal prediction of radiated noise in a fixed inspiratory posture.
#include "../lib/Airway.h"
#include <complex>
using namespace sotto;
using C=std::complex<double>;
constexpr int points=260,columns=7;
static void spectrum(const double *p,double *out){
    Airway a;
    double opening=p[0]*1.e-6,g=p[1]*1.e-6;
    a.set(p[2],p[3],1.,p[1],p[4],p[5],p[6]);
    double length=p[7]*.001+p[8]*sqrt(opening/pi);
    double r=a.trachealR,k=.5*rho/sq(opening);
    for(auto &n:a.node){r+=n.loss;k+=n.quadratic;}
    double pressure=p[9];
    double Q=2*pressure/(r+sqrt(sq(r)+4*k*pressure));
    *out++=Q*1.e3;
    *out++=a.node[a.dorsum].areaMM;
    *out++=double(a.dorsum);
    int src[columns]={a.lower,a.dorsum,a.N-10,a.N-6,a.N-4,a.N-2,a.N};
    for(int j=0;j<points;j++){
        double omega=2*pi*(j+1)*40.;
        C s(0.,omega);
        C z=1./(s*a.capacity+1./a.trachealR);
        C alpha=1.;
        C factor[columns];
        for(int i=0;i<a.N;i++){
            auto &n=a.node[i];
            for(int k=0;k<columns-1;k++)if(i==src[k])factor[k]=alpha;
            auto w=n.body*a.d;
            double d=1./n.yield-n.body-n.spring*a.d;
            C y=s*(n.conduct*a.d)+n.surface/(d+w*s+n.spring/s);
            z+=n.mass*a.d*s+n.loss+n.quadratic*2.*Q;
            for(int k=0;k<n.layer.terms;k++){
                double pole=n.layer.rates[k];
                auto h=s*(1.+pole*a.d)/(s+pole);
                z+=n.layer.R[k]*h;
                y+=n.layer.G[k]*h;
            }
            auto h=1./(1.+y*z);
            z*=h;alpha*=h;
        }
        factor[columns-1]=alpha;
        z+=(s*(rho*length)+rho*Q/opening)/opening;
        C pressureFactor=.25*rho*s/pi*alpha/z;
        for(int i=0;i<columns;i++)*out++=std::norm(pressureFactor/factor[i]);
    }
}
extern "C" void predict(const double *p,int count,double *out){
    for(int i=0;i<count;i++)spectrum(p+10*i,out+(3+columns*points)*i);
}

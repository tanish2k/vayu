// Positive-real approximations of the viscous series impedance and
// thermal shunt admittance. All rates are shared across cross sections.
struct Diffusion {
    static constexpr double d=.504*dt;
#include "Boundary.inc"
    double u[terms]{},p[terms]{},R[terms]{},G[terms]{};
    double series{},shunt{};
    void set(double inverseRadius,double mass,double compliance,double &M,double &C){
        double j=limit(inverseRadius*.025-1.,0.,53.9999999);
        int i=(int)j;
        auto value=[&](int port,int k){
            return mix(gain[i][port][k],gain[i+1][port][k],j-i);
        };
        series=shunt=0.;
        for(int k=0;k<terms;k++){
            R[k]=mass*value(0,k);
            G[k]=compliance*value(1,k);
            series+=R[k];shunt+=G[k];
        }
        M+=mass*value(0,terms)/d;
        C+=compliance*value(1,terms)/d;
    }
    void history(double &head,double &inlet)const{
        double a=0.,b=0.;
        for(int k=0;k<terms;k++){
            a+=u[k]*R[k];
            b+=p[k]*G[k];
        }
        head+=a;inlet+=b;
    }
    void update(double v,double z){
        for(int k=0;k<terms;k++){
            u[k]+=relax[k]*(v-u[k]);
            p[k]+=relax[k]*(z-p[k]);
        }
    }
    double gas()const{
        double x=0.;
        for(int k=0;k<terms;k++)x+=G[k]*p[k]*(1./rates[k]+d);
        return x;
    }
    double energy()const{
        double x=0.;
        for(int k=0;k<terms;k++)x+=(G[k]*sq(p[k])+R[k]*sq(u[k]))*(1./rates[k]+d);
        return x*.5;
    }
};

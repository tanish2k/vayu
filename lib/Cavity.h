// Reciprocal unit-power port pair. A generated shape holds the static
// compliance, inertance and the modal fit to a 3D pressure solution.
// SI at the boundaries. Inside, normalise pressure waves by the common
// local characteristic impedance. Per-sample storage is sum(x^2 + y^2)
// plus the two waves in transit, in squared travelling-pressure units.
struct CavityShape {
    static constexpr int modes=6, states=modes*2+3;
    struct Mode { double omega,a,b,h; };
    // Equivalent lengths in mm, respectively A/G and V/A.
    double mass,volume;
    double admit[3];
    Mode mode[modes+1];
    // One pressure and one through current per interior station.
    double field[12][states];
};
#include "Passages.inc"

struct Cavity {
    static constexpr int modes=CavityShape::modes;
    const CavityShape* spec{};
    double left{},right{},state[CavityShape::states]{};
    void set(int j){spec=&contours[j];}
    void tick(double incidentA,double incidentB){
        state[0]=left;state[1]=right;
        // Bilinear step for each undamped mode. The matrix of the
        // implicit two-port boundary is constant for a given bore.
        const auto &m=spec->mode;
        double e[modes+1];
        e[0]=state[2];
        double a=incidentA-m[0].a*e[0];
        double b=incidentB-m[0].b*e[0];
        for(int j=1;j<=modes;j++){
            const auto &v=m[j];
            e[j]=v.h*(state[1+2*j]-v.omega*state[2+2*j]);
            a-=v.a*e[j];
            b-=v.b*e[j];
        }
        const auto &g=spec->admit;
        const double l=g[0]*a+g[1]*b,r=g[1]*a+g[2]*b;
        // Positive currents point into the two faces. These waves
        // reach their windows at the next sample, before any write.
        left=incidentA-l;right=incidentB-r;
        state[2]+=m[0].a*l+m[0].b*r;
        for(int j=1;j<=modes;j++){
            const auto &v=m[j];
            const double sum=2.*e[j]+v.h*(v.a*l+v.b*r);
            state[1+2*j]=sum-state[1+2*j];
            state[2+2*j]+=v.omega*sum;
        }
    }
    double field(int j)const{
        double sum=0;
        const auto &p=spec->field[j];
        for(int k=0;k<CavityShape::states;k++)sum+=p[k]*state[k];
        return sum;
    }
    double energy()const{
        double e=left*left+right*right;
        for(int i=2;i<CavityShape::states;i++)e+=state[i]*state[i];
        return e;
    }
};

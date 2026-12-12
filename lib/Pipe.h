#pragma once
#include <math.h>
#include <stdint.h>
namespace sotto {
constexpr double pi=3.141592653589793, rate=96000., dt=1./rate, rho=1.176, c=346.2, bulk=rho*c*c;
inline double limit(double x,double a,double b) {return x<a?a:(x>b?b:x);}
inline double sq(double x){return x*x;}
inline double area(double radius){return pi*sq(radius);}
inline double mix(double a,double b,double t){return a+t*(b-a);}
inline double smooth(double x){x=limit(x,0,1);return x*x*(3.-2.*x);}
struct Loss {
    double x[7]{},w[7]{};
    #include "Loss.inc"
    void set(double length,double radius,double loss){
        double index=limit(2.97e-5*length*loss/radius*2000.,0,79.99999);
        int m=(int)index;
        for(int j=0;j<7;j++)w[j]=mix(table[m][j],table[m+1][j],index-m);
    }
    double process(double v){
        double y=v;
        for(int j=0;j<7;j++){
            double t=(v-x[j])*g[j];
            y-=w[j]*(v-(x[j]+t));
            x[j]+=2*t;
        }
        return y;
    }
};
// Bidirectional cylindrical section. Continuous fractional transit time.
// Cubic Lagrange interpolation about the central two taps.
template<int N> struct Delay {
    static_assert((N&(N-1))==0);
    double data[N]{};
    int pos=0;
    void write(double v){data[pos]=v; pos=(pos+1)&(N-1);}
    double tap(int n)const{return data[(pos-n)&(N-1)];}
    double read(double delay)const{
        int n=int(delay);
        double u=delay-n, a=tap(n-1), b=tap(n), d=tap(n+1), e=tap(n+2);
        return b+u*(d-b-(1-u)/6*((2-u)*(a-2*b+d)+(1+u)*(b-2*d+e)));
    }
};
#include "Steepen.h"
struct Radiation {
    // Silva et al. (2009), Table 1. Bilinear transform of pressure reflection.
    double b0{},b1{},b2{},a1{},a2{},z1{},z2{};
    void set(double r,double flange=0){
        double k=2*rate*r/c,n=mix(.167,.182,flange)*k;
        double d=mix(1.393,1.825,flange)*k, e=mix(.457,.649,flange)*k*k;
        double norm=1/(1+d+e);
        b0=-(1+n)*norm;b1=-2*norm;b2=-(1-n)*norm;
        a1=(2-2*e)*norm;a2=(1-d+e)*norm;
    }
    double process(double incident){
        double y=b0*incident+z1;
        z1=b1*incident-a1*y+z2; z2=b2*incident-a2*y;
        return y;
    }
};
constexpr int holesCount=19;
struct Chimney {double at,radius,height,lift;};
struct Body {
    double length=1.065; // metres, beyond the mouthpiece
    double radius=.006;
    double cup=1.45e-6;
    double throat=.00186;
    double neck=.015;
    double loss=1;
    double nonlinearity=1;
    bool horn=false;
    double profile[12]={.002,.00402,.00479,.00522,.00605,.00724,.00931,.01101,.01383,.0175,.03166,.0615};
    double extra[3]={.179,.087,.276};
    double valves[3]={};
    double spacing=1.27,travelTime=1.,station=1.;
    bool holes=false,exterior=false;
    double distance=.95,aim=14,shedding=.61,hardware=.47;
    Chimney port[holesCount]{};
    bool profileCup=false,lining=false;
    double rim=.00835,curvature=0.,separation=.275;
    double receiver=.00216,venturi=.00464,leadQuarter=.00502,leadTip=.00569;
};
#include "Boundary.h"
#include "Bowl.h"
#include "Toneholes.h"
#include "Bell.h"
#include "Horn.h"
struct Pipe {
    Horn horn;
    Fingerboard board;
    bool ported=false;
    bool flared=false;
    double inletZ{},straightBack{};
    Delay<2048> forward,back;
    Loss fp,bp;
    Radiation rad;
    double delay{},z{},outFlow{},lastFlow{},incident{},returning{};
    double targetDelay{},warp{},extraLength{};
    Progressive fWave,bWave;
    void set(const Body &b){
        flared=b.horn;
        if(flared)horn.set(b);
        targetDelay=fmax(.018,b.length-(flared?horn.rigid():0))*rate/c;
        if(flared)targetDelay-=horn.postTarget;
        ported=b.holes&&!flared;
        if(ported)targetDelay=board.configure(b);
        if(!delay)delay=targetDelay;
        warp=b.nonlinearity*1.2/bulk;
        // Stretch distance to the radius of the main cylinder. This is an
        // accumulated weak-wave approximation, separate from the linear mesh.
        // Leff = integral radius / r(x) dx, including the open valve paths.
        extraLength=0.;
        if(flared){
            extraLength=(horn.lead.dist+horn.flare.dist)*b.radius*rate/c+Horn::block+horn.post;
            for(auto &v:horn.valves)extraLength+=v.pos*(v.len-v.direct);
        }
        z=rho*c/area(b.radius);
        inletZ=flared?horn.entrance:z;
        fp.set(targetDelay*c/rate,b.radius,b.loss);bp.set(targetDelay*c/rate,b.radius,b.loss);
        rad.set(flared?horn.flare.last:b.radius);
    }
    double input(){
        delay+=.012*(targetDelay-delay);
        double a=warp*(delay+extraLength);
        incident=fp.process(fWave.read(forward,delay,a));
        double reflection;
        if(flared)reflection=horn.prepare(incident,rad,outFlow);
        else if(ported)reflection=board.tick(incident,rad,z,outFlow);
        else {
            reflection=rad.process(incident);
            outFlow=(incident-reflection)/z;
        }
        straightBack=bp.process(bWave.read(back,delay,a));
        returning=flared?horn.returning:straightBack;
        back.write(reflection);
        return returning;
    }
    double flux()const{return flared&&horn.exterior?horn.bell.flow():outFlow;}
    double send(double flow){
        double f=returning+flow*inletZ;
        forward.write(flared?horn.send(f,straightBack):f);
        if(flared&&horn.exterior)return horn.bell.axial;
        // Exterior monopole pressure at 1 m. Flow at the actual opening.
        double radiation=ported?board.radiated:outFlow+(flared?horn.dipole:0);
        double p=(radiation-lastFlow)*rate*rho/(4*pi);
        lastFlow=radiation;
        return p;
    }
};
// Midpoint rule: the Thevenin pressure at the cup is p0+R*U.
// The throat fluid has inertia and loses energy in the constriction.
struct Cup {
    double M{},R{},L{},Z{},h{},u{},p{},p0{},res{},a{},beta{},pc{},ut{};
    bool bypass=false,detailed=false;
    Bowl bowl;
    double maxWake=.125;
    double roughness{},size{},aperture{};
    void set(const Body &b,double z){
        detailed=b.profileCup;
        bypass=b.cup<=0;
        if(bypass){Z=z;return;}
        double A=area(b.throat);
        aperture=A;size=2.*b.throat;
        if(detailed)bowl.set(b);
        maxWake=detailed?.25*b.separation:.125;
        h=bulk*dt/(2*b.cup);
        M=2*rate*rho*b.neck/A;
        R=b.loss*(.00015*b.neck/(A*sq(b.throat))+.011*rho*c/A);
        L=.5*rho*.5/sq(A);
        Z=z;
    }
    void prepare(double back){
        if(bypass){p0=2*back;res=Z;return;}
        if(detailed){
            bowl.prepare(back,Z,roughness);
            p0=bowl.state[0].base;res=bowl.state[0].res;
            return;
        }
        beta=1/(M+R+Z+L*fabs(ut));
        // Fluctuations of the separated flow are internal to the load.
        a=(M*u-2*back+roughness)*beta;
        res=h/(1+h*beta);
        p0=(p-h*a)/(1+h*beta);
    }
    double tick(double q){
        pc=p0+res*q;
        if(bypass)return ut=q;
        if(detailed){
            double shank=bowl.advance(q);
            ut=bowl.state[Bowl::arc].u;
            p=bowl.state[0].P;u=bowl.state[Bowl::arc].U;
            return shank;
        }
        ut=a+beta*pc;
        p=2*pc-p;
        u=2*ut-u;
        return ut;
    }
};
} // namespace sotto

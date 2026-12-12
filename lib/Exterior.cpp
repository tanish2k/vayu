// The background worker, compiled separately from the audio processor.
// Lossless axisymmetric wave equation for the last part of a flaring bore
// and the exterior. Triangular P1 elements, row-sum lumped mass. A plane
// incident wave drives the inlet. Outgoing partial waves leave the sphere.
// Pressure is the centered time derivative of the discrete potential. Its
// time unit is a numerical step. Velocity uses units of pressure / (rho c).
#include <math.h>
#include <stdint.h>
#ifdef __wasm__
#define API(x) extern "C" __attribute__((visibility("default"),export_name(#x)))
#else
#define API(x) extern "C"
#endif

namespace {
constexpr double pi=3.141592653589793,c=346.2;
constexpr int nodes=56000,shell=800,orders=80,links=18;
struct Vertex {double z,r;};
struct Row {
    double mass,diagonal;
    double w[links];
    int index[links],count;
    bool edge(int j,double v){
        for(int i=0;i<count;i++){
            if(index[i]==j){w[i]+=v;return true;}
        }
        if(count==links)return false;
        index[count]=j;w[count++]=v;
        return true;
    }
};
struct Triplet {int v[3];};
Vertex pts[nodes];
Triplet t[2*nodes];
Row cells[nodes];
double mass[nodes],potential[nodes],speed[nodes],work[nodes];
int nverts,ntri;
double step; // propagation distance in one numerical step
double energyIn,energyOut,energyRadiated;

struct Port {
    int start,count;
    double weight[shell],move[shell],gain;
    void set(int first,int number){
        start=first;count=number;
        const double r=pts[first+number-1].r;
        for(int i=0;i<number;i++)weight[i]=0.;
        for(int i=1;i<number;i++){
            const double x=pts[first+i-1].r,y=pts[first+i].r;
            weight[i-1]+=(y-x)*(2*x+y)/(3.*r*r);
            weight[i]+=(y-x)*(x+2*y)/(3.*r*r);
        }
        double z=0.;
        for(int i=0;i<count;i++){
            move[i]=step*pi*r*r*weight[i]/mass[first+i];
            z+=move[i]*weight[i];
        }
        gain=1./(1.+.5*z);
    }
    double sample()const{
        double p=0.;
        for(int i=0;i<count;i++)p+=weight[i]*(speed[start+i]+.5*work[start+i]);
        return p;
    }
    // Continuity of volume flow couples one plane wave with the entire disk.
    double drive(double a)const{
        double u=gain*(2.*a-sample());
        for(int i=0;i<count;i++)work[start+i]+=move[i]*u;
        energyIn+=a*a;energyOut+=(a-u)*(a-u);
        return a-u;
    }
};
Port source,aperture;

// The driving point admittance of a spherical wave of order n is
// (n+1)/s + y_n, with y_0 = 1 and y_n = 1 / ((2n-1)/s + y_{n-1}).
// s = j k R. Use trapezoidal integration at the pressure port. Copy the
// wave reaching the terminating resistance for the far field.
struct Ladder {
    double adm[orders],state[orders],b[orders];
    double massTerm,g,prev,offset;
    void set(int n,double factor){
        massTerm=(n+1)*factor;
        adm[0]=1.;
        for(int j=1;j<=n;j++)adm[j]=1./(adm[j-1]+(2*j-1)*factor);
        g=massTerm+adm[n];prev=0.;
        for(int j=0;j<=n;j++)state[j]=0.;
    }
    double base(int n){
        b[0]=0.;
        for(int j=1;j<=n;j++)b[j]=-adm[j]*(state[j]+b[j-1]);
        offset=prev+b[n];
        return offset;
    }
    double scatter(int n,double flux,double factor){
        double p=(flux-offset)/g;
        prev+=2.*massTerm*p;
        for(int j=n;j>0;j--){
            p=adm[j]*p+b[j];
            state[j]+=2.*factor*(2*j-1)*p;
        }
        return p;
    }
};
struct Exterior {
    int first,count,L;
    double R,area,factor;
    double basis[orders][shell],inverseMass[shell];
    double cholesky[orders][orders],diag[orders];
    double rhs[orders],flux[orders],far[orders];
    Ladder bank[orders];
    void legendre(double x,int j,double weight){
        double last=0.,p=1.;
        for(int n=0;n<L;n++){
            basis[n][j]+=p*weight;
            double next=((2*n+1)*x*p-n*last)/(n+1);
            last=p;p=next;
        }
    }
    // Linear boundary shape functions projected onto normalized Legendre
    // polynomials. Continue pressure across the small pole at the back.
    void set(int start,int length,int modes,double radius){
        first=start;count=length;R=radius;L=modes;
        factor=.5*step/R;
        area=4.*pi*R*R;
        for(int j=0;j<L;j++)for(int i=0;i<count;i++)basis[j][i]=0.;
        static constexpr double roots[]={.1127016653792583,.5,.8872983346207417};
        static constexpr double weights[]={5./18.,4./9.,5./18.};
        double prev=0.;
        for(int i=0;i<count;i++){
            double angle=i+1==count?pi:atan2(pts[first+i+1].r,pts[first+i+1].z);
            for(int k=0;k<3;k++){
                double theta=prev+roots[k]*(angle-prev);
                double w=.5*(angle-prev)*weights[k]*sin(theta);
                legendre(cos(theta),i,w*(1.-roots[k]));
                legendre(cos(theta),i+1==count?i:i+1,w*roots[k]);
            }
            prev=angle;
            inverseMass[i]=step*area/mass[first+i];
        }
        for(int j=0;j<L;j++){
            bank[j].set(j,factor);
            for(int i=0;i<count;i++)basis[j][i]*=sqrt(2*j+1.);
        }
        // Solve once for the low-rank loading of the boundary nodes.
        for(int i=0;i<L;i++)for(int j=0;j<=i;j++){
            double a=0.;
            for(int k=0;k<count;k++)a+=basis[i][k]*inverseMass[k]*basis[j][k];
            a*=.5;
            for(int k=0;k<j;k++)a-=cholesky[i][k]*cholesky[j][k];
            if(i==j)diag[i]=1./sqrt(a+1./bank[i].g);
            else cholesky[i][j]=a*diag[j];
        }
    }

    void apply(){
        double predicted[shell],flow[shell]{};
        for(int k=0;k<count;k++)predicted[k]=speed[first+k]+.5*work[first+k];
        for(int i=0;i<L;i++){
            double a=bank[i].base(i)/bank[i].g;
            for(int k=0;k<count;k++)a+=basis[i][k]*predicted[k];
            for(int j=0;j<i;j++)a-=cholesky[i][j]*rhs[j];
            rhs[i]=a*diag[i];
        }
        double power=0.;
        for(int i=L-1;i>=0;i--){
            double a=rhs[i];
            for(int j=i+1;j<L;j++)a-=cholesky[j][i]*flux[j];
            flux[i]=a*diag[i];
            double radiated=bank[i].scatter(i,flux[i],factor);
            power+=radiated*radiated;
            far[i]=radiated*R*sqrt(2*i+1.);
            for(int k=0;k<count;k++)flow[k]+=basis[i][k]*flux[i];
        }
        energyRadiated+=power*area;
        for(int k=0;k<count;k++)work[first+k]-=inverseMass[k]*flow[k];
    }
};
Exterior sphere;
constexpr int maxSteps=48000;
constexpr int pins=12;
// Boundary reaction from the triangles on the instrument side of the disk.
Row lip[shell];
int rimSize;
int probes[pins];
#ifdef SOTTO_FLUX
#include "Sections.inc"
#include "Redistribute.inc"
constexpr int width=orders+3+2*pins;
#else
constexpr int width=orders+3+pins;
#endif
double result[maxSteps][width];
double properties[14];
void advance(double incident,double *out){
    for(int j=0;j<nverts;j++){
        const Row &r=cells[j];
        double x=potential[j]*r.diagonal;
        for(int i=0;i<r.count;i++)x+=r.w[i]*potential[r.index[i]];
        work[j]=x;
    }
#ifdef SOTTO_FLUX
    if(redistribution.alpha)redistribution.apply();
#endif
    const double reflected=source.drive(incident);
    *out++=reflected;
    sphere.apply();
    *out++=aperture.sample();
    double force=0.;
    for(int i=0;i<rimSize;i++){
        auto &r=lip[i];
        force-=r.mass*work[i]/step;
        for(int j=0;j<r.count;j++)force+=step*r.w[j]*(potential[r.index[j]]-potential[i]);
    }
    *out++=force/(1.176*c);
    for(int n=0;n<sphere.L;n++)*out++=sphere.far[n];
#ifdef SOTTO_FLUX
    if(redistribution.locate){
        redistribution.read(out);
        out+=pins;
    }else
#endif
    for(int j=0;j<pins;j++)*out++=speed[probes[j]]+.5*work[probes[j]];
#ifdef SOTTO_FLUX
    const double inletR=pts[source.start+source.count-1].r;
    const double flow=pi*inletR*inletR*(incident-reflected);
    sections.measure(force,flow,out);
#endif
#ifdef SOTTO_SURVEY
    survey(nverts,speed,work,potential,step);
#endif
    for(int j=0;j<nverts;j++){
        speed[j]+=work[j];
        potential[j]+=speed[j];
    }
}
int matrices(double maxDistance,int minimum){
    for(int j=0;j<nverts;j++){
        cells[j].count=0;cells[j].diagonal=0.;
        mass[j]=speed[j]=potential[j]=0.;
    }
    for(int i=0;i<rimSize;i++)lip[i]=Row{};
    for(int l=0;l<ntri;l++){
        const auto &idx=t[l].v;
        const auto &v0=pts[idx[0]],&v1=pts[idx[1]],&v2=pts[idx[2]];
        double A=.5*((v1.z-v0.z)*(v2.r-v0.r)-(v1.r-v0.r)*(v2.z-v0.z));
        if(A<=0)return -1;
        double sum=v0.r+v1.r+v2.r;
        double measure=pi*sum/(6.*A);
        double z[3]={v1.z-v2.z,v2.z-v0.z,v0.z-v1.z};
        double y[3]={v1.r-v2.r,v2.r-v0.r,v0.r-v1.r};
        for(int i=0;i<3;i++){
            Row &row=cells[idx[i]];
            const bool interior=idx[i]<rimSize&&v0.z<=0&&v1.z<=0&&v2.z<=0;
            const double m=pi*A*(sum+pts[idx[i]].r)/6.;
            mass[idx[i]]+=m;
            if(interior)lip[idx[i]].mass+=m;
            for(int j=0;j<3;j++)if(i!=j){
                const double s=-measure*(z[i]*z[j]+y[i]*y[j]);
                if(!row.edge(idx[j],s))return -2;
#ifdef SOTTO_FLUX
                redistribution.edge(row,idx[i],idx[j],A,sum);
#endif
                if(interior&&!lip[idx[i]].edge(idx[j],s))return -2;
                row.diagonal-=s;
            }
        }
    }
    // Gershgorin bound for the largest eigenvalue of inv(M) K.
    double bound=0.;
    int worst=0;
    for(int i=0;i<nverts;i++){
        const Row &r=cells[i];
        double s=-r.diagonal;
        for(int j=0;j<r.count;j++)s+=fabs(r.w[j]);
        if(mass[i]<=0)return -3;
        if(s/mass[i]>bound){bound=s/mass[i];worst=i;}
    }
#ifdef SOTTO_FLUX
    if(redistribution.alpha){
        redistribution.normalize();
        bound*=1.+redistribution.alpha;
    }
#endif
    int oversample=int(ceil(maxDistance*sqrt(bound)/1.94));
    if(oversample<minimum)oversample=minimum;
    properties[10]=worst;
    properties[11]=bound;
    step=maxDistance/oversample;
    for(int i=0;i<nverts;i++){
        Row &r=cells[i];
        const double v=step*step/mass[i];
        r.diagonal*=v;
        for(int j=0;j<r.count;j++)r.w[j]*=v;
    }
    return oversample;
}
}
#ifdef SOTTO_FLUX
API(precision) void precision(double w,int locate){
    redistribution.alpha=(w>0.&&w<=1.)?w:0.;
    redistribution.locate=locate!=0;
}
#endif
API(sensors) int *sensors(){return probes;}
API(coords) Vertex *coords(){return pts;}
API(triangles) Triplet *triangles(){return t;}
API(info) double *info(){return properties;}
API(waves) double *waves(){return result[0];}
API(solve) int solve(int n,int m,int inlet,int length,int rim,int ring,int count,
                     int L,double R,int ticks,int minimum){
    if(n<=0||n>nodes||m<=0||m>2*nodes||length>shell||rim>shell||count>shell||L<1||L>orders)return -4;
    if(inlet<0||ring<0||inlet+length>n||ring+count>n||rim>n||ticks<1)return -5;
    nverts=n;ntri=m;rimSize=rim;
#ifdef SOTTO_FLUX
    redistribution.init(inlet,length,ring,count);
#endif
    int factor=matrices(c/96000.,minimum);
    if(factor<0)return factor;
    if(factor*ticks>maxSteps)return -6;
    source.set(inlet,length);
    aperture.set(0,rim);
    sphere.set(ring,count,L,R);
    energyIn=energyOut=energyRadiated=0.;
#ifdef SOTTO_FLUX
    properties[7]=0.;
    sections.setup(ring);
#endif
    for(int i=0;i<factor*ticks;i++)advance(i==0?1.:0.,result[i]);
    double r=pts[inlet+length-1].r;
    properties[0]=energyIn;properties[1]=energyOut;
    properties[2]=energyRadiated/(pi*r*r);
    properties[3]=width;properties[4]=step;
#ifdef SOTTO_FLUX
    properties[5]=sqrt(sections.error/sections.scale);
    properties[6]=sections.largest;
    for(int k=0;k<Sections::slabs;k++){
        double v=0.;
        for(int j=0;j<sections.inside;j++)v+=sections.mass[k][j];
        properties[7]+=v;
    }
#endif
    return factor;
}

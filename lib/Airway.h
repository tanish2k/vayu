#pragma once
#include "Pipe.h"
namespace sotto {
#include "MouthPort.h"
// Distributed acoustic load upstream of the lip or reed. SI throughout.
// Follow the air from the smaller bronchi to the player's teeth.
// Each finite volume stores gas compression and radial motion of soft tissue.
// A series inertance on each interface stores the axial momentum.
// A slightly damped midpoint rule keeps long runs free of Nyquist modes.
struct Airway {
    static constexpr double theta=.504;
    static constexpr double d=dt*theta,inv=1./theta;
    static constexpr int lower=24, oral=28, N=lower+oral;
    struct WallDrive {
        // Voluntary change in cavity volume, not the passive wall motion W.
        // A cubic cardinal spline spreads each 1 ms volume increment over
        // four intervals. Its translates sum to one for every substep phase,
        // so the total displaced volume is exact even for a single command.
        double volume{},history[3]{},flow{},d1{},d2{},d3{};
        void set(double next,double shift){
            // Also transport the compressed gas and wall displacement
            // already present when area or axial length changes.
            const double x0=volume>0.?1000.*(next-volume+shift):0.;
            const double x1=history[0],x2=history[1],x3=history[2];
            volume=next;history[2]=x2;history[1]=x1;history[0]=x0;
            constexpr double h=dt*1000.;
            double a=(x1+4.*x2+x3)/6.,b=.5*(x1-x3)*h;
            double c=.5*(x1-2.*x2+x3)*h*h;
            double d=(x0-3.*x1+3.*x2-x3)*h*h*h/6.;
            flow=a+.5*b+.25*c+.125*d;
            d1=b+2.*c+3.25*d;d2=2.*c+9.*d;d3=6.*d;
        }
        double tick(){
            double q=flow;flow+=d1;d1+=d2;d2+=d3;return q;
        }
    } motion[oral];
    // Positive-real approximations of the viscous series impedance and
    // thermal shunt admittance. All rates are shared across cross sections.
    struct Boundary {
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
    struct Cell {
        Boundary layer;
        double P{},U{},W{},D{}; // pressure, flow through inlet, wall speed, dilation
        double mass{},conduct{},loss{},quadratic{};
        double spring{},body{},surface{},yield{};
        double p0{},res{},q0{},admit{},w0{},p{},q{},areaMM{};
        double fraction{},drive{},acceleration{};
        void set(double areaMM2,double dx,double multiplicity,double massBefore,
                 double wall,double damping,double branch,double linear,double extra){
            const double S=areaMM2*1.e-6;
            areaMM=areaMM2;
            const double volume=S*dx;
            conduct=volume/(bulk*d);
            // The other half of this slug is in the next interface.
            mass=(massBefore+.5*rho*dx/S+extra)/d;
            surface=2*sqrt(pi*S*multiplicity)*dx;
            // Units of the tissue coefficients are per square metre.
            spring=branch?3.35e6:1.27e6;
            body=wall/d;
            yield=1./(body+damping+d*spring);
            // Steady laminar drag is separate from the unsteady losses.
            const double drag=8*pi*1.85e-5*dx*multiplicity/sq(S);
            layer.set(sqrt(pi*multiplicity/S),rho*dx/S,volume/bulk,mass,conduct);
            loss=drag+linear;
            quadratic=0.;drive=0.;
        }
        // Thevenin reduction, advancing one branch towards the lips.
        void reduce(double head,double z,double expansion=0.){
            double r=loss+layer.series+quadratic*fabs(q);
            double history=0.;
            layer.history(head,history);
            admit=1./(z+mass+r);
            q0=admit*(head+drive+mass*U);
            w0=yield*(body*W-spring*D);
            res=1./(conduct+admit+surface*yield+layer.shunt);
            p0=res*(conduct*P+q0+history-surface*w0-expansion);
        }
        // Continuity, from the end of the mouth back to the lungs.
        double solve(double u){
            p=p0-res*u;
            q=q0-admit*p;
            layer.update(q,p);
            const double w=w0+yield*p;
            P+=inv*(p-P);U+=inv*(q-U);
            acceleration=(w-W)/d;
            D+=dt*w;W+=inv*(w-W);
            return q;
        }
    };
#include "Nasal.inc"
    Cell node[N];
    double p0{},res{},mouth{},inlet{},pastTongue{},rearP{};
    double terminal{},glottisArea{},oralVolume{},tissue{},outArea{};
    int dorsum=0,tip=0;
    double dorsalArea{};
    MouthPort vent;
    JetNoise glottal,tongual,incisors;
    double noise{},noiseG{},noiseT{},lift{},relax{};
    double trachealR=115000.;
    double cheek{},throat{};
    // The first ten generations of Weibel A with identical daughters in
    // parallel. Split long sections to keep axial dispersion small.
    void set(double cc,double tongue,double seal,double glottisMM,
             double lengthMM,double forward,double wallScale){
        constexpr double radiusMM[]={9.,6.10,4.15,2.80,2.25,1.75,1.40,1.15,.93,.77};
        constexpr double lengths[]={120.,47.6,19.,7.6,12.7,10.7,9.,7.6,6.4,5.4};
        constexpr int count[]={10,4,2,1,2,1,1,1,1,1};
        double previous=0.;
        int j=0;
        for(int g=9;g>=0;g--){
            const double ducts=1<<g,S=area(radiusMM[g])*ducts;
            const double dx=lengths[g]*.001/count[g];
            for(int k=0;k<count[g];k++){
                node[j++].set(S,dx,ducts,previous,25.,21300.,1.,0.,0.);
                previous=.5*rho*dx/(S*1.e-6);
            }
        }
        // Cross sections in mm², indexed at fractions of the distance FROM
        // the lips. Idealized profiles informed by Kaburagi et al. (2013).
        // The posterior chamber expands when the anterior tongue rises.
        constexpr double low[]={225,515,436,317,196,141,127,151,231,329,418,449,428,273,154};
        constexpr double mid[]={196,348,306,245,161,103,82,113,183,246,285,275,260,234,142};
        constexpr double high[]={111,164,131,94,46,31,59,115,254,356,473,581,545,330,164};
        double section[oral]{};
        double dx=.001*lengthMM/oral;
        double sum=0.,small=1.e9,total=0.;
        tissue=wallScale;
        for(int i=0;i<oral;i++){
            const double r=(i+.5)/oral;
            const double x=limit((r+(.32*forward-.16)*4.*r*(1.-r))*14,0.,13.999);
            int k=(int)x;
            auto sample=[&](const double *q){return mix(q[k],q[k+1],x-k);};
            double v=tongue<.5?mix(sample(low),sample(mid),2.*tongue)
                                :mix(sample(mid),sample(high),2.*tongue-1.);
            if(x>2.4&&x<7.35&&v<small){dorsum=N-1-i;small=v;}
            // Distribute constriction loss over the palate. Assigning it
            // to just the narrowest cell made the sound click when the
            // point of minimum area crossed an interface.
            double weight=smooth((x-1.)*.465)*smooth((9.-x)*.636)/sq(sq(v));
            node[N-1-i].fraction=weight;
            total+=weight;
            section[i]=v;sum+=v*(i==0||i==oral-1?.52:1.036923076923);
        }
        tip=N-1-2;
        oralVolume=0.;dorsalArea=0.;
        for(int i=oral-1;i>=0;i--){
            const int k=N-1-i;
            double S=section[i]*cc/(sum*dx);
            node[k].fraction/=total;
            dorsalArea+=S*node[k].fraction;
            if(k==tip||k==tip-1)S=fmax(.92,S*seal);
            else if(k==tip+1||k==tip-2)S*=.5+.5*seal;
            double h=dx*(i==0||i==oral-1?.52:1.036923076923);
            oralVolume+=S*h;

            double extra=0.,linear=0.;
            if(k==lower){
                glottisArea=glottisMM*1.e-6;
                // Air in a short glottis and the spreading flow on both ends.
                extra=rho*(.0012+1.61*sqrt(glottisArea/pi))/glottisArea;
                linear=.026*rho*c/glottisArea;
            }
            auto &cell=node[k];
            double c0=cell.conduct,s0=cell.surface,thermal=cell.layer.gas();
            cell.set(S,h,1.,previous,16.*wallScale,13800.*sqrt(wallScale),0.,linear,extra);
            double shift=(cell.conduct-c0)*d*cell.P+(cell.surface-s0)*cell.D
                         +(cell.layer.gas()-thermal);
            motion[k-lower].set(S*h*1.e-6,shift);
            previous=.5*rho*h/(S*1.e-6);
        }
        node[lower].quadratic=.59*rho/sq(glottisArea);
        const double drop=.44*rho/sq(dorsalArea*1.e-6);
        for(int i=lower+1;i<N;i++)node[i].quadratic=drop*node[i].fraction;
        node[tip].quadratic+=.47*rho/sq(node[tip].areaMM*1.e-6)*(1.-seal);
        outArea=node[N-1].areaMM;
    }
    void aspiration(double opening,double inhale,double leak,double amount,double nasal=0.,double palate=0.){
        // Separately controlled opening, normalized by the motor command.
        lift=smooth(inhale/.39);
        relax=smooth(inhale/.19);
        double seal=1.-relax*(1.-smooth((nasal-.73)/.27));
        vent.set(leak*(1.-lift),opening*(1.-nasal)*(.51*lift+.49*inhale),seal,amount);
        nose.set(mix(palate,180.,nasal*lift),amount);
        noise=amount;
    }
    void excite(double lip,double glottis,double tongue,double teeth){
        double a=glottisArea;
        double b=dorsalArea*1.e-6;
        noiseG=glottal.tick(node[lower].q/a,sqrt(a)*.754,glottis,noise*.083,.39);
        double u=0.;
        for(int i=lower+1;i<N;i++)u+=node[i].fraction*node[i].q;
        noiseT=tongual.tick(u/b,sqrt(b)*.619,tongue,noise*.093,.56);
        node[lower].drive=noiseG;
        for(int i=lower+1;i<N;i++)node[i].drive=noiseT*node[i].fraction;
        // A downstream dipole at the teeth as the inflowing streams hit
        // the inner surface of the incisors. Distinct from the rim source.
        double diam=.000227+.852*sqrt(vent.a/pi);
        node[N-2].drive=incisors.tick(fmin(0.,vent.v),diam,teeth,noise*.048*lift,.361);
        cornerInput=lip;
    }
    double cornerInput{},nasalL{},nasalR{},nasalV{};
    // Terminal reservoir has a small acoustic compliance in parallel with
    // the DC resistance. Muscular pressure acts behind it.
    static constexpr double capacity=.00050/bulk;
    void prepare(double lungs){
        if(nose.active)nose.prepare(nasalL,nasalR,nasalV);
        double q=capacity/d;
        res=1./(q+1./trachealR);
        p0=lungs+terminal*q*res;
        for(int i=0;i<lower;i++){
            auto &cell=node[i];
            cell.reduce(p0,res);
            p0=cell.p0;res=cell.res;
        }
        for(int i=lower;i<N;i++){
            auto &cell=node[i];
            cell.reduce(p0,res,motion[i-lower].tick());
            if(i==Nose::tap&&nose.active)nose.attach(cell);
            p0=cell.p0;res=cell.res;
        }
        vent.reduce(p0,res,cornerInput);
    }
    void tick(double flow){
        flow=vent.deliver(flow);
        double face=0.,neck=0.;
        for(int i=N-1;i>=lower+oral/2;i--){
            auto &x=node[i];flow=x.solve(flow);
            face+=x.surface*x.acceleration;
        }
        for(int i=lower+oral/2-1;i>=lower;i--){
            auto &x=node[i];
            if(i==Nose::tap&&nose.active)nose.tick(x.p0-x.res*flow);
            flow=x.solve(flow);
            neck+=x.surface*x.acceleration;
        }
        for(int i=lower-1;i>=0;i--)flow=node[i].solve(flow);
        // Acoustic volume acceleration driven by local pressure. Exclude
        // changes in inner area commanded by the player's tongue and jaw.
        cheek=face*rho/(4.*pi);throat=neck*rho/(4.*pi);
        double p=(capacity/d*terminal-flow)/(capacity/d+1./trachealR);
        terminal+=inv*(p-terminal);
        inlet=flow;
        pastTongue=node[dorsum].q;
        rearP=node[lower].p;
        mouth=node[N-1].p;
    }
};
} // namespace sotto

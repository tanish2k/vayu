#pragma once
#include "Pipe.h"
#include "Airway.h"
namespace sotto {
struct Tract {
    Airway air;
    bool distributed=false;
    // Rear pharynx and oral cavity. Two compliances with lossy airways.
    double rear{},front{},ug{},ut{},inlet{},pastTongue{},rearP{},mouth{};
    double p0{},res{},g{},g0{},r{},r0{},t{},t0{};
    double h1{},h2{},mg{},mt{},rg{},rt{},kg{},kt{};
    void set(double cc,double tongue,double valve,double area=85){
        h1=dt*bulk/(2*50e-6);
        h2=dt*bulk/(2*cc*1e-6);
        double throat=area*1.e-6;
        double constriction=(220-184*tongue)*1e-6*valve+.5e-6;
        mg=2*rate*rho*.055/throat;
        mt=2*rate*rho*.048/constriction;
        rg=5e5;rt=1e5+.045*rho*c/constriction;
        kg=.5*rho/sq(throat);kt=.5*rho/sq(constriction);
    }
    void prepare(double lungs){
        if(distributed){air.prepare(lungs);p0=air.p0;res=air.res;return;}
        g=1/(mg+rg+kg*fabs(inlet));
        g0=(lungs+mg*ug)*g;
        r=h1/(1+h1*g);
        r0=(rear+h1*g0)/(1+h1*g);
        t=1/(r+mt+rt+kt*fabs(pastTongue));
        t0=(r0+mt*ut)*t;
        res=h2/(1+h2*t);
        p0=(front+h2*t0)/(1+h2*t);
    }
    void tick(double q){
        if(distributed){
            air.tick(q);mouth=air.mouth;rearP=air.rearP;inlet=air.inlet;pastTongue=air.pastTongue;
            return;
        }
        mouth=p0-res*q;
        pastTongue=t0-t*mouth;
        rearP=r0-r*pastTongue;
        inlet=g0-g*rearP;
        rear=2*rearP-rear; front=2*mouth-front;
        ug=2*inlet-ug;ut=2*pastTongue-ut;
    }
};
struct Embouchure {
    double hz=225,relax=.06,lean=1.0,width=7.,thick=2.,quality=3.,weight=1.;
    double symmetry=.10,depth=4.;
    double arch=0,stretch=1,pivot=1,contact=1;
    int source=0;
    bool tissue=false;
    double axialMass=2.4,roll=.885,wet=.41,recruit=1.3,channelArea=1.,contraction=.91;
    double freeSpan=25.,facing=1.2558,adhesion=.57;
    bool flexion=true;
    double caneK=11.5,caneArea=157.,vena=.76,jaw=.4,tip=0;
};
struct Lip {
    // Tip coordinates in metres. Lower lip uses a reflected local vertical axis.
    double x=.001,y=.00003,vx{},vy{};
    double step(double pressure,double channel,const Embouchure &e,double asym,double contact){
        double b=e.width*.001;
        double l=e.depth*.001-y;
        double f=e.hz*asym;
        double omega=2*pi*f;
        double inv=2*b*(4*pi*pi*f)/(1.5*e.weight);
        double k=sq(omega);
        double drag=omega/e.quality;
        double collision=limit(-contact*25000,0,1);
        double ax=inv*l*pressure-k*(x-e.lean*.001);
        double ay=inv*(x*pressure+e.thick*.001*channel)-k*(sq(e.stretch)*(y-e.relax*.0005)+3.*e.contact*(contact<0?contact:0.));
        vx=(vx+dt*ax)/(1+dt*(drag+.1*collision*omega));
        vy=(vy+dt*ay)/(1+dt*(e.stretch*drag+1.75*collision*omega*sqrt(e.contact)));
        // End stops outside the normal motion range.
        vx=limit(vx,-12.,12.);vy=limit(vy,-12.,12.);
        x=limit(x+dt*vx,-.0035,.0065);
        y=limit(y+dt*vy,-.002,.0035);
        return .5*b*(x*vy+l*vx)*e.pivot;
    }
};
struct Generator {
    Lip top,bottom;
    double gap{},jet{},sweep{},flow{},slit{},channel{},speed{},drop{};
    double noiseForce{};
#include "Cane.inc"
#include "Membrane.inc"
    double tick(const Embouchure &e,const Tract &tr,const Cup &cu){
        if(e.source==1)return singleReed(e,tr,cu);
        if(e.tissue)return coupled(e,tr,cu);
        double lastgap=top.y+bottom.y;
        sweep=top.step(drop,channel,e,1-e.symmetry*.4,lastgap)
              +bottom.step(drop,channel,e,1+e.symmetry*.6,lastgap);
        gap=top.y+bottom.y;
        slit=e.width*.001*limit(gap,0.,.005);
        // Integral of a parabolic gap profile, clipped by the mouth corners.
        if(e.arch>0&&slit>0){
            double sag=e.arch*.001;
            slit*=gap<sag?(2./3.)*sqrt(gap/sag):1-sag/(3*gap);
        }
        double upstream=tr.p0-cu.p0;
        double impedance=tr.res+cu.res;
        double h=e.thick*.001;
        // Unsteady Bernoulli with vena pressure recovery, viscous slit loss,
        // and momentum from the preceding time step. Use the stable quadratic root.
        double ratio=slit/.00023;
        double recovery=rho*ratio*(1-ratio);
        double k=rho*.5-recovery;
        double acc=rho*h*rate;
        double drive=upstream-sweep*impedance+noiseForce;
        if(slit>1.e-10){
            double lin=acc+impedance*slit+12*1.84e-5*h/(sq(gap)+1.e-12);
            double rhs=drive+acc*jet/slit;
            speed=2*rhs/(lin+sqrt(lin*lin+4*k*fabs(rhs)));
        }else speed=0;
        jet=speed*slit;
        flow=jet+sweep;
        drop=upstream-impedance*flow;
        channel=cu.p0+cu.res*flow-recovery*fabs(speed)*speed;
        return flow;
    }
};
struct Solver {
    Tract tract;
    Generator lips;
    Cup cup;
    Pipe pipe;
    void set(const Body &body){
        pipe.set(body);
        cup.set(body,pipe.inletZ);
    }
    double tick(double air,const Embouchure &e){
        tract.prepare(air);
        cup.prepare(pipe.input());
        double q=lips.tick(e,tract,cup);
        tract.tick(e.source==0&&e.tissue?lips.mouthFlow:q);
        return pipe.send(cup.tick(q));
    }
};
} // namespace sotto

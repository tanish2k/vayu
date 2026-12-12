#ifdef SOTTO_DRILLED
#include "Drilling.inc"
#ifndef COMPARE_SINGLE
#define SOTTO_WINDOWS
#ifndef COMPARE_CYLINDERS
#define SOTTO_CONTOURS
#include "Cavity.h"
#endif
#endif
// Each 4.84 mm ferrule has a transit time between one and two samples.
// Use a one-sample delay followed by a first-order Thiran allpass.
// With unit loss its gain is exactly one, even at Nyquist. Loss acts
// in both directions, like a short piece of the main bore.
struct Ferrule {
    struct Travel {
        Loss wall;
        double memory{},incident{};
        void push(double x,double k){
            double v=wall.process(x);
            incident=k*v+memory;
            memory=v-k*incident;
        }
    } forward,back;
    double k{};
    void set(int index,double bore,double loss){
        double d=Drilling::link[index]*rate/c;
        k=(2.-d)/d;
        forward.wall.set(Drilling::link[index],bore,loss);
        back.wall.set(Drilling::link[index],bore,loss);
    }
    void push(double a,double b){forward.push(a,k);back.push(b,k);}
};
#endif
// Two opposed three-way junctions around the actual short and bypass tubes.
// Use power-normalized variables. All paths have the bore's characteristic Z.
// A port adds a lossy slug of air where the two holes only partly overlap.
struct Port {
    double stored{},flow{},admit{},freeFlow{},root{},incident{},absorb{},drop{};
    void prepare(double incoming,double M,double inv,double friction){
        incident=incoming;
        if(inv>1998.){
            root=stored=admit=freeFlow=drop=0.;absorb=.952;return;
        }
        root=sqrt(M);
        const double r=friction+sq(inv)*(.00023+.48*fabs(flow)/bulk);
        admit=1./(1.+M+r);
        freeFlow=admit*(root*stored-2.*incident);
        absorb=1.-.048*smooth(inv*.047);
        drop=r;
    }
    double reflect(double pressure){
        // Each storage state has energy stored^2/4 in wave energy units.
        // Time variation of the aperture therefore cannot add energy.
        flow=pressure*admit+freeFlow;
        stored=(2.*root*flow-stored)*fmin(.99965,root*3.);
#ifdef SOTTO_WINDOWS
        // The new ducts include wall loss on both travelling waves.
        // Keep mass continuous at the aperture, including total closure.
        // Pressure can persist in the sealed volume of a slide.
        return incident+flow;
#else
        return absorb*(incident+flow);
#endif
    }
};
struct ValveEnd {
    Port through,loop;
    double r{},base{},pressure{};
    void prepare(double a,double b,double ma,double mb,double ia,double ib,double coating){
        through.prepare(a,ma,ia,coating*ia);
        loop.prepare(b,mb,ib,coating*ib);
        double norm=1./(1.+through.admit+loop.admit);
        r=2.*norm-1.;
        base=-norm*(through.freeFlow+loop.freeFlow);
    }
    double result(double incoming)const{return base+r*incoming;}
#ifdef SOTTO_WINDOWS
    void finish(double input,Delay<16> &shortTube,Delay<16> &longTube){
#else
    void finish(double input,Delay<16> &shortTube,Delay<512> &longTube){
#endif
        pressure=input+result(input);
        shortTube.write(through.reflect(pressure));
        longTube.write(loop.reflect(pressure));
    }
    static double join(const ValveEnd &a,const ValveEnd &b){
        // Pressure leaving B and incident on A. Two adjacent pistons have
        // a common cross-section. Solve their immediate reflections exactly.
        return (b.base+b.r*a.base)/(1.-a.r*b.r);
    }
};
#ifdef SOTTO_WINDOWS
// Each drilled leg is bounded by two separate restrictions. At the
// common face it meets the other piston route. At the opposite face it
// connects only to its own slide. Define positive through-flow here as
// motion FROM the slide INTO the piston, for either leg.
struct DrilledLeg {
    Delay<16> outward,inward;
    Loss fromValve,fromSlide;
    Port window;
    double samples{},pressure{};
#ifdef SOTTO_CONTOURS
    Cavity shape;
    bool returning{};
#endif
    void set(double length,double bore,double loss){
       samples=rate*length/c;
       fromValve.set(length,bore,loss);
       fromSlide.set(length,bore,loss);
    }
    double accept(double slide,double M,double inv,double friction){
#ifdef SOTTO_CONTOURS
       window.prepare(fromValve.process(returning?shape.left:shape.right),M,inv,friction);
#else
       window.prepare(fromValve.process(outward.read(samples)),M,inv,friction);
#endif
       // p = 2 incident - flow on the slide side.
       // flow = admit * p + freeFlow on the piston side.
       pressure=(2.*slide-window.freeFlow)/(1.+window.admit);
       inward.write(window.reflect(pressure));
       return pressure-slide;
    }
    double incoming(){
#ifdef SOTTO_CONTOURS
       return fromSlide.process(returning?shape.right:shape.left);
#else
       return fromSlide.process(inward.read(samples));
#endif
    }
};
#endif
struct Valve {
    Delay<16> shortL,shortR;
    Delay<512> longL,longR;
    Loss lp,rp;
    ValveEnd left,right;
    double toLeft{},toRight{},pos{},p1{},len{},lenTarget{},travel{},sleeve{},friction{};
    double speed{},omega{},contact{},stroke{},areaA=1.,areaB{};
#ifdef SOTTO_DRILLED
    Loss forward,back;
    double direct{};
#ifdef SOTTO_WINDOWS
    DrilledLeg start,end;
#ifdef SOTTO_CONTOURS
    Cavity bore;
#endif
    double slide()const{return len-start.samples-end.samples;}
    // A synthetic 25 mm extension can leave only 1.67 samples between
    // the supplementary windows. Keep that leg strictly causal.
    double readSlide(const Delay<512> &wave)const {
        double d=slide();
        return d<2.?mix(wave.tap(1),wave.tap(2),limit(d-1.,0.,1.)):wave.read(d);
    }
#endif
#else
    static constexpr double direct=7.;
#endif
    void set(double ext,double bore,double loss,double h,double spacing,double response,int index){
#ifdef SOTTO_DRILLED
        double drum=Drilling::direct[index];
        direct=drum*rate/c;
#endif
        lenTarget=direct+ext*rate/c;
        if(!len){
            len=lenTarget;
            pos=h;
        }
        p1=h;
        // Centre displacement in diameters. At each limit one port fits the bore.
        travel=spacing;
        stroke=travel*2*bore;
        sleeve=2*(rate/c)*bore*.60;
        omega=(index==1?376.:(index==0?346.:329.))/response;
        friction=.0057*loss;
#ifdef SOTTO_DRILLED
        forward.set(drum,bore,loss);back.set(drum,bore,loss);
#ifdef SOTTO_WINDOWS
#ifdef SOTTO_CONTOURS
        this->bore.set(index*3);
        start.shape.set(index*3+1);end.shape.set(index*3+2);end.returning=true;
#endif
        start.set(Drilling::start[index],bore,loss);
        end.set(Drilling::end[index],bore,loss);
        double run=ext+drum-Drilling::start[index]-Drilling::end[index];
        lp.set(run,bore,loss);rp.set(run,bore,loss);
#else
        lp.set(ext+drum,bore,loss);rp.set(ext+drum,bore,loss);
#endif
#else
        lp.set(ext,bore,loss);rp.set(ext,bore,loss);
#endif
    }
    static double overlap(double x){
        if(x>=1.)return 0.;
        if(x<=0.)return 1.;
        return (2./pi)*(acos(x)-x*sqrt(1.-x*x));
    }
    void move(){
        // Piston inertia, spring and finger damping. Felt pads arrest the
        // stroke. The impact speed is available to the mechanical resonator.
        double force=p1+.038*(smooth((p1-.8)*5.)-smooth((.2-p1)*5.));
        if((pos==1.&&force>=1.)||(pos==0.&&force<=0.))return;
        double w=omega*(force<pos?.885:1.);
        speed=(speed+dt*w*w*(force-pos))/(1.+1.412*dt*w);
        pos+=speed*dt;
        if(pos>=1.){
            if(speed>1.&&contact==0.)contact=speed*stroke;
            pos=1.;speed=0.;
        }else if(pos<=0.){
            if(speed<-1.&&contact==0.)contact=speed*stroke;
            pos=0.;speed=0.;
        }
    }
    void read(){
        len+=.009*(lenTarget-len);
        if(pos!=p1||speed!=0.)move();
        areaA=overlap(travel*pos);
        areaB=overlap(travel*(1.-pos));
        // Excess inertance from a short neck plus a fringe correction.
        double a=1./fmax(.0005,areaA)-1.,b=1./fmax(.0005,areaB)-1.;
        double ma=sleeve*a,mb=sleeve*b;
#ifdef SOTTO_WINDOWS
        // Read all incident waves at the same instant, then scatter.
        // Neither end may see the other end's update for this step.
        double u=start.incoming(),v=end.incoming();
        double x=lp.process(readSlide(longL));
        double y=rp.process(readSlide(longR));
#ifdef SOTTO_CONTOURS
        left.prepare(back.process(bore.left),u,ma,mb,a,b,friction);
        right.prepare(forward.process(bore.right),v,ma,mb,a,b,friction);
#else
        left.prepare(back.process(shortL.read(direct)),u,ma,mb,a,b,friction);
        right.prepare(forward.process(shortR.read(direct)),v,ma,mb,a,b,friction);
#endif
        longR.write(start.accept(x,mb,b,friction*b));
        longL.write(end.accept(y,mb,b,friction*b));
#elif defined(SOTTO_DRILLED)
        left.prepare(back.process(shortL.read(direct)),lp.process(longL.read(len)),ma,mb,a,b,friction);
        right.prepare(forward.process(shortR.read(direct)),rp.process(longR.read(len)),ma,mb,a,b,friction);
#else
        left.prepare(shortL.tap(7),lp.process(longL.read(len)),ma,mb,a,b,friction);
        right.prepare(shortR.tap(7),rp.process(longR.read(len)),ma,mb,a,b,friction);
#endif
    }
    void tick(double fromLeft,double fromRight){
#ifdef SOTTO_WINDOWS
        left.finish(fromLeft,shortR,start.outward);
        right.finish(fromRight,shortL,end.outward);
#ifdef SOTTO_CONTOURS
        bore.tick(shortR.tap(1),shortL.tap(1));
        start.shape.tick(start.outward.tap(1),start.inward.tap(1));
        // The third fitted two-port is oriented from the slide to the
        // common outlet. Its local sample positions count forwards.
        end.shape.tick(end.inward.tap(1),end.outward.tap(1));
#endif
#else
        left.finish(fromLeft,shortR,longR);
        right.finish(fromRight,shortL,longL);
#endif
        toLeft=left.result(fromLeft);toRight=right.result(fromRight);
    }
};

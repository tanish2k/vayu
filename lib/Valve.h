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
        return absorb*(incident+flow);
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
    void finish(double input,Delay<16> &shortTube,Delay<512> &longTube){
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
struct Valve {
    Delay<16> shortL,shortR;
    Delay<512> longL,longR;
    Loss lp,rp;
    ValveEnd left,right;
    double toLeft{},toRight{},pos{},p1{},len{},lenTarget{},travel{},sleeve{},friction{};
    double speed{},omega{},contact{},stroke{},areaA=1.,areaB{};
    static constexpr double direct=7.;
    void set(double ext,double bore,double loss,double h,double spacing,double response,int index){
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
        lp.set(ext,bore,loss);rp.set(ext,bore,loss);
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
        left.prepare(shortL.tap(7),lp.process(longL.read(len)),ma,mb,a,b,friction);
        right.prepare(shortR.tap(7),rp.process(longR.read(len)),ma,mb,a,b,friction);
    }
    void tick(double fromLeft,double fromRight){
        left.finish(fromLeft,shortR,longR);
        right.finish(fromRight,shortL,longL);
        toLeft=left.result(fromLeft);toRight=right.result(fromRight);
    }
};

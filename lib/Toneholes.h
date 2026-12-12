// Included from Pipe.h. Cylindrical bore with transverse tone holes.
// The chamber is a short waveguide of its own. It remains connected even
// with a finger down. Pressures are in Pa. q = Zbore times volume velocity.
struct SidePort {
    Delay<16> outward,inward;
    double chimney{},chimTarget{},loss{},ratio{},coupling{},mass{},momentum{};
    double radiation{},air{},linear{},nonlinear{},lift{},target{},flow{},pressure{};
    double time{},travel{},scale{},gain{};
    double stroke{},motionRate{},hardware{};
    double impact{},velocity{},timing{};
    double configure(double a,Chimney p,double shedding,double lossFactor,bool init){
        // Debut et al. T-junction end corrections. Advance slightly into
        // the adjacent cylinders for the negative series length.
        double r=fmin(p.radius,.94*a),d=r/a,d2=sq(d);
        double ts=r*(.82+d*(-.193+d*(-1.09+d*(1.27-.71*d))));
        double ta=r*(-.37+.087*d)*d2;
        ratio=1./d2;
        mass=2.*rate/c*(ts*ratio-ta*.25);
        coupling=1./(.5+mass+ratio);
        chimTarget=p.height*rate/c;
        // Approximate losses of the chimney itself at 1 kHz.
        loss=exp(-.00235*lossFactor*p.height/r);
        target=p.lift;
        // Positive-real single-pole radiation load expanded about ka=0.
        // The extra energy loss at a sharp edge is quadratic in exit speed.
        radiation=2.*rate*.8216*r/c;
        nonlinear=shedding/bulk;
        linear=.002*lossFactor;
        if(init){chimney=chimTarget;lift=target;}
        return ta;
    }
    void setAction(Chimney p,double speed,double level,int number){
        // The lift control represents the ratio of open area to bore area
        // of this side branch. A circular gap pi*d*h equals it at h=d/4.
        stroke=.5*p.radius;
        timing=.937+.0165*((number*13+7)%9);
        motionRate=.00361*timing/speed;
        hardware=level;
    }
    // The air held in the chimney moves with the approaching pad. Let most
    // of it escape sideways while the pad is far from the rim.
    double speed{};
    double advance(){
        // A finger loads the spring against the end stop. Continuous pad
        // acceleration between control frames avoids a 1 kHz pressure spur.
        if(speed==0.&&target==lift&&velocity==0.)return 0.;
        double aim=target<=.0001?-.141:target>=.9999?1.081:target;
        speed+=motionRate*(motionRate*(aim-lift)-1.61*speed);
        lift+=speed;
        if(lift<=0.||lift>=1.){
            if(target!=limit(lift-speed,0.,1.))impact=speed*stroke*rate;
            lift=limit(lift,0.,1.);
            speed=0.;
        }
        // Local pad compliance smooths the final contact with the rim.
        velocity+=.046*(speed*stroke*rate-velocity);
        if(fabs(velocity)<1.e-10&&fabs(speed)<1.e-10&&fabs(lift-target)<1.e-8){
            speed=velocity=0.;lift=target;
        }
        return rho*c*velocity*hardware/(1.+sq(lift*6.));
    }
    void setDistance(double axial,double distance,double angle,bool init){
        double metres=sqrt(sq(distance)+sq(axial)+2.*axial*distance*angle);
        travel=limit(19.+(metres-distance)*rate/c,2.,1019.);
        gain=distance/fmax(.22,metres);
        if(init){time=travel;scale=gain;}
    }
    static double read(const Delay<16> &d,double t){
        if(t<2.)return mix(d.tap(1),d.tap(2),t-1.);
        return d.read(t);
    }
    // Incoming main-bore waves add to sum. Return half the transmitted
    // shunt flow for a pressure-continuity junction.
    double scatter(double sum){
        chimney+=.014*(chimTarget-chimney);
        double wall=advance();
        double b=loss*read(inward,chimney);
        double f=loss*read(outward,chimney);
        double q=(sum-2.*b+mass*momentum)*coupling;
        momentum=2.*q-momentum;
        outward.write(b+q*ratio);
        pressure=sum-q*.5;
        // At full closure, the termination reflects pressure with sign +1.
        if(lift<.00002){
            inward.write(f-wall);
            air*=.85;
            flow=wall/ratio;
        }else{
            // z = s L / (1 + s L / R), R = .8216² / .5.
            // Add a constriction as the effective area decreases.
            constexpr double rim=2.*.8216*.8216;
            double gap=1./lift;
            double l=radiation*gap;
            double r=1./(l+rim);
            double k=rim*l*r;
            double resistance=1.+k+linear*gap+.012*(gap-1.);
            double n=nonlinear*sq(gap);
            double drive=2.*f-wall+k*air;
            double v=2.*drive/(resistance+sqrt(sq(resistance)+4.*n*fabs(drive)));
            air+=2.*rim*r*(v-air);
            inward.write(f-v-wall);
            flow=(v+wall)/ratio;
        }
        return q*.5;
    }
    // Add a delayed, distance-attenuated volume source to the listening
    // direction. Interference with all other open holes precedes decimation.
    void radiate(double *ring,int i){
        time+=.005*(travel-time);scale+=.005*(gain-scale);
        if(flow==0.)return;
        int j=int(time);
        double u=time-j,a=flow*scale;
        int k=i+j;
        ring[(k-1)&1023]-=a*u*(1-u)*(2-u)/6;
        ring[k&1023]+=a*(1+u)*(1-u)*(2-u)*.5;
        ring[(k+1)&1023]+=a*(1+u)*u*(2-u)*.5;
        ring[(k+2)&1023]-=a*(1+u)*u*(1-u)/6;
    }
};
struct Span {
    Delay<1024> forward,back;
    Loss outgoing,incoming;
    double delay{},target{};
    void set(double length,double radius,double loss,bool first){
        target=limit(length*rate/c,2.,1019.);
        outgoing.set(length,radius,loss);incoming.set(length,radius,loss);
        if(first)delay=target;
    }
    double observe(double p)const{
        return forward.read(fmax(2.,p))+back.read(fmax(2.,delay-p));
    }
};
struct Fingerboard {
    SidePort ports[holesCount];
    Span span[holesCount];
    double mixBus[1024]{},length{},radiated{},opening{};
    bool init=true;
    int pos=0;
    double configure(const Body &b){
        double last=0.,leading=0.,old=0.;
        double angle=cos(pi*b.aim/180.);
        double gap=.0075+fmin(.006,b.radius*.18);
        // Provide space on both sides of a hole for the fractional filters.
        // This clamps crossing holes when editing rather than permuting keys.
        double tube=fmax(b.length,(holesCount+2)*gap);
        length=0.;
        for(int i=0;i<holesCount;i++){
            Chimney p=b.port[i];
            double x=limit(tube*p.at,last+(i==0?3.:1.)*gap,tube-(holesCount-i)*gap);
            double corr=ports[i].configure(b.radius,p,b.shedding,b.loss,init)*.5;
            ports[i].setAction(p,b.travelTime,b.hardware,i);
            ports[i].setDistance(tube-x,b.distance,angle,init);
            double d=x-last+corr+old;
            if(i==0)leading=d*rate/c;
            else span[i-1].set(d,b.radius,b.loss,init);
            last=x;old=corr;
        }
        span[holesCount-1].set(tube-last+old,b.radius,b.loss,init);
        for(auto &s:span)length+=s.delay;
        init=false;
        return leading;
    }
    double tick(double incident,Radiation &rad,double z,double &exit){
        double reflected=0.;
        for(int i=0;i<holesCount;i++){
            auto &s=span[i];
            s.delay+=.012*(s.target-s.delay);
            double a=s.outgoing.process(s.forward.read(s.delay));
            double b=s.incoming.process(s.back.read(s.delay));
            double drop=ports[i].scatter(incident+b);
            s.forward.write(incident-drop);
            if(!i)reflected=b-drop;
            else span[i-1].back.write(b-drop);
            ports[i].radiate(mixBus,pos);
            incident=a;
        }
        double back=rad.process(incident);
        span[holesCount-1].back.write(back);
        exit=(incident-back)/z;
        mixBus[(pos+19)&1023]+=incident-back;
        radiated=mixBus[pos]/z;mixBus[pos]=0.;
        pos=(pos+1)&1023;
        return reflected;
    }
    double observe(double axial)const{
        for(auto &s:span){
            if(axial<=s.delay)return s.observe(axial);
            axial-=s.delay;
        }
        const auto &s=span[holesCount-1];
        return s.observe(s.delay);
    }
};

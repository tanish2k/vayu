// Included from Airway.h. A convected turbulent pressure source. The
// saturation region and the shielding factor for a particular constriction
// are experimental. No sound is produced by this element at zero flow.
struct JetNoise {
    double s1{},s2{},colour{},power{},a=.07;
    double tick(double velocity,double diameter,double white,double intensity,double St){
        double speed=fmin(145.,fabs(velocity));
        double re=speed*diameter/1.56e-5;
        const double onset=smooth((re-560.)/1950.);
        double goal=.5*rho*sq(speed)*onset;
        // A finite formation length. Faster jets establish turbulence sooner.
        double travel=limit((speed+4.)*dt/(.0017+2.15*diameter),.006,.285);
        power+=travel*(goal-power);
        double bandwidth=limit(St*speed/(diameter+.00015),430.,18500.);
        double r=2.*pi*dt*bandwidth;
        a+=.022*(r/(1.+r*.61)-a);
        s1+=a*(white-s1);
        s2+=a*(s1-s2);
        colour+=.003*(s2-colour);
        // Unit variance of a cascade of two identical one-pole filters.
        double y=1.-a;
        double sigma=sqrt(a*(1.+y*y)/((1.+y)*sq(1.+y)));
        return intensity*power*(s2-colour)/sigma;
    }
};
struct MouthPort {
    // Parallel path around the rim. The aperture is specified as an
    // effective area, including contraction. Positive velocity leaves
    // the mouth. During inhalation air enters from the room.
    JetNoise jet;
    double u{},v{},a{},current{},follower{},want{},alpha=1.,target=1.,extent{},strength{};
    double pressure{},bias{},slope{},flow{},mouth{},emission{};
    bool fresh=true;
    void set(double corner,double aperture,double seal,double noise){
        want=corner*1.e-6+aperture*1.e-6;
        target=seal;
        strength=noise;
        if(fresh){current=follower=want;alpha=seal;fresh=false;}
    }
    // Linearize the quadratic loss at the preceding midpoint. Eliminate the
    // side branch before coupling the instrument. The lip excitation ratio
    // and the diverted volume are work conjugates.
    void reduce(double &open,double &imp,double sample){
        follower+=.0068*(want-follower);
        current+=.0068*(follower-current);
        alpha+=.0068*(target-alpha);
        a=fmax(0.,current);
        double r=sqrt(a/pi);
        // Two corner slits. The projected hydraulic diameter and end
        // correction are smaller than those of one equal-area circle.
        double diam=.000215+.78*r;
        double length=.00339+.932*r;
        double drive=jet.tick(v,diam,sample,strength*.046,.404);
        constexpr double step=.56*dt;
        double mass=rho*length/step;
        double visc=32.*1.85e-5*length/sq(diam);
        slope=1./(mass+visc+rho*fabs(v));
        bias=mass*u+.5*rho*v*fabs(v)+drive;
        double admittance=slope*a;
        double factor=1./(1.+imp*admittance);
        pressure=(open-imp*admittance*bias)*factor;
        imp*=factor;
        open=alpha*pressure;
        extent=alpha*imp;
        imp*=sq(alpha);
    }
    double deliver(double lipFlow){
        mouth=pressure-extent*lipFlow;
        v=slope*(mouth+bias);
        u+=(v-u)/.56;
        double q=a*v;
        emission=(.25*rho*rate/pi)*(q-flow);
        flow=q;
        return alpha*lipFlow+q;
    }
};

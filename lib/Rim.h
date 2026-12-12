// Slow compression outside the vibrating patch. Included from Voice.h.
// An effective horn and hand mass presses a circular rim against a layer of
// tissue. Only the lip generator sees the resulting change of operating point.
struct Rim {
    static constexpr double modulus=45000.;  // unstrained tangent estimate, Pa
    static constexpr double mass=.624;       // kg, along the mouthpiece axis
    static constexpr double viscous=88.;     // Ns/m including the hand
    static constexpr double stiffness=1850.; // N/m in a relaxing branch
    static constexpr double reference=7.2;
    double x{},velocity{},creep{},load{},extra{},actual{},coupling{};
    double press{},areaMM{},arm{},tendon{},pulse{},lip{},bend{},pull{};
    // The force law here is a monotone extrapolation past small indentations.
    static double strain(double q){
        double e=limit(.27+.13*q,0.,1.);
        for(int i=0;i<6;i++)e+=(q-e*(1.+7.8*e*e))/(1.+23.4*e*e);
        return e;
    }
    static double resting(){
        return 4.9*strain(reference/(modulus*1.e-6*(area(11.5)-area(8.35))));
    }
    static double normal(double x,double pad,double coeff){
        const double e=fmax(0.,x/pad);
        return coeff*e*(1.+7.8*e*e);
    }
    static double slope(double x,double pad,double coeff){
        const double e=fmax(0.,x/pad);
        return x>0.?coeff/pad*(1.+23.4*e*e):0.;
    }
    // Midpoint step with a local tangent and exact elimination of the
    // relaxing spring at the same instant. All coordinates are SI.
    void contact(double push,double pad,double coeff){
        constexpr double h=.001, z=2.*mass/h,tau=.161;
        constexpr double r=tau/(tau+.5*h);
        if(!x&&!creep){
            x=pad*strain(fmax(0.,push)/coeff);
            creep=x;
        }
        const double d=normal(x,pad,coeff),k=slope(x,pad,coeff);
        const double slow=stiffness*r*(x-creep);
        const double v=(z*velocity+push-d-slow)/(z+viscous+.5*h*(k+r*stiffness));
        double mid=x+.5*h*v;
        const double f=stiffness*r*(mid-creep);
        actual=fmax(0.,normal(mid,pad,coeff)+f);
        x+=h*v;velocity=2.*v-velocity;
        creep+=h*f/(stiffness*tau);
        extra=limit(1000.*mid-resting(),-1.57,2.51);
    }
    Drift independent[6];
    RNG units;
    bool seeded=false;
    void tick(const double *v,unsigned seed,double cardiac){
        if(!seeded){units.seed=seed*76008521u|1u;seeded=true;}
        double a=independent[0].step(.016,units),b=independent[1].step(.103,units);
        double c=independent[2].step(.0042,units),d=independent[3].step(.037,units);
        double e=independent[4].step(.0013,units),f=independent[5].step(.0078,units);
        const double m=v[motion];
        // Slower fluctuation in the balance of cheek and lip muscles.
        // The independent terms prevent a fixed phase relation to the arm.
        arm+=.149*(b-arm);
        tendon+=.093*(d-tendon);
        lip+=.08*(c-lip);
        pulse+=.073*(a-pulse);
        bend=m*(.0081*c+.0062*tendon+.0032*a+.0019*cardiac+.0043*e);
        pull=m*(.017*f+.0102*lip+.0068*pulse+.0046*tendon);
        double fluct=m*(.017*pulse+.0226*arm+.006*f+.0123*e+.0031*cardiac);
        double radius=v[rimRadius],width=v[rimWidth];
        areaMM=area(radius+width)-area(radius);
        load=v[rimForce]*limit(1.+fluct,.62,1.38);
        // Reduce the pressure-driven force at audio rates to a 1 ms mean.
        double up=press*area(radius)*1.e-6/96.;
        press=0.;
        contact(load-up,.001*v[padDepth],modulus*areaMM*1.e-6);
        coupling=v[grip]*extra;
    }
};

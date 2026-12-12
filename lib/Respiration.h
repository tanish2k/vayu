#pragma once
namespace sotto {
// Low-frequency respiratory mechanics, apart from the acoustic tract.
// volume is the remaining supply in litres at ambient pressure above RV.
// Positive muscular pressure means expiratory effort. 1 ms motor sampling.
struct Chest {
    double volume=3.25, fill{}, intakeRate{}, recoil{}, exertion{}, alveolar{};
    double regulator{}, overload{}, target{}, demand{};
    bool awake=false;
    double supportLimit(double p,double capacity) const{
        // Compute the pressure available at the *compressed* volume.
        // Close to residual volume the explicit update can alternately
        // exhaust and refill this supply. The scalar relation is monotone.
        if(p<=0.)return 0.;
        const double tail=.104*capacity;
        const double room=101325.*volume;
        if((room-1.25*p)>=(101325.+p)*tail)return p;
        double lo=0.,hi=p;
        for(int i=0;i<23;i++){
            const double q=.5*(lo+hi);
            double v=(room-1.25*q)/(101325.+q);
            if(q>p*smooth(v/tail))hi=q;else lo=q;
        }
        return lo;
    }
    void breathe(double capacity,double glottalArea,double strength,double command,
                 double inhale,double support,double effort,double shimmer){
        volume=limit(volume,0.,capacity);
        // Boyle compression changes the relaxation pressure within a phrase.
        const double expanded=(volume+1.25)*101325./(101325.+fmax(0.,alveolar))-1.25;
        const double level=limit(expanded/capacity,0.,1.);
        // A cubic approximation to the combined lung and chest-wall curve.
        double z=level-.36;
        recoil=strength*z*(3120.+(z>0?5500.:10300.)*z*z);
        if(!awake){regulator=recoil;awake=true;}
        regulator+=.0082*(recoil-regulator);
        // The performer can oppose recoil with inspiratory muscles, including
        // when playing softly. Reduce this compensation for an unsteady player.
        double active=limit(command/850.,0.,1.);
        double balance=active*support;
        double correction=recoil*(1.-active)+balance*(.96*recoil+.04*regulator);
        // Accumulated effort only matters near expiration or on long loud notes.
        double effortRatio=sq(exertion/9750.);
        overload+=.00018*(effortRatio-overload);
        double limitP=13700.*(.63+.37*smooth(level/.38))/(1.+.23*overload);
        demand=command*effort;
        double muscle=limit(demand-correction,-5600.,limitP);
        // Inspiration through the mouth corners, away from the brass cup.
        // Rohrer pressure drop R q + K |q| q. q in L/s and pressure in Pa.
        double i=inhale*limit((capacity-volume)/.665,0.,1.);
        double want=i*(308.+476.*i)*(1.+.07*shimmer);
        double suction=limit(want,0.,fmax(0.,4700.-recoil));
        double R=248.,K=286.+.5*rho*sq(1000./(glottalArea+22.));
        double incoming=2.*suction/(R+sqrt(R*R+4*K*suction));
        intakeRate+=.095*(incoming-intakeRate);
        fill=intakeRate/1.16;
        // The lips leave the rim on inspiration. Close the path toward the
        // mouthpiece before drawing in air. At rest the glottis holds pressure.
        double seal=1.-smooth(inhale/.43);
        target=command<1.e-6?0.:supportLimit((recoil+muscle)*seal,capacity);
        alveolar=target-suction;
        exertion=alveolar-recoil;
    }
    void exchange(double inlet,double leak){
        volume+=dt*(intakeRate-1000.*(inlet+leak));
    }
};
} // namespace sotto

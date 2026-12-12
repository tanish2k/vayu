// The acceleration of each pad collision drives a short pulse through
// the valve block. Independent asperity impacts travel with each piston.
// Decaying structural modes are forced only by contact and sliding speed.
struct Fittings {
    RNG grains;
    Tone modes[11];
    double slow{},rattle{},grain{},tap{},pad{};
    int sleep=0;
    bool fresh=true;
    void prepare(){
        static constexpr double fc[]={623,1009,1736,2961,4681,5536,6768,7235,8054,9693,11704};
        static constexpr double q[]={17,24,23,47,52,69,73,159,205,111,107};
        for(int i=0;i<11;i++)modes[i].set(fc[i],q[i]);
        fresh=false;
    }
    double tick(Valve* valves){
        double speed=0.,hit=0.,rms=0.;
        for(int i=0;i<3;i++){
            auto& v=valves[i];
            double s=v.speed*v.stroke;
            speed+=s*s;
            if(fabs(v.contact)>.005){
                double impulse=v.contact*(.97+.104*i);
                hit+=impulse;
                tap+=impulse*(impulse>0.?1.:.54);
                double hardness=impulse>0.?(.83-.11*i):(1.15+.09*i);
                rms+=sq(impulse*hardness);
            }
            v.contact=0.;
        }
        if(speed>1.e-7||rms>0.)sleep=4200;
        if(!sleep)return 0.;
        if(fresh)prepare();
        sleep--;
        double n=grains.white(),m=grains.white();
        tap*=.982;
        pad+=.36*(tap-pad);
        rattle=.993*rattle+sqrt(rms);
        slow=.979*slow+hit;
        grain+=.061*(m-grain);
        double slide=sqrt(speed)*(.13+.103*grain);
        double vibrate=rattle*(1.+.48*grain)+slide;
        double drive=n*vibrate+hit*5.;
        double body=modes[0].band(.7*drive+.34*slow+pad)+modes[1].band(drive)*.46
                   +modes[2].band(m*vibrate)*.36;
        double middle=modes[3].band(drive)+.70*modes[4].band(m*vibrate);
        double clatter=2.8*modes[5].band(drive)+3.7*modes[6].band(m*vibrate+3.*hit)
                      +5.6*modes[7].band(drive)+6.5*modes[8].band(drive)
                      +2.9*modes[9].band(m*vibrate)+3.7*modes[10].band(drive);
        return .019*(1.57*body+1.63*middle+clatter);
    }
};

// Levers and pads. A short bending transient propagates through the frame.
// The separate pneumatic excitation enters the *inside* of each chimney.
struct KeyStrip {
    RNG grains;
    struct Arm {
        Tone flex,head;
        double pad{},strike{},force{},tail{};
        int count=0;
        void hit(const SidePort &hole){
            // Cantilever approximation for the effective key-arm span, SI.
            double span=.01765+.58*hole.stroke+.019*(hole.timing-1.);
            double m=.00124+47.*sq(hole.stroke);
            double k=3.*99.e9*pi*.25*sq(sq(.00097))/pow(span,3.);
            double f=sqrt(k/m)/(2.*pi);
            flex.set(f,18.9);
            head.set(f*2.49,21.);
            // The pad seats on wood. The return stop is faced with felt.
            double v=hole.impact;
            force=v*(v<0.?1.:.37)*m*1.e3;
            strike+=force;
            tail+=fabs(force);
            count=2890;
        }
        double tick(double n,double &residual){
            count--;
            double r=.176*strike;
            strike-=r;tail*=.9908;
            pad+=.226*(r-pad);
            double air=tail*n/(1.+.31*tail);
            residual+=r+.013*air;
            return flex.band(pad+.056*air)+.19*head.band(r+.073*air);
        }
    } lever[holesCount];
    Tone body[4];
    int decay=0;
    bool warm=false;
    double tick(Fingerboard &board){
        double local=0.,coupling=0.;
        for(int j=0;j<holesCount;j++){
            auto &port=board.ports[j];auto &m=lever[j];
            if(port.impact!=0.){
                m.hit(port);port.impact=0.;decay=3930;
            }
            if(m.count>0)local+=m.tick(grains.white(),coupling);
        }
        if(!decay)return 0.;
        if(!warm){
            body[0].set(438.,10.2);body[1].set(1346.,18.);
            body[2].set(2360.,26.2);body[3].set(5293.,33.3);
            warm=true;
        }
        decay--;
        double frame=body[0].band(coupling)+.47*body[1].band(coupling)
                    +.21*body[2].band(coupling)+.061*body[3].band(coupling);
        return 7.16*(local+.31*frame);
    }
};

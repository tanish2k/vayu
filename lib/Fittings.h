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

// Included by Voice.h, after the Controls definition. A musician can ask for
// a note or supply a completely manual trajectory. Discrete actions only move
// muscles, air pressure and aperture. The resonator runs continuously.
struct Phrasing {
#ifdef SOTTO_RECITAL
    bool enhanced=false;
#else
    static constexpr bool enhanced=true;
#endif
    enum State { idle, strike, joined, tail };
    State state=idle;
    int last=0,elapsed=0,interval=0;
    double effort=0,choice=0,latent=0;
    double previousP{},previousHz{},separation{};
    bool retrigger=false;
    #include "Crossing.inc"
    #include "Feel.inc"
    void touch(int n,const Controls &current,double variety){
        feel.active=false;
        if(n==-2){state=idle;last=0;return;}
        if(!n){
            if(state==idle||state==tail)return;
            effort=current.v[pressure];
            state=tail;
        }else{
            previousP=current.v[pressure];
            previousHz=current.v[hz];
            separation=state==tail?elapsed:0.;
            bool connected=state!=idle&&(state!=tail||elapsed<85||(current.v[pressure]>1900.&&elapsed<141));
            if(current.v[lining]>.5&&current.v[horn]>.5)
                connected=state!=idle&&(state!=tail||previousP>360.||elapsed<85);
            latent=state==tail?smooth((current.v[pressure]-150.)/362.):0.;
            interval=n>0&&last>0?n-last:0;
            retrigger=n>0&&last==n&&current.v[lining]>.5&&current.v[horn]>.5;
            state=(connected&&(interval!=0||retrigger))?joined:strike;
            choice=limit(variety*.47,-1.,1.);
            last=n;
        }
        elapsed=0;
    }
    #include "Tonguing.inc"
    #include "Close.inc"
    #include "BrassPlayer.inc"
    void move(Controls &dest){
        if(state==idle)return;
        auto d=dest.v;
        const double a=d[tonguing],r=d[shaping],t=elapsed+.5;
        const bool player=d[horn]>.5&&d[coordinate]>.5&&d[tissue]>.5&&d[airway]>.5;
        if(elapsed<60000)elapsed++;
        if(d[source]==1){reedGesture(d,t,a,r);return;}
        if(d[coordinate]>.5&&d[tissue]>.5&&d[horn]<.5&&d[holes]<.5){
            intimate(d,t,a,r);
            for(int k=0;k<count;k++)dest.set(k,d[k]);
            return;
        }
        if(player&&state==tail){
            brassRelease(d,t,r);
            for(int k=0;k<count;k++)dest.set(k,d[k]);
            return;
        }
        // The load on the rim tends to lead the acoustic attack. At the
        // end the grip follows the pressure down and prepares to reset.
        if(d[sotto::tissue]>.5&&d[grip]>0.){
            if(state==strike){
                double rise=d[leadIn]+.786*d[attack]+22.;
                double x=1.-smooth(t/rise);
                d[rimForce]*=1.-r*(.253+.051*choice)*x*(1.-latent);
            }else if(state==tail){
                double x=t/fmax(12.,d[release]);
                d[rimForce]*=1.-r*.228*smooth((x-.277)/.638)*(1.-smooth((x-1.)/.21));
            }
        }
        if(state==tail){
            if(d[inhale]>.001||d[pressure]>.01){state=idle;return;}
            const double dur=d[release]*(1.+.15*r*choice);
            if(dur<1.||t>=dur+122.){state=idle;return;}
            // The first effort relaxes promptly. As the note approaches the
            // threshold, spend more of the remaining breath near that point.
            const double x=limit(t/dur,0.,1.);
            const double m=1.-x;
            const double relaxed=.370*(1.-sq(sq(m)*sq(m)*m)*m)+.395*x+.235*sq(x*x*x);
            const double u=mix(x,relaxed,limit(1.28*r,0,1)),z=smooth(u);
            // Muscle compensation while decrescendoing. The player needs
            // to keep the lips from opening as pressure across them drops.
            // After the air stops the corners relax over another 122 ms.
            const double hold=(1.-smooth((t-dur)/122.));
            const double h=d[support]*hold;
            const double mid=smooth(u/.72),late=smooth((u-.35)/.49);
            d[pressure]=effort*(1.-z)*(1.+d[taper]*z);
            d[hz]*=1.+h*(d[endHzA]*mid+d[endHzB]*late)-.026*(hold-h)*late;
            d[gap]=limit(d[gap]+h*(d[endGapA]*mid+d[endGapB]*late)+.15*(hold-h)*late,-.38,1.5);
            // At low effort the corners come away from the rim. The larger
            // resting gap and more compliant support reduce high-register
            // chirps while allowing a little more air to pass.
            double away=d[letGo]*smooth((x-.435)/.405)*hold;
            d[gap]=limit(d[gap]+.176*away,-.38,1.5);
            d[air]=limit(d[air]*(1.+.39*away),0.,1.5);
            d[quality]=limit(d[quality]*(1.+h*d[endQ]*mid)*(1.-.496*away),1.2,7.);
            d[stretch]=limit(d[stretch]*(1.+h*d[endStretch]*mid),.6,1.75);
            d[lean]=limit(d[lean]+h*d[endLean]*mid,.2,2.6);
            d[tongue]*=1.-.075*r*hold*late;
            d[vibrato]*=1.-z;
            return;
        }
        double duration=d[attack]*(1.+.17*r*choice)*(1.-latent*.25);
        if(state==joined&&player&&d[lining]>.5){
            crossing(d,t);
            duration=0.;
        }else if(state==joined){
            // Residual waves can trap the next note on a neighbouring mode.
            // Anticipate the crossing, briefly passing the resting tension.
            // Downward slurs typically require longer in these experiments.
            double span=interval>0?32.:48.;
            double shape=smooth((1.-t/span)*2.1);
            double size=fabs(double(interval));
            // Upper pressure maxima lie closer in cents. A large downward
            // effort can skip the desired resonance in this register.
            double upper=interval<0?smooth((d[hz]-453.)/161.):0.;
            double amount=d[slurring]*(size<2?(interval<0?.345:.09):size<3?.43:size<4?.69:1.);
            amount*=1.-.49*upper;
            if(interval>0)amount*=.59+.41*smooth((d[hz]-224.)/96.);
            d[hz]*=1.+amount*(interval>0?.105:-.15)*shape;
            d[tongue]=limit(d[tongue]+(interval>0?.047:-.041)*shape*amount,0.,1.);
            duration=0.;
        }else{
            double lead=d[leadIn]*(1.+.14*r*choice);
            double on=t-lead;
            if(player){
                // The tip rises and then withdraws along a smooth path.
                // The back follows. In rapid playing the gesture is smaller.
                double span=limit(duration*.733,40.,128.);
                double lift=limit(lead+.32*duration,14.,73.);
                double x=smooth(t/lift)*(1.-smooth((t-lift)/span));
                double touch=smooth(a*1.063)*.996*x;
                d[seal]=1.-(1.-d[seal])*(1.-touch);
                d[tongue]=limit(d[tongue]+.049*r*x,0.,1.);
                d[tonguePlace]=limit(d[tonguePlace]+.036*r*x,0.,1.);
            }
            duration+=lead;
            if(on<0.){
                // Preparatory air leaking through open lips before phonation.
                double x=smooth(t/fmin(116.,lead*.7));
                double v=smooth(1.+on/fmin(122.,lead*.94));
                d[pressure]=fmin(d[pressure]*.42,410.)*(.28+.39*x+.33*v);
                d[hz]*=.948+.023*v;
                d[gap]=limit(d[gap]+.32*r+.19-.19*v,-.38,1.5);
                d[quality]*=.78+.08*v;
                d[air]*=1.17;
                d[seal]*=.7;
                d[tongue]*=.7+.3*v;
                return;
            }
            if(t<duration){
                const double u=on/(duration-lead),pre=1.-smooth(u);
                const double ease=r*sq(1.-a);
                const double part=1.-smooth((u-.16)*1.3);
                const double shape=1.-smooth((u-.23)/.77);
                // Build pressure behind a partially occluded tongue.
                if(!player)d[seal]=1.-(1.-d[seal])*(1.-.993*a*(1.-smooth((u-.07)*2.75)));
                double flow=limit(280./fmax(1.,d[pressure]),.045,.266);
                double rush=1.-(.91-.385*a)*pre;
                double slow=flow+(1.-flow)*(.74*u+.26*smooth((u-.61)*2.5));
                double level=mix(rush,slow,ease);
                // A separate initial equilibrium gives a slow, controlled
                // transition between first vibration and fully ringing note.
                double z=d[voiceOn]*(1.-latent),posture=z*shape;
                double open=d[beginP]+(1.-d[beginP])*u+d[beginSag]*4.*u*(1.-u);
                d[pressure]*=limit(mix(level,open,z)+.019*r*choice*pre,.009,1.29);
                d[gap]=limit(d[gap]+(1.-z)*(r*(.136-.11*a)*pre+ease*.293*part)
                    +posture*d[beginGap]+(.12*ease+.011*choice*r)*(1.-smooth(u/.34)),-.38,1.5);
                // A large downward gap can leave enough stored energy for the
                // previous register to capture a softly restarted note.
                double drop=interval<-4?latent*.064*d[slurring]*smooth((1.-on/45.)*1.8):0.;
                d[hz]*=1.-(1.-z)*.026*r*pre+.009*choice*r*part+posture*d[beginHz]-drop;
                d[quality]=limit(d[quality]*(1.-(1.-z)*.13*ease*pre+posture*d[beginQ]),1.2,7.);
                d[stretch]=limit(d[stretch]*(1.+posture*d[beginStretch]),.6,1.75);
                d[lean]=limit(d[lean]+posture*d[beginLean],.2,2.6);
                if(!player)d[mouth]+=4.*r*pre;
            }
        }
        // A short accent, settling pressure and recovery of breath support.
        // These targets are smoothed again by muscle time constants.
        const double u=fmax(0.,t-duration);
        const double breathTime=u/(1.+.19*choice);
        double settle=smooth((breathTime-55.)/316.);
        double bloom=smooth((breathTime-330.)/930.);
        double relax=smooth((breathTime-1182.)/1370.);
        double initial=.067*a*(1.-smooth(u/175.));
        double airShift=initial-(.069+.021*choice)*settle+.098*bloom-.057*relax;
        d[pressure]*=1.+r*airShift;
        d[gap]+=r*(-.014*settle+.022*bloom-.006*relax);
        d[hz]*=1.+r*(-.003*settle+.006*bloom-.003*relax);
        d[tongue]=limit(d[tongue]+r*(.019-.04*settle+.024*bloom),0.,1.);
        d[vibrato]*=1.-r*(1.-smooth((u-97.)/487.));
        if(player){
            if(u>0.)sustainedBrass(d,u,r);
            if(feel.active)feel.response(d,t,state==joined);
            for(int k=0;k<count;k++)dest.set(k,d[k]);
        }
    }
};

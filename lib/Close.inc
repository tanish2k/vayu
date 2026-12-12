    // A slow player for an unvalved brass tube. Changes only muscle
    // commands. The acoustic response, pitch and start time are unknown.
    struct Held {
        double t{},duration=1000.,from{},to{},at{},aim{},w{};
        RNG intent;
        bool ready=false;
        void init(uint32_t seed){
            if(!ready){intent.seed=seed*306292067u|1u;ready=true;}
            at=t=0.;
            w=intent.white();
            from=to=aim=0.;
            duration=354.+58.*w;
        }
        void next(){
            if(t>=duration){
                from=to;at=aim;
                w=intent.white();
                duration=971.+328.*w;
                // Effort and labial adjustment tend in opposite directions
                // but are not locked. The position reversals have no clock.
                to=limit(.122*intent.white()-.49*from,-.238,.242);
                aim=limit(.0171*intent.white()-.039*to-.27*at,-.044,.04);
                t=0.;
            }
            t+=1.;
        }
    } hand;
    void intimate(double *v,double t,double a,double r){
        auto &h=hand;
        if(state==tail){
            if(v[inhale]>.001||v[pressure]>.01){state=idle;return;}
            const double duration=v[release]*(1.+.129*r*choice);
            if(duration<1.||t>duration+141.){state=idle;return;}
            const double x=limit(t/duration,0.,1.);
            const double y=smooth(x),tail=smooth((x-.326)/.618);
            const double hold=1.-smooth((t-duration)/141.);
            const double strength=v[support]*hold;
            // Let support drift toward the oscillation threshold. The
            // corners open as the last air leaves, then close for the rest.
            const double mid=smooth(x/.51);
            double target=.391+.137*v[taper];
            const double releasePressure=1.-(1.-target)*smooth(x/.539)-.126*tail-(target-.126)*smooth((x-.67)/.33);
            v[pressure]=effort*mix(1.-y,releasePressure,r);
            v[gap]+=strength*(v[endGapA]*mid+v[endGapB]*tail)
                  +(.19*v[letGo]+.108*r)*tail*hold;
            v[hz]*=1.+strength*(v[endHzA]*mid+v[endHzB]*tail)-.044*(hold-strength)*tail;
            v[lean]+=strength*v[endLean]*mid;
            v[quality]*=1.+strength*v[endQ]*mid-.236*v[letGo]*tail*hold;
            v[stretch]*=1.+strength*v[endStretch]*mid;
            v[corner]+=r*hold*(.44*mid+1.96*tail);
            v[glottis]*=1.+.14*r*mid*hold;
            v[rimForce]*=1.-r*(.061*mid+.28*tail)*hold;
            v[tongue]+=r*hold*(.057*mid-.106*tail);
            v[tonguePlace]+=r*hold*(.031*mid-.11*tail);
            v[vibrato]*=(1.-tail)*(1.+.173*mid);
            return;
        }
        double lead=v[leadIn]*(1.+.119*r*choice)*(1.-latent);
        double duration=v[attack]*(1.+.111*r*choice)*(1.-.529*latent);
        double u=limit((t-lead)/fmax(.5,duration),0.,1.);
        double ready=lead>0.?smooth(t/lead):1.;
        double pre=1.-smooth(u);
        double adjust=1.-smooth((u-.31)/.67);
        double z=v[voiceOn]*(1.-latent);
        double ease=r*(1.-a);
        // Keep the aspiration path open through the very first vibration.
        const double initial=v[beginP];
        const double first=initial+(1.-initial)*u+v[beginSag]*4.*u*(1.-u);
        const double rise=mix(first,1.-pre,z*.27);
        const double begin=limit(lead/74.,0.,1.)*fmin(.308,459./fmax(v[pressure],1.));
        const double wait=(.79-.62*a)*duration;
        const double prepare=smooth((t-lead)/fmax(.7,fmin(89.,wait*.59)));
        const double fade=smooth(t/fmax(7.,fmin(97.,.52*lead+.19*duration)));
        const double rest=1.-prepare;
        const double rush=.14+.52*a+.34*smooth(u);
        const double approach=mix(1.-pre,rush,a*a);
        double goal=mix(approach,rise,z);
        goal=(goal*(1.-rest)+begin*ready*rest)*fade;
        v[pressure]*=mix(goal,1.,latent*pre);
        // A brief lingual closure, driven by actual tongue motion. Start
        // with the air path open. Avoid a jump in oral volume at first flow.
        double tip=a*smooth(t/fmax(7.,lead+.08*duration))*(1.-smooth((u-.081)*3.5));
        v[seal]=1.-(1.-v[seal])*(1.-.982*tip);
        v[rimForce]*=1.-r*(.251+.063*choice)*(1.-smooth(u*1.64))*(1.-latent);
        v[corner]+=r*(1.-latent)*(.451*pre+.34*rest);
        v[glottis]*=1.-.155*ease*adjust;
        v[gap]+=z*adjust*v[beginGap]+ease*(.188*rest+.121*pre)*(1.-latent);
        v[hz]*=1.+z*adjust*v[beginHz]-.036*rest*ease;
        v[lean]+=z*adjust*v[beginLean];
        v[quality]*=1.+z*pre*v[beginQ]-.051*rest*ease;
        v[stretch]*=1.+z*pre*v[beginStretch];
        v[tongue]+=r*.052*adjust*fade;
        v[tonguePlace]+=r*.045*adjust*fade;
        double since=fmax(0.,t-lead-duration);
        double l=smooth((since-123.)/443.),l2=smooth((since-507.)/714.);
        v[vibrato]*=1.-r*(1.-l);
        if(since<=0.)return;
        // Vary both timbre and level while the key stays down. Motion
        // determines how far successive gestures can depart from the mean.
        h.next();
        const double scale=r*v[motion];
        const double rate=h.t/h.duration;
        const double tilt=mix(h.from,h.to,smooth(rate));
        const double tension=mix(h.at,h.aim,smooth((rate-.068)/.883));
        const double drift=mix(h.from,h.to,smooth((rate+.097)*.912));
        const double settle=(-.115*l+.147*l2)*(1.-smooth((since-1237.)/872.));
        v[pressure]*=1.+r*settle+scale*tilt;
        v[gap]+=r*.065*settle+scale*(.086*tilt+.529*tension);
        v[quality]*=1.+scale*(.144*drift-.713*tension);
        v[hz]*=1.+scale*tension;
        v[lean]+=scale*(.206*drift-1.05*tension);
        v[tongue]+=scale*(.186*drift-1.11*tension);
        v[tonguePlace]+=scale*(.28*tilt+.96*tension);
        v[glottis]*=1.-.44*scale*tilt;
        v[corner]*=1.-1.38*scale*drift;
        v[rimForce]*=1.+scale*(.157*tilt-.522*tension);
        v[vibrato]*=1.+scale*(1.066*drift+6.29*tension);
    }

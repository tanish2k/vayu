    // Phrasing for a player with the tongue against the *reed*.
    // The target pressure is independent of whether the tip can open.
    void reedGesture(double *d,double t,double a,double r){
        if(state==tail){
            if(d[inhale]>.001||d[pressure]>.01){state=idle;return;}
            const double dur=d[release]*(1.+.13*r*choice);
            if(dur<1.||t>=dur+90.){state=idle;return;}
            const double u=limit(t/dur,0.,1.);
            double soften=smooth((u-.15)*1.57);
            double breatheOut=mix(u,smooth(u),r);
            double active=smooth(u/.72)*smooth((1.-u)*5.);
            d[pressure]=effort*(1.-breatheOut)*(1.+.75*d[taper]*breatheOut);
            d[gap]-=.103*soften*d[support]*(1.-smooth((t-dur)/90.));
            d[jaw]=limit(d[jaw]+.043*active*r,0.,1.);
            d[air]*=1.+.25*active;
            d[vibrato]*=1.-soften;
            // Strong staccato returns the tongue before the air stops.
            double pin=smooth((a-.51)/.41)*smooth((260.-dur)/130.);
            double key=smooth((t-.15*dur)/20.)*(1.-smooth((t-dur)/56.));
            d[tip]=mix(d[tip],1.,pin*key);
            return;
        }
        double dur=d[attack]*(1.+.12*r*choice)*(1.-latent*.36);
        if(state==joined){
            // Let the fingers work while maintaining breath. Cushion register
            // changes with a brief tongue movement and a small jaw relaxation.
            const double cross=(last>=69)!=(last-interval>=69);
            double shift=(1.-smooth(t/54.))*d[slurring];
            d[pressure]*=1.-(.017+.066*cross)*shift;
            if(cross&&last<69&&interval<=-7){
                // A large descent can remain trapped on the overblown mode.
                // Momentarily obstruct the airway with the tongue while
                // softening the jaw. Do not erase the energy in the bore.
                double release=interval<=-10?20.:15.;
                double relax=(1.-smooth((t-release)/6.8))*d[slurring];
                d[pressure]*=1.-.18*relax;
                d[gap]+=.175*relax;
                d[seal]=mix(d[seal],.957,relax);
                d[freeSpan]*=1.+.053*relax;
            }
            if(last>=69&&last<=74&&(cross||last-interval>=75)){
                double lift=(1.-smooth((t-20.)/32.))*d[slurring];
                d[lift1]=mix(d[lift1],last<=72?.49:.268,lift);
            }
            if((last==75||last==76)&&cross){
                double vent=(1.-smooth((t-16.)/38.))*d[slurring];
                d[lift0]=mix(d[lift0],.84,vent);
                if(last-interval>=63){
                    // Suppress a coincident fifth partial on this fingering.
                    double stop=(1.-smooth((t-14.)/6.3))*d[slurring];
                    d[seal]=mix(d[seal],.958,stop);
                }
            }
            d[jaw]=limit(d[jaw]-.026*shift,0.,1.);
            d[tongue]=limit(d[tongue]+.052*shift,0.,1.);
            dur=0.;
        }else{
            double lead=d[leadIn]*(1.+.15*r*choice);
            if(t<lead){
                d[pressure]=330.*smooth(t/85.);
                d[gap]+=.106*r;
                return;
            }
            const double on=t-lead;
            const double soft=smooth((.407-a)/.217)*(.35+.65*r)*smooth(dur/102.);
            const double dwell=(last>=80?.78:1.)*soft*fmin(293.,(1.16+.49*smooth((.228-a)/.139))*dur);
            if(on<dur+dwell){
                const double u=fmin(1.,on/dur);
                double start=.086+.19*a+.11*latent;
                double open=(.31+.21*a)*dur;
                double draw=limit(.42*dur,11.,33.);
                double contact=smooth((a-.18)/.215);
                double touch=1.-smooth((on-open)/draw);
                d[tip]=mix(d[tip],1.,contact*touch);
                double slow=u*(.89+.11*u);
                double fast=smooth(u*1.33);
                double hover=1.-smooth((on-dur-.58*dwell)/fmax(1.,.42*dwell));
                d[pressure]*=(start+(1.-start)*mix(slow,fast,.86*a))*(1.-(.211+.039*smooth((.193-a)/.111))*soft*hover);
                d[gap]+=r*(.018+.051*sq(1.-a))*(1.-smooth(u));
                d[tongue]=limit(d[tongue]+(.13*a+.028*r)*touch,0.,1.);
                d[vibrato]*=1.-r;
                return;
            }
            dur+=lead+dwell;
        }
        double u=(t-dur)/(1.+.16*choice);
        double dip=smooth((u-36.)/342.);
        double lift=smooth((u-322.)/917.);
        double fade=smooth((u-1250.)/1130.);
        double swell=.062*a*(1.-smooth(u/155.))-(.060+.02*choice)*dip+.114*lift-.083*fade;
        d[pressure]*=1.+r*swell;
        double give=.28+.72*smooth((d[gap]-.475)/.33);
        d[gap]+=r*give*(-.019*dip+.039*lift-.023*fade);
        d[jaw]=limit(d[jaw]+r*give*(.008*dip-.012*lift),0.,1.);
        d[tongue]=limit(d[tongue]+r*(.024-.047*dip+.029*lift),0.,1.);
        d[vibrato]*=1.-r*(1.-smooth((u-74.)/536.));
    }

// Included by Voice.h, after the Controls definition. A musician can ask for
// a note or supply a completely manual trajectory. Discrete actions only move
// muscles, air pressure and aperture. The resonator runs continuously.
struct Phrasing {
    enum State { idle, strike, joined, tail };
    State state=idle;
    int last=0,elapsed=0,interval=0;
    double effort=0,choice=0,accent=0;
    void touch(int n,const Controls &current,double variety){
        if(n==-2){state=idle;last=0;return;}
        if(!n){
            if(state==idle||state==tail)return;
            effort=current.v[pressure];
            state=tail;
        }else{
            bool connected=state!=idle&&(state!=tail||elapsed<85);
            interval=n>0&&last>0?n-last:0;
            state=(connected&&interval!=0)?joined:strike;
            choice=limit(variety*.47,-1.,1.);
            last=n;
        }
        elapsed=0;
    }
    void move(Controls &dest){
        if(state==idle)return;
        auto d=dest.v;
        const double a=d[tonguing],r=d[shaping],t=elapsed+.5;
        if(elapsed<60000)elapsed++;
        if(state==tail){
            if(d[inhale]>.001||d[pressure]>.01){state=idle;return;}
            const double dur=d[release]*(1.+.15*r*choice);
            if(dur<1.||t>=dur+122.){state=idle;return;}
            const double u=limit(t/dur,0.,1.),z=smooth(u);
            // Muscle compensation while decrescendoing. The player needs
            // to keep the lips from opening as pressure across them drops.
            // After the air stops the corners relax over another 122 ms.
            const double hold=(1.-smooth((t-dur)/122.));
            const double h=d[support]*hold;
            const double mid=smooth(u/.72),late=smooth((u-.35)/.49);
            d[pressure]=effort*(1.-z)*(1.+d[taper]*z);
            d[hz]*=1.+h*(d[endHzA]*mid+d[endHzB]*late)-.026*(hold-h)*late;
            d[gap]=limit(d[gap]+h*(d[endGapA]*mid+d[endGapB]*late)+.15*(hold-h)*late,-.38,1.5);
            d[quality]=limit(d[quality]*(1.+h*d[endQ]*mid),1.2,7.);
            d[stretch]=limit(d[stretch]*(1.+h*d[endStretch]*mid),.6,1.75);
            d[lean]=limit(d[lean]+h*d[endLean]*mid,.2,2.6);
            d[tongue]*=1.-.075*r*hold*late;
            d[vibrato]*=1.-z;
            return;
        }
        double duration=d[attack]*(1.+.17*r*choice);
        if(state==joined){
            // Residual waves can trap the next note on a neighbouring mode.
            // Anticipate the crossing, briefly passing the resting tension.
            // Downward slurs typically require longer in these experiments.
            double span=interval>0?32.:48.;
            double shape=smooth((1.-t/span)*2.1);
            double size=fabs(double(interval));
            double amount=d[slurring]*(size<2?.05:size<3?.38:1.);
            d[hz]*=1.+amount*(interval>0?.105:-.15)*shape;
            d[tongue]=limit(d[tongue]+(interval>0?.047:-.041)*shape*amount,0.,1.);
            duration=0.;
        }else if(t<duration){
            double u=t/duration,pre=1.-smooth(u);
            // Building pressure behind a partially occluded tongue precedes
            // the release into the oral cavity. Seal can still be controlled.
            d[seal]=1.-(1.-d[seal])*(1.-.993*a*(1.-smooth((u-.07)*2.75)));
            d[pressure]*=1.-(.89-.36*a)*pre;
            d[gap]+=r*(.136-.11*a)*pre;
            d[hz]*=1.-.026*r*pre;
            d[mouth]+=4.*r*pre;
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
    }
};

    // Coordinates are relative changes in resting lip frequency, duration
    // in ms, aperture change in mm, fractional changes in Q and pressure,
    // tongue-tip closure, fractional change in anisotropy and late tension.
    struct Reach {
        double hz,ms,gap,q,air,tip,stretch,late;
    };
#ifdef SOTTO_TRIAL
    const double* trial=nullptr;
#endif
    Reach movement(const double *d)const{
#ifdef SOTTO_TRIAL
        if(trial)return {trial[0],trial[1],trial[2],trial[3],trial[4],trial[5],trial[6],trial[7]};
#endif
        if(retrigger){
            const double warm=smooth((previousP/fmax(120.,d[pressure])-.15)/.64);
            return {d[beginHz]*(.53-.28*warm),51.,.014,.0,-.115-.21*warm,
                    (.72+.249*d[tonguing])*(.6+.4*warm),0.,0.};
        }
        if(last<52||last>82)
            return {interval>0?.107:-.157,interval>0?36.:47.,0.,0.,0.,0.,0.,0.};
        // The player learns to anticipate the register crossing. Interpolate
        // a tension gesture by interval and effort, then let the ordinary
        // muscle time constants determine the motion. No audio feedback.
        constexpr int kLevels=5,kSpan=7;
        constexpr int steps[kSpan]={1,2,3,5,8,12,19};
        #include "Route.inc"
        auto& a=routes[last-52];
        int up=interval>0?1:0;
        int k=0,j=0;
        const int span=up?interval:-interval;
        const double air=d[pressure];
        while(j<kSpan-2&&span>steps[j+1])j++;
        while(k<kLevels-2&&air>a.p[k+1])k++;
        const double u=limit(double(span-steps[j])/(steps[j+1]-steps[j]),0.,1.);
        const double v=limit((air-a.p[k])/fmax(1.,a.p[k+1]-a.p[k]),0.,1.);
        auto s=a.move[k][up],t=a.move[k+1][up];
        const double delta=.001*mix(mix(s[j],s[j+1],u),mix(t[j],t[j+1],u),v);
        if(!enhanced)return {delta,up?34.:44.,0.,0.,0.,0.,0.,0.};
        // In the first-valve tube the fifth, sixth and upper resonances
        // compete for the same handful of lip positions. Coordinate a small
        // tongue gesture, aperture and damping as well as resting tension.
        if(up&&last==80){
            constexpr double lead[]={.037,.096,.106,.084,.092};
            double h=mix(lead[k],lead[k+1],v)*(.52+.48*limit((span-1.)*.214,0.,1.))+
                .012*limit((span-10.)*.1,0.,1.);
            return {h+.079798,35.391,.081118,-.272223,.08173,.277166,-.009858,-.015605};
        }
        if(up&&last==75){
            constexpr double lead[]={.056,.152,.184,.193,.192};
            double h=mix(lead[k],lead[k+1],v)*(.4+.6*limit((span-1.)*.5,0.,1.));
            return {h+.056815,34.112,.112913,-.017296,-.108476,.555588,.034736,.000057};
        }
        if(!up&&last>=57&&last<=62&&span>=8){
            double h=fmax(-.442,-.201-.0179*(span-6.));
            return {h-.019411,44.217,-.091937,-.070539,-.100927,.111639,-.071226,.039429};
        }
        return {delta,up?34.:44.,0.,0.,0.,0.,0.,0.};
    }
    void crossing(double *v,double t)const{
        if(t>160.)return;
        Reach u=movement(v);
        const double x=t/u.ms;
        const double run=(retrigger?1.:v[slurring])*smooth((1.-x)*1.84);
        const double end=v[slurring]*smooth((x-.318)*1.76)*smooth((1.69-x)*1.47);
        double size=smooth((fabs(double(interval))+.3)/8.);
        const double a=retrigger?.074:(interval>0?.044:-.049)*(.07+.93*size);
        v[hz]*=1.+u.hz*run+u.late*end;
        v[stretch]*=1.+u.stretch*run;
        v[gap]+=u.gap*run;
        v[quality]*=1.+u.q*run;
        v[pressure]*=1.+u.air*run;
        v[seal]=1.-(1.-v[seal])*(1.-u.tip*run);
        v[tongue]+=a*run;
        v[tonguePlace]+=a*.59*run;
    }

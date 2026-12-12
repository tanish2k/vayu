    // The player can recognise that the lips have landed on a different
    // mode. This small motor model only senses motion of the tissue. It
    // cannot read the outgoing audio, the pitch meter or the state of the
    // resonator. It never affects manual blowing or continuous scores.
    struct Feel {
        static constexpr int size=128, taps=9;
        // A coarse set of stroke spacings around a learned movement.
        static constexpr double ratio[taps]={.676,.77,.854,.916,1.,1.096,1.17,1.29,1.48};
        bool active=false,high=false;
        bool enhanced=true,split=false;
        int mixed=0;
#ifdef SOTTO_TRIAL
        const double* pattern=nullptr;
#endif
        double ratioDiff[taps]{},energy[taps]{},fraction[taps]{};
        int lag[taps]{},id=0,step=0;
        double samples[size]{},sum=0.,center=0.,amplitude=0.;
        int direction=0,hold=0,delay=0,start=0,tries=0,side=0;
        double distance=0.,confidence=0.,pulse=0.,power=0.;
        void arm(int n){
            *this={};
            if(n<52||n>82)return;
            // Expected time between lip strokes in 8 kHz tactile ticks.
            const double spacing=(8000./440.)*exp((69-n)*.05776226504666211);
            for(int i=0;i<taps;i++){
                double d=spacing*ratio[i];
                lag[i]=int(d);
                fraction[i]=d-lag[i];
            }
            active=true;high=spacing<10.99;
        }
        void observe(double gap){
            if(!active)return;
            sum+=gap;
            if(++step<6)return;
            const double opening=sum*(1000./6.);
            sum=0.;step=0;
            center+=.059*(opening-center);
            double v=opening-center;
            samples[id]=v;
            amplitude+=.018*(v*v-amplitude);
            for(int j=0;j<taps;j++){
                const int p=(id-lag[j])&(size-1);
                double last=mix(samples[p],samples[(p-1)&(size-1)],fraction[j]);
                ratioDiff[j]+=.018*(sq(v-last)-ratioDiff[j]);
                energy[j]+=.018*(sq(v)+sq(last)-energy[j]);
            }
            id=(id+1)&(size-1);
        }
        int error(){
            if(amplitude<.000086)return 0;
            auto diff=[this](int i){return ratioDiff[i]/(energy[i]+1.e-8);};
            double near=diff(4);
            if(near<.087)return 0;
            int k=4;
            for(int j=0;j<taps;j++)if(diff(j)<diff(k))k=j;
            const double best=diff(k);
            confidence=near-best;
            if(best>.116||confidence<.078||k==4)return 0;
            distance=ratio[k]-1.;
            return k>4?1:-1;
        }
        const double* effort()const{
#ifdef SOTTO_TRIAL
            if(pattern)return pattern;
#endif
            // The player uses a different combination of effort, compliance
            // and aperture when the registers are very close. Durations are
            // in milliseconds. The offline trials are in lab/recover.py.
            static constexpr double rise[]={.16014,39.338,.01736,-.33864,.207,.22182,.03598,-.00671};
            static constexpr double drop[]={.06655,46.495,.03490,-.13306,-.00980,.1492,-.05738,.01977};
            static constexpr double close[]={.06188,40.292,-.04883,-.09025,.10553,.36794,.03794,-.01541};
            // If the first attempt did not release the old mode, relax
            // the jaw further and put more of the movement into the tongue.
            static constexpr double second[]={.16162,40.1128,.05053,-.26251,-.02005,.40462,-.02192,-.01306};
            // Briefly open the jaw. The air continues to flow across
            // the partial tongue closure while the lips change tension.
            static constexpr double separate[]={.047,43.,.034,-.08,.11,.18,0.,0.};
            if(split)return separate;
            if(enhanced&&tries>=2)return second;
            if(side>0)return rise;
            return high?close:drop;
        }
        void response(double *v,double t,bool linked){
            pulse=0.;
            if(!active)return;
            if(t>410.||v[pressure]<16.||v[reflex]<.001){active=false;return;}
            const double open=linked?42.:fmax(53.,v[leadIn]+v[attack]*.77);
            if(t<open)return;
            // On an upper first-valve slur two modes can share the lip
            // opening. Neither period wins the wrong-register test above.
            // Require persistent irregular strokes after the valve settles.
            // Never read cup pressure or the pitch meter to make this choice.
            const bool upper=enhanced&&linked&&lag[4]<=13&&
                v[valve1]>.9&&v[valve2]<.1&&v[valve3]<.1;
            if(upper&&!tries&&t>=114.&&t<201.){
                double near=ratioDiff[4]/(energy[4]+1.e-8);
                double shortLag=ratioDiff[3]/(energy[3]+1.e-8);
                bool unstable=amplitude>.001&&near>.071&&near<.345&&shortLag<.32;
                mixed=unstable?mixed+1:0;
                if(mixed==28){
                    split=true;side=-1;tries=1;start=int(t);power=effort()[0];
                    direction=hold=delay=0;
                }
            }
            if(!start||t>start+86.){
                if(tries>=2){active=false;return;}
                split=false;
                int sign=error();
                if(!sign||sign!=direction){
                    hold=0;direction=sign;delay=0;
                }else if(++hold==19)delay=27;
                if(delay>0&&--delay==0){
                    side=direction;
                    // If pulling down has already failed in this short
                    // register, release the pull briefly and let the lip
                    // opening reseat instead of pulling harder.
                    split=upper&&high&&tries==1&&side<0;
                    if(split)side=1;
                    tries++;start=int(t);
                    power=effort()[0];
                    direction=hold=0;
                }
            }
            if(!start)return;
            const auto u=effort();
            const double z=(t-start)/u[1];
            if(z>=1.75)return;
            const double a=v[reflex]*smooth(z/.194)*smooth((1.-z)/.512);
            const double b=v[reflex]*smooth((z-.4)*1.94)*smooth((1.75-z)*1.52);
            pulse=side*(u[0]*a+u[7]*b);
            v[hz]*=1.+pulse;
            v[gap]+=u[2]*a;
            v[quality]*=1.+u[3]*a;
            v[pressure]*=1.+u[4]*a;
            v[seal]=1.-(1.-v[seal])*(1.-u[5]*a);
            v[stretch]*=1.+u[6]*a;
            v[tongue]+=side*.044*a;
        }
    } feel;

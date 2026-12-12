    // The two nasal passages are driven in parallel from the room. Each
    // meets two side cavities, then joins the common nasopharynx. Flow
    // is positive towards the player. All states share the airway clock.
    struct Nose {
        struct Sinus {
            double P{},U{},mass{},inverseC{},slope{},free{},q{};
            void set(double cc,double radius,double length){
                // Dang, Honda & Suzuki, ATR TR-H-0030 Table III, subject 4.
                // Use the stated acoustic neck length to compare to Table IV.
                double S=area(radius)*1.e-6;
                mass=rho*.001*length/(S*d);
                inverseC=bulk/(cc*1.e-6);
                double r=8.*pi*1.85e-5*.001*length/sq(S)+.0032*rho*c/S;
                slope=1./(mass+r+d*inverseC);
            }
            void attach(Cell &cell){
                free=slope*(P+mass*U);
                double scale=1./(1.+cell.res*slope);
                cell.p0=(cell.p0+cell.res*free)*scale;
                cell.res*=scale;
            }
            double update(double pressure){
                q=free-slope*pressure;
                P-=dt*inverseC*q;
                U+=inv*(q-U);
                return q;
            }
        };
        static constexpr int paired=12, common=7;
        static constexpr double length=.006;
        struct Passage {
            Cell tube[paired];
            Sinus maxillary,sphenoid;
            JetNoise valve;
            double p0{},res{},before{},flow{},pressure{},speed{};
            void set(bool right){
                // Smoothed 6 mm area profiles read in reverse from
                // Fig. 6 (subject 4). Combined area includes both sides.
                constexpr double sum[]={170,120,71,91,139,148,156,141,113,115,131,233};
                constexpr double fraction[]={.54,.59,.68,.71,.694,.679,.66,.575,.595,.51,.55,.50};
                double previous=0.;
                for(int i=0;i<paired;i++){
                    const double mm=sum[i]*(right?fraction[i]:1.-fraction[i]);
                    const double S=mm*1.e-6;
                    // Effective spreading mass at each nostril.
                    double extra=i?0.:rho*.92*sqrt(S/pi)/S;
                    // The turbinates fold the wetted boundary.
                    double folds=i<3?1.36:3.55;
                    tube[i].set(mm,length,folds,previous,31.,20600.,1.,0.,extra);
                    previous=.5*rho*length/S;
                    // Effective contraction and turning at the nasal
                    // valve. Discharge coefficient about 0.63, estimated
                    // against steady pressure versus total flow.
                    if(i==2)tube[i].quadratic=1.27*rho/sq(S);
                    if(!i)tube[i].quadratic=.29*rho/sq(S);
                }
                if(right){
                    maxillary.set(11.,1.54,4.51);
                    sphenoid.set(8.36,.98,3.91);
                }else{
                    maxillary.set(9.92,1.28,3.75);
                    sphenoid.set(5.74,1.3,2.93);
                }
            }
            void prepare(double strength,double noise){
                p0=res=0.;
                auto &v=tube[2];
                double s=v.areaMM*1.e-6;
                speed=v.q/s;
                v.drive=valve.tick(speed,sqrt(s)*.683,noise,strength*.047,.353);
                for(int i=0;i<paired;i++){
                    auto &a=tube[i];
                    a.reduce(p0,res);
                    if(i==8)maxillary.attach(a);
                    if(i==11)sphenoid.attach(a);
                    p0=a.p0;res=a.res;
                }
            }
            void tick(double u){
                for(int i=paired-1;i>=0;i--){
                    auto &a=tube[i];
                    // The side current was already eliminated in attach.
                    // Only advance the shunt state here.
                    if(i==11)sphenoid.update(a.p0-a.res*u);
                    if(i==8)maxillary.update(a.p0-a.res*u);
                    u=a.solve(u);
                }
                flow=u;
                pressure=-rho*rate*(flow-before)/(4.*pi);
                before=flow;
            }
        } left,right;
        Cell duct[common];
        JetNoise valve;
        double a{},target{},slope{},alpha{},free{},mass{},last{},velocity{},flow{},gain{};
        double bias{},pressure{},head{},res{},terminal{};
        int tail=0;
        // Connect halfway up the pharynx, 78 to 82 mm above the glottis.
        static constexpr int tap=lower+13;
        bool active=false,ready=false;
        void set(double areaMM,double strength){
            target=areaMM*1.e-6;
            if(target>1.e-11)tail=160;
            else if(tail>0)--tail;
            active=tail>0;
            gain=strength;
#ifdef SOTTO_FLUX
            // The observer needs the resting geometry before the first
            // inspiration. The pressure solver is still gated by active.
            if(!ready){
#else
            if(active&&!ready){
#endif
                ready=true;
                left.set(false);right.set(true);
                constexpr double size[]={289,247,185,169,134,121,83};
                double previous=.5*rho*length/(233.e-6);
                for(int i=0;i<common;i++){
                    duct[i].set(size[i],length,1.,previous,21.,15000.,1.,0.,0.);
                    previous=.5*rho*length/(size[i]*1.e-6);
                }
                terminal=previous;
            }
        }
        void prepare(double noiseL,double noiseR,double noiseV){
            if(!active)return;
            left.prepare(gain,noiseL);right.prepare(gain,noiseR);
            double invSum=1./(left.res+right.res);
            head=(right.res*left.p0+left.res*right.p0)*invSum;
            res=left.res*right.res*invSum;
            for(auto &e:duct){
                e.reduce(head,res);
                head=e.p0;res=e.res;
            }
            // A short port with a continuous approach to zero admittance.
            a+=.00632*(target-a);
            if(a<1.e-12)a=0.;
            double r=sqrt(a/pi),length=.0029+.94*r;
            double visc=8.*1.85e-5*length/(r*r+1.e-10);
            mass=(rho*length+terminal*a)/d;
            slope=1./(mass+visc+rho*fabs(velocity)+res*a);
            double noise=valve.tick(velocity,.00012+1.41*r,noiseV,gain*.068,.31);
            bias=head+noise+last*mass+.5*rho*velocity*fabs(velocity);
            alpha=slope*a;
            free=alpha*bias;
        }
        void attach(Cell &x){
            double scale=1./(1.+x.res*alpha);
            x.p0=(x.p0+x.res*free)*scale;
            x.res*=scale;
        }
        double tick(double p){
            velocity=slope*(bias-p);
            last+=inv*(velocity-last);
            flow=a*velocity;
            double u=flow;
            for(int i=common-1;i>=0;i--)u=duct[i].solve(u);
            double l=(left.p0-right.p0+right.res*u)/(left.res+right.res);
            left.tick(l);right.tick(u-l);
            pressure=left.pressure+right.pressure;
            return flow;
        }
    } nose;

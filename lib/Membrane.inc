    // An alternative coupled lip valve. The two lips are independent
    // compliant surfaces. Positive local y opens the slit on both sides.
    // X is the downstream displacement of the tip from the joint, in m.
    double film{},mouthFlow{},storage{},dynamic{},touchForce{},openFraction{};
    double tissuePower{},jetPower{},portPower{},recovered{},elasticLoad{};
    struct Degree {
        // Half-step velocity = free + up * Pmouth - down * Pcup.
        double free,up,down,A,B,M,K,R,compliance;
        void set(double m,double omega,double q,double a,double b,double beta,double z,
                 double v,double excursion,double f=0.){
            A=a;B=b;M=m;
            double k=m*omega*omega;
            R=m*omega/q;
            double h=beta*z*z;
            K=k*(1.+3.*h);
            // Passive end range. Collagen and surrounding tissue enter
            // gradually on lengthening. This cubic extension is outside
            // the fitted small-amplitude range. Coefficient is estimated.
            double excess=fabs(z)-excursion;
            if(excess>0.){
                double stiff=1.92e9*excess*excess;
                f-=copysign(stiff*excess,z);
                K+=3.*stiff;
                R+=1.21*sqrt(3.*stiff*m);
            }
            double d=2.*rate*m;
            compliance=1./(d+R+.5*dt*K);
            free=(d*v-k*z*(1+h)+f)*compliance;
            up=A*compliance;down=B*compliance;
        }
        double advance(double pm,double pc,double &q,double &v){
            double u=free+up*pm-down*pc;
            q+=dt*u;
            v=2.*u-v;
            return u;
        }
    };
    double coupled(const Embouchure &e,const Tract &tr,const Cup &cu){
        Degree x1,y1,x2,y2;
        double width=e.width*.001,depth=.001*e.depth,h=e.thick*.001;
        double restGap=.0005*e.relax,restX=.001*e.lean;
        double g=top.y+bottom.y;
        double mid=g+.5*dt*(top.vy+bottom.vy);
        // Approximate occluded width under a parabolic arch.
        double sag=e.arch*.001;
        double extent=fmax(0.,mid);
        double span=extent<sag?sqrt(extent/sag):1.;
        slit=width*span*(extent-fmin(sag,extent)/3.);
        const double opening=smooth((mid+5.e-6)/44.e-6);
        openFraction=opening*span;
        double chamber=.5*h*width*openFraction*e.channelArea;
        // A short-lived meniscus can bridge the mouth after compression.
        // Line force is of order 2 sigma times wetted length. This is a
        // phenomenological term. The nominal surface tension is 0.052 N/m.
        double tension=.104*width*e.wet;
        double wetting=1.-smooth((g+2.e-5)/3.7e-5);
        film+=dt*((1.-film)*wetting/.00042-film*smooth((mid-2.e-5)/7.e-5)/.00011);
        double sticky=tension*film*exp(-fmax(0.,g)*20000.);
        auto prepare=[&](const Lip &lip,double slope,Degree &x,Degree &y){
            double freq=e.hz*slope;
            // Effective tip mass for center-of-mass motion at half speed.
            double m=1.5*e.weight/(16.*pi*pi*freq);
            double ax=.5*width*e.pivot*(depth-lip.y);
            double ay=.5*width*e.pivot*lip.x;
            double b=e.recruit/(depth*depth);
            x.set(m*e.axialMass,2.*pi*freq*e.roll,e.quality,ax,ax,b,lip.x-restX,lip.vx,.00154+.165*depth);
            y.set(m,2.*pi*freq*e.stretch,e.quality,ay,ay-chamber,b*2.,
                  lip.y-restGap,lip.vy,.00082+.117*depth,-sticky+dynamic*chamber);
        };
        prepare(top,1.+.42*e.symmetry,x1,y1);
        prepare(bottom,1.-.58*e.symmetry,x2,y2);
        // Contact exerts equal normal force on each surface. Eliminate
        // the one relative direction by a rank-one update.
        const double rounding=.000012;
        double d=sqrt(g*g+rounding*rounding);
        double compression=.5*(d-g);
        double tangent=compression/d;
        double k=6.*e.contact*y1.K*y2.K/(y1.K+y2.K);
        double m=y1.M*y2.M/(y1.M+y2.M);
        double damping=.96*sqrt(k*m)*tangent;
        double Z=damping+.5*dt*tangent*k;
        double h1=y1.compliance,h2=y2.compliance;
        double inv=1./(1.+Z*(h1+h2));
        double force=(k*compression-Z*(y1.free+y2.free))*inv;
        double shiftUp=Z*(y1.up+y2.up)*inv;
        double shiftDown=Z*(y1.down+y2.down)*inv;
        y1.free+=h1*force;y2.free+=h2*force;
        y1.up-=h1*shiftUp;y2.up-=h2*shiftUp;
        y1.down-=h1*shiftDown;y2.down-=h2*shiftDown;
        // Mechanical admittance seen from the two fluid ports. Using the
        // same areas for force and flow preserves their work conjugacy.
        double u0=0.,v0=0.,aa=0.,ab=0.,bb=0.;
        auto project=[&](const Degree &r){
            u0+=r.A*r.free;v0+=r.B*r.free;
            aa+=r.A*r.up;ab+=r.A*r.down;bb+=r.B*r.down;
        };
        project(x1);project(x2);project(y1);project(y2);
        double za=tr.res,zb=cu.res;
        double a=1.+za*aa,b=za*ab,g1=zb*ab,d1=1.+zb*bb;
        double determinant=1./(a*d1-b*g1);
        double r1=tr.p0-za*u0,r2=cu.p0+zb*v0;
        double p=(d1*r1+b*r2)*determinant;
        double q=(g1*r1+a*r2)*determinant;
        double r=(d1*za-b*zb)*determinant;
        double s=(a*zb-g1*za)*determinant;
        // Here Pm = p - r * Ujet, Pc = q + s * Ujet. Solve the
        // dissipative flow law for the contracted jet at the midpoint.
        double vena=slit*e.contraction;
        double ratio=limit(vena/.00023,0.,.85);
        double recovery=rho*ratio*(1.-ratio);
        double K=.5*rho-recovery;
        double U=0.;
        if(vena>1.e-11){
            double height=slit/(width*span);
            double acc=rho*h*rate;
            double visc=12.*1.84e-5*h/(height*height+1.e-12);
            double lin=acc+visc+(r+s)*vena;
            double f=p-q+noiseForce+acc*speed;
            U=2.*f/(lin+sqrt(lin*lin+4.*K*fabs(f)));
        }
        speed=U;jet=U*vena;
        double pm=p-r*jet,pc=q+s*jet;
        drop=pm-pc;
        dynamic=-recovery*U*fabs(U);
        channel=pc+dynamic;
        double vx1=x1.advance(pm,pc,top.x,top.vx);
        double vy1=y1.advance(pm,pc,top.y,top.vy);
        double vx2=x2.advance(pm,pc,bottom.x,bottom.vx);
        double vy2=y2.advance(pm,pc,bottom.y,bottom.vy);
        gap=top.y+bottom.y;
        sweep=x1.A*vx1+x2.A*vx2+y1.A*vy1+y2.A*vy2;
        storage=chamber*(vy1+vy2);
        mouthFlow=jet+sweep;
        flow=mouthFlow-storage;
        touchForce=force-shiftUp*pm+shiftDown*pc;
        tissuePower=sweep*drop+pc*storage;
        jetPower=jet*drop;
        portPower=pm*mouthFlow-pc*flow;
        return flow;
    }

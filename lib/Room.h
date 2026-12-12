// Included from Studio.h. Direct source paths, six image sources, shoulder
// and wall reflections, and a diffuse decay. Every path uses metres.
struct Ray {
    double x,y,z;
    double norm()const{return sqrt(x*x+y*y+z*z);}
    Ray operator+(Ray d)const{return {x+d.x,y+d.y,z+d.z};}
    Ray operator*(double a)const{return {x*a,y*a,z*a};}
    double dot(Ray r)const{return x*r.x+y*r.y+z*r.z;}
};
struct LowShelf {
    double x{},y{};
    double shape(double signal,double alpha,double high){
        double low=alpha*(signal+x)+(1.-2*alpha)*y;
        x=signal;y=low;
        return low+high*(signal-low);
    }
};
struct Beam {
    // Fit of three low-shelf time scales to broad-band radiation patterns.
    // Angular chord u=2 sin(theta/2). The independent variable is ka.
    // Scaling with radius outside the calibration set is an approximation.
    double a[3]{},cosine{};
    void set(double radius,double cosTheta){
        cosine=cosTheta;
        double u=sqrt(fmax(0.,2.-2.*limit(cosTheta,-1.,1.)));
        double r=2.*48000*radius/c;
        a[0]=1./(1.+r*5.42153*pow(u,2.5));
        a[1]=1./(1.+r*.2502*pow(u,2.47995));
        a[2]=1./(1.+r*.65311*pow(u,1.09731));
    }
};
struct Ear {
#ifdef SOTTO_RECITAL
    bool finite=false;
#endif
    LowShelf b[3],shadow;
    double path{},level{},high{},target{};
    void position(double metres,double gain,double pan,bool initial){
        // Rigid-sphere first arrival. The opposite ear sees a diffracted path.
        constexpr double head=.086;
        pan=limit(pan,-1.,1.);
        double extra=pan>0?-head*pan:-head*asin(pan);
#ifdef SOTTO_RECITAL
        if(finite){
            // Finite-distance Woodworth geometry. Trace the direct ray
            // up to grazing incidence, then the tangent and surface arc.
            const double rim=head/metres;
            const double straight=sqrt(sq(metres)+sq(head)-2.*head*metres*pan);
            const double around=sqrt(sq(metres)-sq(head))+head*(acos(pan)-acos(rim));
            extra=(pan>=rim?straight:around)-metres;
            // The two ears see slightly different incident directions.
            pan=(pan*metres-head)/straight;
        }
#endif
        target=limit((metres+extra)*48000./c,3.,4088.);
        if(initial)path=target;
        level=gain/(metres+extra*.72);
        high=limit(1.+.805*pan,.18,1.805);
    }
    double sample(const Delay<4096> &signal,const Beam &d){
        path+=.0037*(target-path);
        double s=signal.read(path);
        if(d.a[0]<1.)s=b[0].shape(s,d.a[0],.73308);
        if(d.a[1]<1.)s=b[1].shape(s,d.a[1],.09269);
        if(d.a[2]<1.)s=b[2].shape(s,d.a[2],.29511);
        // Low-order spherical head shadow with corner c/(pi*head).
        return level*shadow.shape(s,.077366,high);
    }
};
struct Path {
    Beam beam;
    Ear left,right;
    double l{},r{},damp{};
    void set(Ray pos,Ray axis,double radius,double gain,double absorp,bool init){
        double m=fmax(.30,pos.norm());
        beam.set(radius,-axis.dot(pos)/m);
        left.position(m,gain,-pos.x/m,init);
        right.position(m,gain,pos.x/m,init);
        damp=absorp;
    }
    void tick(const Delay<4096> &signal){
        l+=damp*(left.sample(signal,beam)-l);
        r+=damp*(right.sample(signal,beam)-r);
    }
};
struct LimitStereo {
    // A 1 ms lookahead. Smooth 0.5 ms of gain changes, retaining the gain
    // through the peak before a slow recovery. Below the ceiling it is a delay.
    Delay<128> a,b,attenuation;
    double sum{},reduce{};
    double ceiling[128]{};
    unsigned expires[128]{},clock=0,head=0,tail=0;
    void tick(double l,double r,double peak,float *stereo){
        double g=peak>.75?1.-.75/peak:0;
        // Sliding maximum. Every sample must remain in the window until
        // its delayed output has passed, including a series of nearby peaks.
        while(head!=tail&&expires[head]==clock)head=(head+1)&127;
        while(head!=tail&&ceiling[(tail-1)&127]<=g)tail=(tail-1)&127;
        ceiling[tail]=g;expires[tail]=clock+54;
        tail=(tail+1)&127;++clock;
        reduce=fmax(ceiling[head],reduce-.00074*fmin(1.-reduce,reduce));
        sum+=reduce-attenuation.tap(24);
        attenuation.write(reduce);
        a.write(l);b.write(r);
        double m=limit(1.-sum/24.,0,1);
        stereo[0]=float(a.tap(49)*m);
        stereo[1]=float(b.tap(49)*m);
    }
};
// An extended vibrating area. A one-pole approximation to the spread
// of travel times across each surface attenuates the shortest wavelengths.
struct SurfacePath {
    Delay<4096> wave;
    Path front,floor;
    double spread{};
    void locate(Ray center,Ray axis,double radius,bool initial){
        front.set(center,axis,radius,1.,1.,initial);
        center.y=-2.32-center.y;
        floor.set(center,axis,radius,.62,.49,initial);
    }
    void emit(double a,double b,double &l,double &r,double &e,double &f){
        // Forgetting time about 33 microseconds, one centimetre of travel.
        spread+=.268*(a-spread);spread+=.268*(b-spread);
        wave.write(spread);
        front.tick(wave);floor.tick(wave);
        l+=front.l;r+=front.r;e+=floor.l;f+=floor.r;
    }
};
struct Studio {
#ifdef SOTTO_RECITAL
    bool finite=false;
    Path shoulderBell,shoulderFace;
    void nearField(bool on){
        finite=on;
        auto use=[on](Path &p){p.left.finite=p.right.finite=on;};
        use(direct);use(mouth);use(metal);use(metalReturn);
        use(shoulderBell);use(shoulderFace);
        use(cheeks.front);use(cheeks.floor);use(neck.front);use(neck.floor);
        for(auto &h:early)use(h);
        for(auto &h:airReturn)use(h);
    }
#endif
    Delay<4096> bell,breath,chassis,directional;
    Delay<4096> field[8];
    double damp[8]{},g[8]{},peak{};
    Path direct,mouth,metal,early[8],airReturn[3],metalReturn;
    LimitStereo safety;
    SurfacePath cheeks,neck;
    double hp{},axisHP{},motion1{},motion2{},motion3{};
    double sourceAngle{},radius{},directMetres{},mouthMetres{};
    bool initial=true;
    int countdown=0;
    static constexpr int size[8]={797,991,1217,1423,1627,1933,2207,2521};
    void pose(double distance,double aperture,double foldedLength,double side,double direction,double movement,
              double gesture,double gesture2,double roomWidth,double rt60){
        // Slow torso motion only. No acoustic pitch or pressure is tracked.
        motion1+=.009*(gesture-motion1);
        motion2+=.014*(gesture2-motion2);
        motion3+=.024*(motion1-motion3);
        if(--countdown>0&&!initial)return;
        countdown=5;
        double alpha=side*pi/180.+movement*.024*motion3;
        double beta=direction*pi/180.+movement*(.052*motion3+.027*motion2);
        double d=distance+movement*(.006*motion3+.003*motion2);
        sourceAngle=beta;radius=aperture;
        Ray s={d*sin(alpha),-.045,d*cos(alpha)};
        Ray axis={sin(beta-alpha),0,-cos(beta-alpha)};
        Ray human=s+axis*(-foldedLength);
        human.y+=.092;
        directMetres=s.norm();mouthMetres=human.norm();
        direct.set(s,axis,aperture,1.,1.,initial);
        mouth.set(human,axis,.009,1.49,1.,initial);
        cheeks.locate(human+axis*(-.049),axis,.049,initial);
        neck.locate(human+axis*(-.093)+Ray{0,-.091,0},axis,.06,initial);
#ifdef SOTTO_RECITAL
        if(finite){
            // Local image beneath the listener. An effective shoulder
            // plane with a soft, lossy return, separate from the room.
            auto mirror=[](Ray p){p.y=-.38-p.y;return p;};
            shoulderBell.set(mirror(s),axis,aperture,.107,.39,initial);
            shoulderFace.set(mirror(human),axis,.009,.151,.34,initial);
        }
#endif
        Ray frame=s+axis*(-.47*foldedLength);
        metal.set(frame,axis,.0018,1.,1.,initial);
        // Image sources. The listener looks along +Z, X points to the right.
        // Avoid a virtual wall passing through a player at an extreme position.
        double w=fmax(roomWidth,2*fmax(fabs(s.x),fabs(human.x))+1.31);
        double front=fmax(roomWidth*.846,fmax(s.z,human.z)+.83);
        double back=roomWidth*.473;
        double ceiling=1.48+.125*(roomWidth-3.2);
        auto image=[&](Path& path,Ray p,int i,double gain,double a,double rad){
            Ray n=axis;
            switch(i){
                case 0: p.y=-2.32-p.y;n.y=-n.y;break;
                case 1: p.x=-w*.949-p.x;n.x=-n.x;break;
                case 2: p.x=w*1.051-p.x;n.x=-n.x;break;
                case 3: p.y=2*ceiling-p.y;n.y=-n.y;break;
                case 4: p.z=2*front-p.z;n.z=-n.z;break;
                case 5: p.z=-2*back-p.z;n.z=-n.z;break;
                case 6: p.z=-2*back-p.z;p.x=-w*.949-p.x;n.x=-n.x;n.z=-n.z;break;
                case 7: p.z=-2*back-p.z;p.x=w*1.051-p.x;n.x=-n.x;n.z=-n.z;break;
            }
            path.set(p,n,rad,gain,a,initial);
        };
        constexpr double gain[]={.73,.73,.68,.57,.63,.74,.45,.47};
        constexpr double absorb[]={.48,.67,.54,.41,.38,.62,.36,.37};
        for(int i=0;i<8;i++){
            image(early[i],s,i,gain[i],absorb[i],aperture);
            g[i]=exp(-6.907755279*size[i]/(48000.*rt60));
        }
        image(metalReturn,frame,0,.63,.63,.0018);
        image(airReturn[0],human,0,.64,.55,.009);
        image(airReturn[1],human,1,.56,.45,.009);
        image(airReturn[2],human,2,.61,.48,.009);
        initial=false;
    }
    void tick(double sound,double air,double distance,double wet,double level,float *stereo,double mechanism=0.,bool custom=false,double toListener=0.,double c1=0.,double c2=0.,double n1=0.,double n2=0.){
        // Direct air and aperture radiation are spatially separate sources.
        hp+=.0049*(sound-hp);
        bell.write(sound-hp);breath.write(air);
        if(custom){
            axisHP+=.0049*(toListener-axisHP);
            directional.write(toListener-axisHP);
            // The worker already integrated the spherical waves at this angle.
            for(double &a:direct.beam.a)a=1.;
            direct.tick(directional);
        }else direct.tick(bell);
        mouth.tick(breath);
        chassis.write(mechanism);
        metal.tick(chassis);metalReturn.tick(chassis);
        double l=direct.l+mouth.l+metal.l,r=direct.r+mouth.r+metal.r;
#ifdef SOTTO_RECITAL
        if(finite){
            shoulderBell.tick(bell);shoulderFace.tick(breath);
            l+=shoulderBell.l+shoulderFace.l;
            r+=shoulderBell.r+shoulderFace.r;
        }
#endif
        double a=metalReturn.l,b=metalReturn.r,sum=0;
        cheeks.emit(c1,c2,l,r,a,b);neck.emit(n1,n2,l,r,a,b);
        double in[8];
        for(int j=0;j<8;j++){
            auto &h=early[j];h.tick(bell);
            a+=h.l;b+=h.r;
            in[j]=.5*(h.l+h.r);
            if(j<3){
                auto &f=airReturn[j];f.tick(breath);
                a+=f.l;b+=f.r;in[j]+=.5*(f.l+f.r);
            }
            damp[j]+=.57*(field[j].tap(size[j])-damp[j]);
            sum+=damp[j];
        }
        in[0]+=.5*(metalReturn.l+metalReturn.r);
        // Orthogonal Householder reflection, path-dependent pressure decay.
        for(int j=0;j<8;j++)field[j].write((j&1?.78:-.78)*in[j]+(damp[j]-.25*sum)*g[j]);
        double lateL=damp[0]+damp[3]-damp[5]+damp[6];
        double lateR=damp[1]-damp[2]+damp[4]+damp[7];
        l=level*(l+wet*(a+.85*lateL));
        r=level*(r+wet*(b+.85*lateR));
        double hot=fmax(fabs(l),fabs(r));
        peak=fmax(hot,peak*.99970);
        safety.tick(l,r,hot,stereo);
    }
};

// Included inside the sotto namespace by Pipe.h.
// Delay rows implement a mesh of unequal cylindrical sections.
// At each junction, pressure and total volume velocity are continuous.
template<int N,int Step>
struct Mesh {
    double forward[Step][N]{},back[Step][N]{},reflect[N]{};
    double first{},last{},dist{};
    int slot=0;
    void profile(const double *knots,const double *radii,int count){
        int j=0;
        double prev=0;
        dist=0;
        for(int i=0;i<N;i++){
            double x=Step*(i+.5);
            while(j+1<count-1&&x>knots[j+1])j++;
            double r=mix(radii[j],radii[j+1],(x-knots[j])/(knots[j+1]-knots[j]));
            if(!i) first=r;
            else reflect[i-1]=(sq(prev)-sq(r))/(sq(prev)+sq(r));
            prev=r;dist+=Step*c/(rate*r);
        }
        last=prev;
    }
    double toLeft()const{return back[slot][0];}
    double toRight()const{return forward[slot][N-1];}
    void tick(double fromLeft,double fromRight){
        double *f=forward[slot],*b=back[slot];
        double v=f[0];
        f[0]=fromLeft;
        for(int i=0;i<N-1;i++){
            double l=b[i+1],d=reflect[i]*(v-l);
            b[i]=l+d;
            double w=f[i+1];
            f[i+1]=v+d;
            v=w;
        }
        b[N-1]=fromRight;
        slot=(slot+1)%Step;
    }
    double pressureAt(int j)const{return forward[slot][j]+back[slot][j];}
};
struct Valve {
    // The two paths meet at power-normalized three-port junctions.
    // The unselected path reflects, with losses. Mid stroke attenuates both.
    Delay<16> shortL,shortR;
    Delay<512> longL,longR;
    Loss lp,rp;
    double l1{},l2{},r1{},r2{},toLeft{},toRight{};
    double pos{},p0{},p1{},len{},lenTarget{},pinch{},branch{};
    static constexpr double direct=7.;
    void set(double ext,double bore,double loss,double h){
        lenTarget=direct+ext*rate/c;
        if(!len)len=lenTarget;
        p1=h;
        lp.set(ext,bore,loss);rp.set(ext,bore,loss);
    }
    void read(){
        len+=.009*(lenTarget-len);
        pos+=.007*(p1-pos);
        if(pos<1e-8)pos=0;
        if(pos>1-1e-8)pos=1;
        double a=smooth(pos);
        p0=sqrt(1.-a);branch=sqrt(a);
        pinch=1.-1.48*a*(1.-a);
        l1=shortL.tap(7); r1=shortR.tap(7);
        l2=lp.process(longL.read(len));r2=rp.process(longR.read(len));
        toLeft=pinch*(p0*l1+branch*l2);
        toRight=pinch*(p0*r1+branch*r2);
    }
    void tick(double fromLeft,double fromRight){
        double x=pinch*fromLeft,y=pinch*fromRight;
        double dl=.86*(branch*l1-p0*l2);
        double dr=.86*(branch*r1-p0*r2);
        shortR.write(p0*x+branch*dl);
        longR.write(branch*x-p0*dl);
        shortL.write(p0*y+branch*dr);
        longL.write(branch*y-p0*dr);
    }
};
struct Horn {
    Mesh<20,3> lead;
    Mesh<80,2> flare;
    Loss leadF,leadB,flareF,flareB;
    Valve valves[3];
    double rl{},rb{},entrance{},bellZ{},straightIn{},leadEnd{},reflected{},returning{},dipole{};
    static constexpr double fixed=241*c/rate;
    void set(const Body &b){
        const double p[]={0,12,26,46,60};
        const double l[]={b.profile[0],b.profile[1],b.profile[2],b.profile[3],b.radius};
        const double q[]={0,32,67,99,121,139,150,156,160};
        const double r[]={b.radius,b.profile[4],b.profile[5],b.profile[6],b.profile[7],b.profile[8],b.profile[9],b.profile[10],b.profile[11]};
        lead.profile(p,l,5);flare.profile(q,r,9);
        entrance=rho*c/area(lead.first);bellZ=rho*c/area(flare.last);
        rl=(sq(lead.last)-sq(b.radius))/(sq(lead.last)+sq(b.radius));
        rb=(sq(b.radius)-sq(flare.first))/(sq(b.radius)+sq(flare.first));
        leadF.set(lead.dist,1,b.loss);leadB.set(lead.dist,1,b.loss);
        flareF.set(flare.dist,1,b.loss);flareB.set(flare.dist,1,b.loss);
        for(int i=0;i<3;i++)valves[i].set(b.extra[i],b.radius,b.loss,b.valves[i]);
    }
    double prepare(double fwd,Radiation &rad,double &exitFlow){
        for(auto &v:valves)v.read();
        double t=flareB.process(flare.toLeft()),s=valves[2].toRight;
        double delta=rb*(s-t);
        double end=flare.toRight();
        reflected=rad.process(end);
        exitFlow=(end-reflected)/bellZ;
        // Kirchhoff aperture approximation, axial pressure-gradient term.
        // The sum of the two waves represents pressure, the difference velocity.
        dipole=(end+reflected)/bellZ;
        flare.tick(flareF.process(s+delta),reflected);
        valves[2].tick(valves[1].toRight,t+delta);
        valves[1].tick(valves[0].toRight,valves[2].toLeft);
        valves[0].tick(fwd,valves[1].toLeft);
        leadEnd=leadF.process(lead.toRight());
        returning=leadB.process(lead.toLeft());
        return valves[0].toLeft;
    }
    double send(double fromCup,double backward){
        double d=rl*(leadEnd-backward);
        lead.tick(fromCup,backward+d);
        straightIn=leadEnd+d;
        return straightIn;
    }
};

// Included inside the sotto namespace by Pipe.h.
// Delay rows implement a mesh of unequal cylindrical sections.
// At each junction, pressure and total volume velocity are continuous.
template<int N,int Step>
struct Mesh {
    double forward[Step][N]{},back[Step][N]{},reflect[N]{},radial[N]{};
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
            radial[i]=r;prev=r;dist+=Step*c/(rate*r);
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
#include "Valve.h"
#include "Lining.h"
struct Horn {
    Mesh<20,3> lead;
    Mesh<80,2> flare;
    Mesh<87,1> branch;
    Bell bell;
    bool exterior=false,lined=false;
    Mesh<80,1> entranceMesh;
    Lined<80> front;
    Lined<87> rear;
    double leadPressure(int j)const{return lined?entranceMesh.pressureAt(4*j+1):lead.pressureAt(j);}
    double pressureAt(int j)const{
        if(!exterior)return flare.pressureAt(j*80/48);
        double x=160.*(j+.5)/48.;
        return x<87?branch.pressureAt(int(x)):bell.along(x);
    }
    Loss leadF,leadB,flareF,flareB;
    Valve valves[3];
    // Public indexing always follows the player's hand. The tuning
    // slide can feed either end of the valve block.
    static constexpr int portIndex(int i){
#ifdef SOTTO_RETURN_LEAD
        return 2-i;
#else
        return i;
#endif
    }
    Delay<1024> afterF,afterB;
    Loss postF,postB;
    double post{},postTarget{};
    bool fresh=true;
    double rl{},rb{},entrance{},bellZ{},straightIn{},leadEnd{},reflected{},returning{},dipole{};
    static constexpr double fixed=241*c/rate;
    // Station is defined in the original normalized coordinates. Keeping
    // that definition preserves the requested position of the rear crook.
    double reference()const{return lined?261*c/rate:fixed;}
#ifdef SOTTO_DRILLED
    Ferrule links[2];
    double rigid()const{return reference()-21.*c/rate+Drilling::length;}
    static constexpr double block=Drilling::length*rate/c;
#else
    double rigid()const{return reference();}
    static constexpr double block=21.;
#endif
    void set(const Body &b){
        exterior=b.exterior;lined=b.lining&&exterior;
#ifdef SOTTO_TURNED
        if(exterior)bell.reference(b.profile+5,fresh);
#else
        if(exterior)bell.reference(b.profile[5],fresh);
#endif
#ifdef SOTTO_DRILLED
        for(int j=0;j<2;j++)links[j].set(j,b.radius,b.loss);
#endif
        postTarget=fmax(0.,b.length-reference()-.04)*(1.-b.station)*rate/c;
        if(fresh){post=postTarget;fresh=false;}
        postF.set(fmax(0.,postTarget-1)*c/rate,b.radius,b.loss);
        postB.set(fmax(0.,postTarget-1)*c/rate,b.radius,b.loss);
        const double p[]={0,12,26,46,60};
        const double l[]={b.profile[0],b.profile[1],b.profile[2],b.profile[3],b.radius};
        const double q[]={0,32,67,99,121,139,150,156,160};
        const double r[]={b.radius,b.profile[4],b.profile[5],b.profile[6],b.profile[7],b.profile[8],b.profile[9],b.profile[10],b.profile[11]};
        lead.profile(p,l,5);flare.profile(q,r,9);
        if(exterior){
            branch.profile(q,r,4);
            // Match the pressure wave normalized to the inlet disk area.
            double prev=mix(r[2],r[3],18.5/32.);
            branch.last=mix(r[2],r[3],20./32.);
            branch.radial[86]=branch.last;
            branch.reflect[85]=(sq(prev)-sq(branch.last))/(sq(prev)+sq(branch.last));
        }
        entrance=rho*c/area(lead.first);bellZ=rho*c/area(flare.last);
        rl=(sq(lead.last)-sq(b.radius))/(sq(lead.last)+sq(b.radius));
        double entry=exterior?branch.first:flare.first;
        rb=(sq(b.radius)-sq(entry))/(sq(b.radius)+sq(entry));
        leadF.set(lead.dist,1,b.loss);leadB.set(lead.dist,1,b.loss);
        flareF.set(flare.dist,1,b.loss);flareB.set(flare.dist,1,b.loss);
        if(lined){
            // Shank plus four leadpipe segments. The exposed receiver bore
            // replaces the first millimetres of pipe. Use the volume of the
            // uncovered fraction of each cell as the gap moves through it.
            const double xp[]={0,10.,19.,19.,34.25,49.5,64.75,80.};
            const double rp[]={l[0],l[1],l[2],b.venturi,b.leadQuarter,l[3],b.leadTip,b.radius};
            entranceMesh.profile(xp,rp,8);
            double gap=b.receiver*rate/c;
            for(int j=19;j<=20;j++){
                double t=limit(gap-(j-19),0.,1.);
                double &rr=entranceMesh.radial[j];
                double sleeve=fmax(1.165*b.venturi,l[2]+.00083);
                double old=rr;
                rr=sqrt(mix(sq(rr),sq(sleeve),t));
                entranceMesh.dist+=c/rate*(1./rr-1./old);
            }
            entrance=rho*c/area(entranceMesh.first);
            rl=(sq(entranceMesh.last)-sq(b.radius))/(sq(entranceMesh.last)+sq(b.radius));
            lead.dist=entranceMesh.dist;
            front.set(entranceMesh,b.loss);
            rear.set(branch,b.loss);
            double last=fmax(0.,flare.dist-branch.dist);
            flareF.set(last,1,b.loss);flareB.set(last,1,b.loss);
        }
        for(int i=0;i<3;i++)valves[i].set(b.extra[i],b.radius,b.loss,b.valves[i],b.spacing,b.travelTime,i);
    }
#ifdef SOTTO_DRILLED
    void scatterBlock(double fwd,double last){
        auto &a=valves[portIndex(0)],&b=valves[portIndex(1)],&c2=valves[portIndex(2)];
        // Input at the third piston, outlet at the first. Read both ends
        // before writing either, so all waves advance by one time step.
        auto &ab=links[1],&bc=links[0];
        c2.tick(bc.forward.incident,last);
        b.tick(ab.forward.incident,bc.back.incident);
        a.tick(fwd,ab.back.incident);
        ab.push(a.toRight,b.toLeft);
        bc.push(b.toRight,c2.toLeft);
    }
#endif
    double prepare(double fwd,Radiation &rad,double &exitFlow){
        for(auto &v:valves)v.read();
        auto &a=valves[portIndex(0)],&b=valves[portIndex(1)],&c2=valves[portIndex(2)];
        double t=lined?branch.toLeft():flareB.process(exterior?branch.toLeft():flare.toLeft());
        // Move the pistons along the central bore without changing its total
        // length. Below one sample solve feed-through with the last port.
        post+=.012*(postTarget-post);
        double k=fmax(0.,1.-post);
        auto delayed=[this](const Delay<1024> &d,Loss &loss){
            if(post<1.)return post*d.tap(1);
            if(post<2.)return loss.process(mix(d.tap(1),d.tap(2),post-1.));
            return loss.process(d.read(post));
        };
        double pastF=delayed(afterF,postF),pastB=delayed(afterB,postB);
        double last=(pastB+k*(t*(1.-rb)+rb*(pastF+k*c2.right.base)))/(1.-k*k*rb*c2.right.r);
        double f=c2.right.result(last);
        double s=pastF+k*f;
        double delta=rb*(s-t);
        afterF.write(f);afterB.write(t+delta);
        if(lined){
            reflected=flareB.process(bell.send(flareF.process(branch.toRight())));
            rear.tick(branch,s+delta,reflected);
        }else if(exterior){
            reflected=bell.send(branch.toRight());
            branch.tick(flareF.process(s+delta),reflected);
        }else{
        double end=flare.toRight();
        reflected=rad.process(end);
        exitFlow=(end-reflected)/bellZ;
        // Kirchhoff aperture approximation, axial pressure-gradient term.
        // The sum of the two waves represents pressure, the difference velocity.
        dipole=(end+reflected)/bellZ;
        flare.tick(flareF.process(s+delta),reflected);
        }
#ifdef SOTTO_DRILLED
        scatterBlock(fwd,last);
#else
        double ab=ValveEnd::join(a.right,b.left),bc=ValveEnd::join(b.right,c2.left);
        c2.tick(b.right.result(bc),last);
        b.tick(a.right.result(ab),bc);
        a.tick(fwd,ab);
#endif
        leadEnd=lined?entranceMesh.toRight():leadF.process(lead.toRight());
        returning=lined?entranceMesh.toLeft():leadB.process(lead.toLeft());
        return a.toLeft;
    }
    double send(double fromCup,double backward){
        double d=rl*(leadEnd-backward);
        if(lined)front.tick(entranceMesh,fromCup,backward+d);
        else lead.tick(fromCup,backward+d);
        straightIn=leadEnd+d;
        return straightIn;
    }
};

// The mouthpiece is short. A centred finite volume chain resolves structure
// smaller than one waveguide delay without raising the global sample rate.
// Pressures sit on the knots, flows between knots. The first and final
// control volumes are half cells. Elimination works from shank to lips.
struct Bowl {
    static constexpr double d=Diffusion::d,inv=dt/d;
    static constexpr int arc=12,throat=4,N=arc+throat;
    struct Cell {
        Diffusion wall;
        double V{},M{},C{},D{},k{},friction{};
        double P{},U{},p{},u{},head{},inlet{},admit{},res{},base{},radius{},at{};
        void set(double r,double length,double inertance,double loss){
            const double gas=V/bulk;
            M=inertance/d;
            C=gas/d;
            wall.set(1./r,inertance*loss,gas*loss,M,C);
            // DC Poiseuille drag. The dispersive part is zero at DC.
            double drag=loss*8.*1.85e-5*length/(area(r)*sq(r));
            friction=drag;
            D=M+wall.series+drag;
            k=C+wall.shunt;
        }
        // p = base + res*q. The flow leaving this cell is
        // u = head + admit*p. q is the flow entering the cell.
        void prepare(double downstream,double loading,double disturbance){
            double a=M*U,b=C*P;
            wall.history(a,b);
            admit=1./(D+loading);
            head=(a+disturbance-downstream)*admit;
            res=1./(k+admit);
            base=(b-head)*res;
        }
        double advance(double q){
            p=base+res*q;
            u=head+admit*p;
            P+=inv*(p-P);
            U+=inv*(u-U);
            wall.update(u,p);
            return u;
        }
        double energy()const{
            return .5*d*(M*sq(U)+C*sq(P))+wall.energy();
        }
    } state[N+1];
    double depth{},loss{},effective{};
    static double volume(double dx,double a,double b){
        return (pi/3.)*dx*(a*a+a*b+b*b);
    }
    void set(const Body &b){
        // Smooth bowl turning into a cylindrical throat, based on the
        // scale and shape of Jackson and Scavone, POMA 54 (2024), fig. 3.
        // Scale depth after changing the contour to conserve cup volume.
        static constexpr double x[]={0.,.45,1.2,2.4,3.85,5.15,6.25,7.35,8.5,9.8,11.5,13.1,14.65};
        static constexpr double a[]={1.245,1.061,1.,.951,.86,.743,.594,.407,.262,.161,.083,.033,0.};
        double norm=0.;
        for(int i=0;i<=arc;i++){
            double t=a[i];
            double q=t+.72*b.curvature*t*(1.-t);
            state[i].radius=mix(b.throat,b.rim,q);
            if(i)norm+=volume(x[i]-x[i-1],state[i-1].radius,state[i].radius);
        }
        double scale=b.cup/norm;
        depth=scale*x[arc];
        for(int i=0;i<=N;i++){
            auto& s=state[i];
            s.V=0.;
            if(i>arc){
                s.radius=b.throat;
                s.at=depth+b.neck*((i-arc)/double(throat));
            }else s.at=scale*x[i];
            if(i){
                auto& h=state[i-1];
                double mid=.5*(s.radius+h.radius);
                double half=.5*(s.at-h.at);
                h.V+=volume(half,h.radius,mid);
                s.V=volume(half,mid,s.radius);
            }
        }
        effective=0.;
        double Z=rho*c/area(b.throat);
        for(int i=0;i<=N;i++){
            auto& m=state[i];
            double dx=i<N?state[i+1].at-m.at:0.;
            double product=m.radius*(i<N?state[i+1].radius:m.radius);
            // The integral of dx/A on the frustum is dx/(pi*r0*r1).
            m.set(sqrt(product),dx,rho*dx/(pi*product),b.loss);
            effective+=m.friction;
        }
        // Loss in the throat contraction and expansion. Keep DC and AC
        // wall loss separate. K is per dynamic head, p = K*rho*v*|v|/2.
        loss=b.separation*.5*rho/sq(area(b.throat));
        state[arc].D+=.00142*Z*b.loss;
        effective+=.00142*Z*b.loss;
    }
    void prepare(double reflection,double load,double disturbance){
        state[N].prepare(2.*reflection,load,0.);
        for(int j=N-1;j>=0;j--){
            auto &s=state[j],&t=state[j+1];
            bool seat=j==arc;
            s.prepare(t.base,t.res+(seat?loss*fabs(s.u):0.),seat?disturbance:0.);
        }
    }
    double advance(double q){
        for(auto &s:state)q=s.advance(q);
        return q;
    }
    double energy()const{
        double e=0.;
        for(auto &s:state)e+=s.energy();
        return e;
    }
};

// A passive series and shunt network at a change of bore area.
// At both ports the volume velocity points towards the bell.
// P = (pL+pR)/2, U = (UL+UR)/2
// pL-pR = D U - h, UL-UR = G P - g
// This convention makes the instantaneous power entering the junction
// exactly P(UL-UR) + U(pL-pR). History terms h and g store wall energy.
struct DiffusiveStep {
    Diffusion wall;
    double left{},right{},L{},C{},G{},D{},U{},P{},det{},a{},b{},m{},n{};
    static constexpr double d=Diffusion::d,inv=dt/d;
    void set(double rL,double rR,double length,double loss){
        left=rho*c/area(rL);
        right=rho*c/area(rR);
        double r=sqrt(rL*rR);
        double mass=rho*length/area(r),gas=length*area(r)/bulk;
        C=L=0.;
        wall.set(1./r,mass*loss,gas*loss,L,C);
        D=L+wall.series+loss*8.*1.85e-5*length/(area(r)*sq(r));
        G=C+wall.shunt;
        a=1.+.5*left*G; m=left+.5*D;
        b=1.+.5*right*G;n=right+.5*D;
        det=1./(a*n+b*m);
    }
    void scatter(double incident,double returning,double &back,double &forward){
        double h=L*U,g=C*P;
        wall.history(h,g);
        double alpha=2.*incident+.5*(h+left*g);
        double beta=2.*returning+.5*(right*g-h);
        double p=(alpha*n+beta*m)*det;
        double u=(alpha*b-beta*a)*det;
        double jump=.5*(D*u-h);
        back=p+jump-incident;
        forward=p-jump-returning;
        P+=inv*(p-P);
        U+=inv*(u-U);
        wall.update(u,p);
    }
    double energy()const{
        return wall.energy()+.5*d*(L*sq(U)+C*sq(P));
    }
};
template<int N>struct Lined {
    DiffusiveStep wall[N-1];
    void set(const Mesh<N,1> &grid,double loss){
        for(int j=0;j<N-1;j++){
            double w=(j==0||j==N-2)?1.5:1.;
            wall[j].set(grid.radial[j],grid.radial[j+1],w*c/rate,loss);
        }
    }
    void tick(Mesh<N,1> &grid,double fromLeft,double fromRight){
        double *f=grid.forward[0],*b=grid.back[0];
        double v=f[0];
        f[0]=fromLeft;
        for(int j=0;j<N-1;j++){
            double w=f[j+1];
            wall[j].scatter(v,b[j+1],b[j],f[j+1]);
            v=w;
        }
        b[N-1]=fromRight;
    }
};

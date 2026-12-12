    // A mass-orthogonal tapered beam. The three coordinates are the
    // displacement contributions at the tip (positive toward the lay).
    // Pressure force and swept volume use the same work-conjugate vector.
    struct Reed {
        #include "Flex.inc"
        double x[3]{},v[3]{};
        double height[10]{};
        bool attached=false;
        double touch{},force{},load{};
        static inline double dot(const double a[3],const double b[3]){
            return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
        }
        double displacement(int j)const{return dot(phi[j],x);}
        double gapAt(int j)const{return height[j]-displacement(j);}
    } reed;
    double bend(const Embouchure &e,const Tract &tr,const Cup &cu){
        using B=Reed;
        auto &m=reed;
        constexpr double h=dt*.5;
        double jaw=e.jaw-.4;
        double span=e.freeSpan/25.;
        // Cantilever scaling for a fixed thickness function of x/L.
        double omega=2*pi*e.hz*(1.+.33*jaw)/sq(span);
        double stiffness=e.caneK*1.e6*(1.+.54*jaw)/sq(sq(span));
        double mass=stiffness/sq(omega);
        double resistance=mass*omega*(1.+.39*jaw)/e.quality;
        double surface=e.caneArea*1.e-6*span*(1.-.23*jaw);
        restOpening=limit(e.relax-.52*jaw,-.36,1.8)*.001;
        double b[3],A[3][3];
        for(int i=0;i<3;i++){
            double z=mass*B::M[i]/h,k=stiffness*B::K[i];
            b[i]=z*m.v[i]-k*m.x[i];
            for(int j=0;j<=i;j++)A[i][j]=resistance*B::D[i][j];
            A[i][i]+=z+h*k;
        }
        // Linearize contact at a half-step prediction and add its virtual
        // work in all three coordinates. The tip is the last quadrature node.
        double open=e.facing*.001;
        double layK=e.contact*7.4e12;
        m.load=0.;
        for(int n=0;n<10;n++){
            m.height[n]=B::lay[n]*open-B::deflect[n]*(open-restOpening);
            auto &p=B::phi[n];
            double x=m.displacement(n)-m.height[n],step=h*B::dot(p,m.v);
            if(x+step<=0.)continue;
            double d=limit(x+step,0.,.00035);
            double k=layK*d*(n==9?.5:1.);
            double b0=k*(.5*d-step);
            double invM=sq(p[0])+sq(p[1])/B::M[1]+sq(p[2])/B::M[2];
            double r=h*k+.91*sqrt(mass*k/invM);
            for(int i=0;i<3;i++){
                b[i]-=p[i]*b0;
                for(int j=0;j<=i;j++)A[i][j]+=r*p[i]*p[j];
            }
            m.load+=.5*d*k*surface;
        }
        // A tongue can close the channel. During withdrawal its wet surface
        // carries the tip beyond static equilibrium until the bond breaks.
        m.touch+=.018*(e.tip-m.touch);
        double town=m.touch;
        double x=m.displacement(9);
        double demand=restOpening+.000018-.00152*(1.-town);
        double tongueK=7.5*stiffness;
        double pull=tongueK*(demand-x);
        double limitPull=e.adhesion*2180.;
        if(town<.01||pull < -limitPull)m.attached=false;
        else if(pull>0.&&town>.08)m.attached=true;
        if(m.attached){
            double r=h*tongueK+2.5*sqrt(mass*tongueK);
            for(int i=0;i<3;i++){
                b[i]+=pull;
                for(int j=0;j<=i;j++)A[i][j]+=r;
            }
        }
        m.force=m.attached?pull*surface:0.;
        // Solve A v = b + S delta_p using one symmetric factorization.
        double d0=1./A[0][0],l10=A[1][0]*d0,l20=A[2][0]*d0;
        double d1=1./(A[1][1]-l10*A[1][0]);
        double u=A[2][1]-l20*A[1][0],l21=u*d1;
        double d2=1./(A[2][2]-l20*A[2][0]-l21*u);
        auto solve=[&](const double *f,double *q){
            double x0=f[0],x1=f[1]-l10*x0,x2=f[2]-l20*x0-l21*x1;
            q[2]=x2*d2;q[1]=x1*d1-l21*q[2];q[0]=x0*d0-l10*q[1]-l20*q[2];
        };
        double gain[3],bias[3];
        solve(b,bias);solve(B::S,gain);
        double imp=tr.res+cu.res;
        double feed=1./(1.+imp*surface*B::dot(B::S,gain));
        double delta=feed*(tr.p0-cu.p0-imp*surface*B::dot(B::S,bias));
        double predicted=x+h*B::dot(B::phi[9],m.v);
        channelFlow(fmax(0.,restOpening-predicted),e,delta,imp*feed);
        drop=delta-imp*feed*jet;
        double v[3];
        for(int i=0;i<3;i++){
            v[i]=bias[i]+gain[i]*drop;
            m.x[i]=limit(m.x[i]+dt*v[i],-.0032,.0032);
            m.v[i]=limit(2.*v[i]-m.v[i],-24.,24.);
        }
        sweep=surface*B::dot(B::S,v);
        flow=sweep+jet;
        channel=cu.p0+cu.res*flow;
        caneX=m.displacement(9);caneV=B::dot(B::phi[9],m.v);
        gap=restOpening-caneX;
        top.x=top.y=0.;
        bottom.x=0.;bottom.y=gap;bottom.vy=-caneV;
        return flow;
    }

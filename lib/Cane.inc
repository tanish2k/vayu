    // Included in Generator. Positive displacement closes the reed.
    double caneX{},caneV{},restOpening{};
    void channelFlow(double height,const Embouchure &e,double delta,double impedance){
        // Effective vena width. Very narrow channels also have viscous drag.
        double width=e.width*.001;
        double chan=e.thick*.001;
        slit=width*height;
        double eff=e.vena*slit;
        if(height>.00000024){
            double z=rho*chan*rate;
            double drag=12*1.84e-5*chan/(sq(height)+1.e-12);
            double lin=z+impedance*eff+drag;
            double p=delta+noiseForce+z*speed;
            speed=2*p/(lin+sqrt(lin*lin+2*rho*fabs(p)));
        }else speed=0.;
        jet=speed*eff;
    }
    #include "Bending.inc"
    double singleReed(const Embouchure &e,const Tract &tr,const Cup &cu){
        if(e.flexion)return bend(e,tr,cu);
        // Mechanical force per effective area. Measured quantities enter as
        // areal mass, differential stiffness, moving surface and compliance.
        double load=e.jaw-.4;
        double fr=e.hz*(1.+.33*load);
        double stiffness=e.caneK*1e6*(1.+.54*load);
        double mass=stiffness/sq(2*pi*fr);
        double surface=e.caneArea*1.e-6*(1.-.23*load);
        double resistance=mass*(2*pi*fr)*(1.+.39*load)/e.quality;
        restOpening=limit(e.relax-.52*load,-.36,1.8)*.001;
        // The contact curve is a quadratic spring against the curved lay.
        // The tongue can also push directly on the outer face of the tip.
        double H=dt*.5;
        double tongue=e.tip;
        double kTouch=stiffness*14.*sq(tongue);
        double tongueForce=kTouch*(fmax(0.,restOpening)+.000022-caneX);
        double b=mass/H;
        double base=b*caneV-stiffness*caneX+tongueForce;
        double damp=resistance+kTouch*.000061;
        double impedance=tr.res+cu.res;
        double upstream=tr.p0-cu.p0;
        const double predicted=caneX+H*caneV;
        double collision=limit(predicted-restOpening,0.,.00052);
        double tangent=e.contact*3.72e11*collision;
        double drag=collision>0.?2.35*sqrt(mass*tangent):0.;
        double gain=1./(b+damp+drag+H*(stiffness+kTouch+2.*tangent));
        double bias=(base+tangent*(collision+2.*(restOpening-caneX)))*gain;
        // Eliminate the reed's velocity and swept volume against both
        // acoustic loads before solving the positive-root jet equation.
        double feed=1./(1.+impedance*surface*gain);
        double delta=feed*(upstream-impedance*surface*bias);
        double height=fmax(0.,restOpening-predicted);
        channelFlow(height,e,delta,impedance*feed);
        drop=delta-impedance*feed*jet;
        double v=bias+gain*drop;
        caneX=limit(caneX+dt*v,-.0025,.0026);
        caneV=limit(2.*v-caneV,-14.,14.);
        sweep=surface*v;
        flow=jet+sweep;
        channel=cu.p0+cu.res*flow;
        gap=restOpening-caneX;
        top.x=0.;top.y=0.;
        bottom.x=0.;bottom.y=gap;bottom.vy=-caneV;
        return flow;
    }

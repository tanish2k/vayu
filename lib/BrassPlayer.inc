    // A release co-ordinates the respiratory effort, the vibrating part of
    // the lips and the load against the rim. The pressure is non-negative.
    // Only the air path, not an amplitude multiplier, ends the note.
    void brassRelease(double* v,double t,double r){
        if(v[inhale]>.001||v[pressure]>.01){state=idle;return;}
        const double dur=v[release]*(1.+r*(.126*choice-.053*hand.w));
        if(dur<1.||t>=dur+155.){state=idle;return;}
        const double x=limit(t/dur,0.,1.);
        const double hold=1.-smooth((t-dur)/155.);
        const double mid=smooth(x/.627);
        const double tail=smooth((x-.407)/.483);
        const double k=limit(.628+.204*v[taper]+.017*r*choice,.31,.875);
        const double ease=1.-(1.-k)*mid-k*smooth((x-.514)/.486);
        const double exertion=mix(1.-smooth(x),ease,r);
        const double extra=v[support]*hold;
        const double lighten=smooth((x-.503)/.413);
        const double part=v[letGo]*lighten*hold;
        v[pressure]=effort*exertion;
        v[hz]*=1.+extra*(v[endHzA]*mid+v[endHzB]*tail)-.033*(hold-extra)*tail;
        v[gap]+=extra*(v[endGapA]*mid+v[endGapB]*tail)+.159*(hold-extra)*tail+.265*part;
        v[quality]*=1.+extra*v[endQ]*mid-.479*part;
        v[stretch]*=1.+extra*v[endStretch]*mid;
        v[lean]+=extra*v[endLean]*mid;
        v[rimForce]*=1.-r*hold*(.076*mid+.227*tail);
        v[tongue]+=r*hold*(.023*mid-.064*tail);
        v[tonguePlace]+=r*hold*(.016*mid-.066*tail);
        v[glottis]*=1.+r*hold*.118*mid;
        v[corner]+=r*hold*(.164*mid+.891*tail)+.782*part;
        v[air]*=1.+.45*part;
        v[vibrato]*=1.-r*tail;
    }
    void sustainedBrass(double* v,double t,double r){
        auto& h=hand;
        h.next();
        const double u=h.t/h.duration;
        const double pull=mix(h.from,h.to,smooth(u));
        const double aim=mix(h.at,h.aim,smooth((u-.082)/.854));
        const double accent=mix(h.from,h.to,smooth((u+.118)/.942));
        const double b=r*v[motion];
        // Change the pressure and tongue along different trajectories.
        v[pressure]*=1.+b*.668*pull;
        v[hz]*=1.+b*.446*aim;
        v[gap]+=b*(.066*pull+.293*aim);
        v[lean]+=b*(.116*accent-.41*aim);
        v[quality]*=1.+b*(.087*accent-.33*aim);
        v[rimForce]*=1.+b*(.156*pull-.44*aim);
        v[tongue]+=b*(.13*accent-.68*aim);
        v[tonguePlace]+=b*(.187*pull+.68*aim);
        v[glottis]*=1.-b*.283*pull;
        v[vibrato]*=1.+b*(1.316*accent+9.12*aim);
    }

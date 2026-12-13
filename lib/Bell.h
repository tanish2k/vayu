// The exterior calculation is done outside the audio thread. Its input is
// a plane pressure wave, not a musical pitch. Each output is a different
// physical observation of the same propagation experiment. Station 87 is
// the interface with the time-stepping part of the bore.
struct Bell {
    static constexpr int tail=640,len=448,views=25,taps=16;
#ifdef SOTTO_FLUX
    static constexpr int size=tail+(views+2*taps+6)*len;
#else
    static constexpr int size=tail+(views+taps+2)*len;
#endif
    alignas(16) static constexpr float standard[size]={
        #include "Bell.inc"
#ifdef SOTTO_FLUX
        #include "BellFlow.inc"
#endif
    };
    alignas(16) static constexpr float concert[size]={
        #include "Concert.inc"
#ifdef SOTTO_FLUX
        #include "ConcertFlow.inc"
#endif
    };
#ifdef SOTTO_TURNED
    #include "Spun.inc"
#endif
    // Mirror the ring to give the dot products a contiguous recent history.
    alignas(16) float input[2048]{};
    int head=0;
    const float *now=standard,*old=standard;
    double portion=1.,sight{},degree{},axial{},observer{};
    void install(const float *bank){
        if(bank==now)return;
        old=now;now=bank;
        portion=0.;
    }
    // Hand the same interface to the real-time and laboratory engines.
    // Custom profiles use a new field from the worker. While it is being
    // solved, retain the most recently installed load.
    const float *preset=standard;
#ifdef SOTTO_TURNED
    void reference(const double *r,bool fresh){
        if(!custom()){
           bool match=true;
           for(int i=0;i<7;i++)match=match&&fabs(r[i]-turned[i])<1.e-9;
           if(match)preset=spun;
           else preset=fabs(r[0]-.0075)<1.e-9?concert:standard;
           install(preset);
           if(fresh)portion=1.;
        }
    }
    bool custom() const {return now!=standard&&now!=concert&&now!=spun;}
#else
    void reference(double b5,bool fresh){
        if(fabs(b5-.0075)<1e-9)preset=concert;
        else if(fabs(b5-.00724)<1e-9)preset=standard;
        if(now!=standard&&now!=concert)return;
        install(preset);
        if(fresh)portion=1.;
    }
#endif
    void look(double cosine){
        sight=acos(limit(cosine,-1.,1.))*(views-1)/pi;
    }
    template<int n>
    static double dot(const float *x,const float *h){
        static_assert(n%16==0);
        #if defined(__clang__) || defined(__GNUC__)
        using Four=float __attribute__((vector_size(16)));
        auto pack=[](const float *v){
            Four f;
            __builtin_memcpy(&f,v,16);
            return f;
        };
        Four a{},b{},d{},e{};
        for(int j=0;j<n;j+=16){
            a+=pack(x+j)*pack(h+j);
            b+=pack(x+j+4)*pack(h+j+4);
            d+=pack(x+j+8)*pack(h+j+8);
            e+=pack(x+j+12)*pack(h+j+12);
        }
        auto q=(a+b)+(d+e);
        return double(q[0])+double(q[1])+double(q[2])+double(q[3]);
        #else
        double s=0.;
        for(int j=0;j<n;j++)s+=double(x[j])*h[j];
        return s;
        #endif
    }
#ifdef SOTTO_CAVITY
    #include "Cavity.inc"
#endif
    double sample(int j)const{
#ifdef SOTTO_FLUX
        // A direct wave at the inlet needs a causal response.
        if(j>=views&&j<views+4)j+=taps+2;
#endif
        int at=tail+j*len;
        const float *x=input+head;
        double p=dot<len>(x,now+at);
        if(portion<1.)p=mix(dot<len>(x,old+at),p,smooth(portion));
#ifdef SOTTO_CAVITY
        if(cavity.weights)p+=cavity.pressure(j+1);
#endif
        return p;
    }
    double send(double v){
        head=(head-1)&1023;
        input[head]=input[head+1024]=float(v);
        if(portion<1.)portion=fmin(1.,portion+dt/.031);
        double r=dot<tail>(input+head,now);
        if(portion<1.)r=mix(dot<tail>(input+head,old),r,smooth(portion));
#ifdef SOTTO_CAVITY
        if(cavity.weights){
            cavity.tick(input[head+Cavity::delay]);
            r+=cavity.pressure(0);
        }
#endif
        axial=sample(0);
        degree+=.0021*(sight-degree);
        int j=degree>=views-1?views-2:int(degree);
        observer=mix(j?sample(j):axial,sample(j+1),degree-j);
        return r;
    }
    double pressure()const{return sample(views+taps);}
    double flow()const{return sample(views+taps+1);}
    double along(double x)const{
        double d=limit(x<=99?(x-87.)/3.:4.+(x-99.)*(11./61.),0.,15.);
        int i=int(d);
        return i==15?sample(views+15):mix(sample(views+i),sample(views+1+i),d-i);
    }
};

// Included inside Bell only for the experimental build. Each conjugate
// pair stores the residual of an air resonance measured by the 2D solver.
// Drive them with the delayed incident wave. Reflection, angle, bore
// pressure and area-integrated flow all see the same ringing state.
struct Cavity {
    static constexpr int modes=48,delay=320;
    static constexpr int channels=1+views+2*taps+6;
    static constexpr int size=2*modes*(1+channels);
    const float *weights=nullptr;
    alignas(16) float re[modes]{},im[modes]{};
    // The probe can look six milliseconds into the past. Save the
    // modes at that instant so it need not truncate a ringing cavity,
    // or run a damped recurrence backwards. Never feed this into audio.
    static constexpr int frames=577;
    int which=0,cursor=0;
    alignas(16) float film[frames][2*modes]{};
    void tick(float v){
        for(int k=0;k<modes;k++){
            const float a=weights[k],b=weights[k+modes];
            const float x=re[k],y=im[k];
            re[k]=(a*x-b*y)+v;
            im[k]=b*x+a*y;
        }
        __builtin_memcpy(film[cursor],re,sizeof(re));
        __builtin_memcpy(film[cursor]+modes,im,sizeof(im));
        if(++cursor==frames)cursor=0;
    }
    double pressure(int j)const{
        const float *h=weights+2*modes*(j+1);
        return Bell::dot<modes>(re,h)+Bell::dot<modes>(im,h+modes);
    }
} cavity;

#include "../lib/Player.h"
using namespace sotto;
extern "C" void probe(const double *p, int n, float* out){
    Solver s;
    Body body;
    body.length=p[0]; body.radius=p[1]*.001;
    body.cup=p[2]*1e-6; body.throat=p[3]*.001; body.neck=p[4]*.001;body.loss=p[5];
    s.set(body);
    s.tract.set(p[6],p[7],1);
    Embouchure e={p[8],p[9],p[10],p[11],p[12],p[13],p[14],p[15],p[16]};
    for(int i=0;i<n;i++){
        double t=i*dt;
        double air=p[17]*smooth((t-.02)/p[18])*smooth(((n-i)*dt-p[20])/p[19]);
        double a=s.tick(air,e);
        auto &v=s.lips;
        if(out){
            double z[]={a, s.cup.pc, s.tract.mouth, s.tract.inlet*1000,v.jet*1000,v.sweep*1000,v.gap*1000,v.speed, v.top.x*1000,v.top.y*1000,v.bottom.x*1000,v.bottom.y*1000,s.cup.ut*1000,air};
            for(double x:z)*out++=(float)x;
        }
    }
}
extern "C" void impedance(const double *p,int n,float* out){
    Solver s;
    Body body={p[0],p[1]*.001,p[2]*1e-6,p[3]*.001,p[4]*.001,p[5]};
    s.set(body);
    for(int i=0;i<n;i++){
        s.cup.prepare(s.pipe.input());
        double a=s.pipe.send(s.cup.tick(i==0?1e-9:0));
        *out++=(float)(s.cup.pc*1e9);
        *out++=(float)(a*1e9);
    }
}

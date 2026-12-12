// Optional read-only meter at every pressure/flow pair. The quantities
// are AC pressure and flow RMS, mean pressure and flow, and the signed
// covariance (Pa * L/s = mW). A 45 ms exponential memory rejects the
// playing frequency. No measurements re-enter the acoustic loop.
struct Moments {
    static constexpr int airway=83,cups=airway,pipes=cups+17,paths=pipes+128;
    static constexpr int ports=paths+3*40,lip=ports+6,pockets=lip+1,port=pockets+4,corner=port+1,slit=corner+1,fold=slit+1,tip=fold+1,n=tip+1;
    static constexpr int count=n*5;
    // alpha = -expm1(-1/(12000*.045))
    static constexpr double rate=.0018501382321644;
    struct Data {
       double p,q,pp,qq,pq;
       void tick(double pressure,double flow){
          const double dp=pressure-p,dq=flow-q;
          p+=rate*dp;q+=rate*dq;
          pp+=rate*((1.-rate)*dp*dp-pp);
          qq+=rate*((1.-rate)*dq*dq-qq);
          pq+=rate*((1.-rate)*dp*dq-pq);
       }
    } values[n]{};
    bool enabled=false;
    void clear(){for(auto &d:values)d={};}
    void update(const Branches &s,const float *t,const float *header,float jet){
        auto *b=s.x;
        for(int j=0;j<airway;j++)values[j].tick(t[j],t[j+airway]);
        for(int j=0;j<17;j++)values[cups+j].tick(b[cup+j],b[cup+j+17]);
        for(int j=0;j<128;j++)values[pipes+j].tick(b[bores+j],b[streams+j]);
        for(int i=0;i<3;i++){
           auto *v=b+stride*i;
           for(int j=0;j<32;j++)values[paths+40*i+j].tick(v[j],v[32+j]);
           for(int j=0;j<8;j++)values[paths+40*i+32+j].tick(v[72+j],b[shortFlow+8*i+j]);
           for(int j=0;j<2;j++)values[ports+i*2+j].tick(v[64+j],b[common+i*2+j]);
        }
        values[lip].tick(b[aperture],b[summary+4]);
        for(int j=0;j<4;j++)
            values[pockets+j].tick(b[sinus+j*2],b[sinus+j*2+1]);
        // The three short openings have a pressure drop and one
        // volume velocity each. They are distinct from adjacent cells.
        values[port].tick(t[58]-t[37],header[6]);
        values[corner].tick(b[physiology+1],header[7]);
        values[slit].tick(b[physiology+1]-b[physiology],jet);
        // Pressure drop between cell centres, velocity through their
        // common face. The drop includes the two neighbouring half cells.
        values[fold].tick(t[23]-t[24],t[airway+24]);
        values[tip].tick(t[48]-t[49],t[airway+49]);
    }
    void write(float *out)const{
        for(auto &v:values){
           *out++=v.p;*out++=v.q;
           *out++=sqrt(v.pp);*out++=sqrt(v.qq);*out++=v.pq;
        }
    }
};

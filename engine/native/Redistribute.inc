// Dispersion correction on the internal nodes, optional at mesh solve
// time. ML is the row-sum mass. MC is the exactly integrated P1 mass.
// D=ML-MC is a graph Laplacian with edge weights MCij. The correction
//
//    A = inv(ML) + a inv(ML) D inv(ML)
//
// is symmetric positive definite, preserves the constant mode and is
// bounded by (1+a) inv(ML). Remove whole edges incident on any port,
// rather than just deleting rows. Then the inlet, rim and exterior
// reaction are unchanged, and each side conserves volume separately.
// Cost is paid only when constructing an impulse response.
struct Redistribution {
    double alpha{};
    bool locate{};
    int first,last,start,end,other[pins];
    double w[nodes][links],corrected[nodes],part[pins];
    void init(int inlet,int n,int ring,int count){
        first=inlet+n;last=nverts;start=ring;end=ring+count;
        if(alpha)for(int j=first;j<last;j++)for(int i=0;i<links;i++)w[j][i]=0.;
        if(!locate)return;
        const double dz=61.*c/(96000.*(pins-1));
        for(int j=0;j<pins;j++){
            double z=dz*(j+1-pins);
            int lo=probes[j],hi=lo;
            for(int k=0;k<ring;k++){
                if(pts[k].r!=0.)continue;
                double x=pts[k].z;
                if(x<=z&&(pts[lo].z>z||pts[lo].z<x))lo=k;
                if(x>=z&&(pts[hi].z<z||pts[hi].z>x))hi=k;
            }
            probes[j]=lo;other[j]=hi;
            part[j]=lo==hi?0.:(z-pts[lo].z)/(pts[hi].z-pts[lo].z);
        }
    }
    void edge(const Row& row,int a,int b,double A,double r){
        if(!alpha||a<first||b<first)return;
        // The ring and all following vertices are outside the bore. The
        // sphere has no off-diagonal correction. Keep free vertices in
        // the outside region when their entire edge lies off the sphere.
        if((a>=start&&a<end)||(b>=start&&b<end))return;
        const double mij=pi*A*(r+pts[a].r+pts[b].r)/30.;
        for(int j=0;j<row.count;j++)if(row.index[j]==b){w[a][j]+=mij;break;}
    }
    void normalize(){
        for(int j=first;j<last;j++){
            const double k=alpha/mass[j];
            for(int i=0;i<cells[j].count;i++)w[j][i]*=k;
        }
    }
    void apply(){
        for(int j=first;j<last;j++){
            const Row& r=cells[j];
            const double y=work[j];
            double x=y;
            for(int i=0;i<r.count;i++)x+=w[j][i]*(y-work[r.index[i]]);
            corrected[j]=x;
        }
        for(int i=first;i<last;i++)work[i]=corrected[i];
    }
    void read(double *out){
        for(int i=0;i<pins;i++){
            int a=probes[i],b=other[i];
            double x=speed[a]+.5*work[a];
            double y=speed[b]+.5*work[b];
            *out++=x+part[i]*(y-x);
        }
    }
} redistribution;

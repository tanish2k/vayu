// Offline capture from the production radiation solver. Use the same
// zero-phase low-pass as engine/bell/kernel.ts, before decimation to 96 kHz.
#include <math.h>
#include <vector>
static int indexIn=0,sub=0;
static std::vector<double> window;
static std::vector<int> active;
static std::vector<float> temp;
static float *store=nullptr;
static void survey(int,const double*,const double*,const double*,double);
#define SOTTO_SURVEY
#define SOTTO_FLUX
#include "../../lib/Exterior.cpp"
// The projection of the potential gradient onto vertices alone is
// one-sided at the inlet and does not conserve total flux. Retain a
// separate integral over every intervening slab for a weak constraint.
struct Weight{int index;double volume;};
static std::vector<std::vector<Weight>> slabs;
static void survey(int n,const double* v,const double* a,const double* phi,double distance){
    int count=active.size(),width=24*sub;
    const int cuts=int(slabs.size());
    for(int j=0;j<count;j++){
        int i=active[j];
        temp[j]=float(v[i]+.5*a[i]);
        temp[j+count]=float(distance*phi[i]);
    }
    // Reactions of the triangular field at the rim. Their sum is the
    // independently measured disk flow times the impedance of air.
    double sum=0.;
    for(int i=0;i<rimSize;i++){
       const auto& row=lip[i];
       double flux=-row.mass*a[i]/distance;
       for(int j=0;j<row.count;j++)flux+=distance*row.w[j]*(phi[row.index[j]]-phi[i]);
       temp[i+2*count]=float(flux);
       sum+=flux;
    }
    for(int i=cuts-1;i>=0;i--){
        double storage=0.;
        for(auto [j,m]:slabs[i])storage+=m*a[j];
        sum+=storage/distance;
        temp[2*count+rimSize+i]=float(sum);
    }
    // Sample n/sub can be nonintegral. Include rows before t=0.
    // The impulse is at work[0] and has area one fine time step.
    int last=(indexIn+2*width)/sub;
    if(last>=588)last=587;
    for(int i=(indexIn+sub-1)/sub;i<=last;i++){
        int k=indexIn-(i-24)*sub;
        float w=window[k<0?-k:k];
        float * __restrict s=store+size_t(i)*(count*2+rimSize+cuts);
        const float * __restrict p=temp.data();
        for(int j=0;j<2*count+rimSize+cuts;j++)s[j]+=w*p[j];
    }
    indexIn++;
}
extern "C" int surveyGrid(const int *p,int count,int factor,const double* filter,float* memory,int cuts,double* z,int triangles,int inside){
    ntri=triangles;
    std::vector<double> w(inside);
    slabs.assign(cuts,{});
    for(int i=0;i<cuts;i++){
        Sections::weigh(inside,z[i],z[i+1],w.data());
        for(int j=0;j<inside;j++)if(w[j])slabs[i].push_back({j,w[j]});
    }
    sub=factor;
    window.assign(filter,filter+24*sub+1);
    active.assign(p,p+count);
    temp.resize(2*count+shell+cuts);
    store=memory;
    indexIn=0;
    for(int i:active)if(i<0||i>=nodes)return -1;
    return 1;
}

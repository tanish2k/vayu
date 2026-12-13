// A read-only tap on the same integrator used to build the audio banks.
// Accumulate directly through the symmetric decimation filter so we
// never have to store all vertices at the fine time step.
#include <vector>
#include <cstddef>
static void survey(int,const double*,const double*,const double*,double);
#define SOTTO_SURVEY
#include "field.cpp"

namespace {
int position=0,ratio=0,rows=0;
std::vector<int> selected;
std::vector<float> view,kernel;
float *observations=nullptr;
}

API(observe) int observe(int count,const int *list,int factor,const double *weights,int length,float *output){
    if(count<1||count>nodes||length<1||factor<1||factor>56)return 0;
    ratio=factor;
    selected.assign(list,list+count);
    for(int i:selected)if(i<0||i>=nodes)return 0;
    kernel.assign(weights,weights+ratio*24+1);
    view.resize(2*count+shell);
    observations=output;
    position=0;
    rows=length;
    return 1;
}
static void survey(int,const double *v,const double *a,const double *phi,double scale){
    int count=int(selected.size());
    for(int j=0;j<count;j++){
        int i=selected[j];
        view[j]=float(v[i]+.5*a[i]);
        view[j+count]=float(scale*phi[i]);
    }
    // Weak velocity through the rim including the separate openings.
    // No facet crosses the metal separating the two air paths.
    int width=2*count+rimSize;
    for(int i=0;i<rimSize;i++){
        const auto &row=lip[i];
        double flux=-row.mass*a[i]/scale;
        for(int j=0;j<row.count;j++)flux+=scale*row.w[j]*(phi[row.index[j]]-phi[i]);
        view[2*count+i]=float(flux);
    }
    int end=(position+48*ratio)/ratio;
    if(end>=rows)end=rows-1;
    for(int i=(position+ratio-1)/ratio;i<=end;i++){
        int lag=position-(i-24)*ratio;
        float w=kernel[lag<0?-lag:lag];
        float *__restrict dest=observations+size_t(i)*width;
        const float *__restrict src=view.data();
        for(int j=0;j<width;j++)dest[j]+=w*src[j];
    }
    position++;
}

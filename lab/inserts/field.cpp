// Offline driver for the unmodified VĀYU wave-equation solver. Keep the
// transient beyond the normal bell-design window to measure resonators.
#define SOTTO_FLUX
#include "Exterior.cpp"

API(continueField) void continueField(int n, double *dest, const int *open) {
    // The observation disk intersects both the annulus and the bore
    // of a mute. Integrate only air, skipping metal at the rim plane.
    double area=0.;
    for(int j=0;j<rimSize;j++)aperture.weight[j]=0.;
    for(int j=1;j<rimSize;j++)if(open[j-1]){
        const double a=pts[j-1].r,b=pts[j].r;
        aperture.weight[j-1]+=(b-a)*(2*a+b)/3.;
        aperture.weight[j]+=(b-a)*(a+2*b)/3.;
        area+=b*b-a*a;
    }
    for(int j=0;j<rimSize;j++)aperture.weight[j]/=area;
    for(int i=0;i<n;i++)advance(0.,dest+i*width);
    const double r=pts[source.start+source.count-1].r;
    properties[0]=energyIn;
    properties[1]=energyOut;
    properties[2]=energyRadiated/(pi*r*r);
    properties[5]=sqrt(sections.error/sections.scale);
}

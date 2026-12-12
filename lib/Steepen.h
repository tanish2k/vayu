// Included within namespace sotto after Delay. The two travelling waves are
// independent weak simple waves. Retarded time is measured in samples.
//
// For a progressive pressure p the inviscid small-Mach equation in retarded
// time tau is p_x = (beta / rho c^3) (p^2 / 2)_tau. Let a be the distance
// measured in samples times beta / rho c^2. A primitive H with H'=p evolves
// by the upper envelope of H(y) - (y - tau)^2 / (2a). At intersecting
// characteristics the envelope selects the equal-area weak shock.
// We reconstruct cell averages with a centred slope, then difference this
// potential across a complete output cell. No point sampling of a shock.
// Boundary-layer drag and dispersion are handled by the Loss operator.
struct Progressive {
    double low{},mean{},peak{};
    double read(const Delay<2048> &line,double delay,double a){
        if(a<1.e-12)return line.read(delay);
        const int n=int(delay);
        const double frac=delay-n;
        double center=line.tap(n);
        // Two low-pass states remove the mean flow without following the
        // oscillation. A single pole introduces a measurable DC drift.
        low+=.000535*(center-low);
        mean+=.000535*(low-mean);
        // Account for a crest which is still upstream of the nominal delay.
        peak=fmax(peak*.99973,fmax(fabs(line.tap(1)-mean),fabs(center-mean)));
        // Bound work and never predict across the input. Truncation can only
        // matter in extreme bores, short paths or above the low Mach regime.
        const int cap=n>123?120:n-3;
        const int side=int(fmin(cap,1.34*peak*a+1.));
        double left=-1.e90,right=-1.e90,total=0.;
        const int start=n+side+1;
        double before=line.tap(start+1),here=line.tap(start);
        for(int j=-side-1;j<=side;j++){
            double after=line.tap(n-j-1);
            double slope=a*.5*(after-before);
            double q=a*(here-mean);
            // In cell j the potential times a is quadratic in z in [0,1].
            // The endpoints tau of the two output faces differ by one sample.
            double A=q-.5*slope,B=1.-slope;
            double d=j+frac;
            double pl=total-.5*d*d,pr=total-.5*(d-1.)*(d-1.);
            double k=A-d;
            double end=k-.5*B;
            left=fmax(left,pl+fmax(0.,end));
            right=fmax(right,pr+fmax(0.,end+1.));
            if(k>0.&&k<B)left=fmax(left,pl+.5*k*k/B);
            if(k+1.>0.&&k+1.<B)right=fmax(right,pr+.5*(k+1.)*(k+1.)/B);
            total+=q;
            before=here;here=after;
        }
        return mean+(right-left)/a;
    }
};

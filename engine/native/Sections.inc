// Read-only volume velocity along a conical or flaring bore. For an
// axial disk at z and an impermeable wall, integrated continuity gives
//
// U(z) = U(0) + integral_[z,0](dp/dt dV) / (rho c^2).
//
// Use the *same* acceleration and numerical time as the P1 solver. The
// last disk is the measured weak boundary reaction, not a plane-wave
// assumption at the bell. Each slab cuts the actual triangular mesh.
struct Sections {
   static constexpr int slabs=pins-1;
   double mass[slabs][nodes];
   int ranges[slabs][2]{},inside{};
   double error{},scale{},largest{};
   struct Corner {double z,r,q[3];};

   static Corner clip(const Corner &a,const Corner &b,double z){
      double f=(z-a.z)/(b.z-a.z);
      Corner v{};
      v.z=z;v.r=a.r+(b.r-a.r)*f;
      for(int j=0;j<3;j++)v.q[j]=a.q[j]+(b.q[j]-a.q[j])*f;
      return v;
   }
   static int cut(const Corner *p,int count,double z,bool right,Corner *out){
      int n=0;
      for(int i=0;i<count;i++){
         auto &a=p[i],&b=p[(i+1)%count];
         if(right?a.z>=z:a.z<=z)out[n++]=a;
         if((a.z>z&&b.z<z)||(a.z<z&&b.z>z))out[n++]=clip(a,b,z);
      }
      return n;
   }
   void setup(int end){
      inside=end;
      error=largest=scale=0;
      const double dz=61.*c/(96000.*slabs);
      for(int k=0;k<slabs;k++){
         for(int i=0;i<end;i++)mass[k][i]=0.;
         const double left=dz*(k-slabs),right=dz*(k+1-slabs);
         for(int h=0;h<ntri;h++){
            const auto &a=t[h].v;
            if(a[0]>=end||a[1]>=end||a[2]>=end)continue;
            const double u=pts[a[0]].z,v=pts[a[1]].z,w=pts[a[2]].z;
            if((u>=right&&v>=right&&w>=right)||(u<=left&&v<=left&&w<=left))continue;
            Corner p[6]{},q[6];
            for(int i=0;i<3;i++){
               p[i].z=pts[a[i]].z;p[i].r=pts[a[i]].r;p[i].q[i]=1.;
            }
            int n=cut(p,3,left,true,q);
            n=cut(q,n,right,false,p);
            for(int i=1;i<n-1;i++){
               const auto &x=p[0],&y=p[i],&z=p[i+1];
               const double twice=(y.z-x.z)*(z.r-x.r)-(y.r-x.r)*(z.z-x.z);
               // Exact integral on a clipped triangle of each of the
               // three original basis functions, weighted by 2 pi r.
               for(int j=0;j<3;j++){
                  double b=(x.r+y.r+z.r)*(x.q[j]+y.q[j]+z.q[j]);
                  b+=x.r*x.q[j]+y.r*y.q[j]+z.r*z.q[j];
                  mass[k][a[j]]+=twice*b*(pi/12.);
               }
            }
         }
         ranges[k][0]=end;ranges[k][1]=0;
         for(int i=0;i<end;i++)if(mass[k][i]){
             if(i<ranges[k][0])ranges[k][0]=i;
             ranges[k][1]=i+1;
         }
      }
   }
   void measure(double aperture,double input,double *out){
      double f=aperture;
      out[slabs]=f/(1.176*c);
      for(int k=slabs-1;k>=0;k--){
         double storage=0.;
         for(int i=ranges[k][0];i<ranges[k][1];i++)storage+=mass[k][i]*work[i];
         f+=storage/step;
         out[k]=f/(1.176*c);
      }
      error+=(f-input)*(f-input);
      scale+=input*input;
      largest=fmax(largest,fabs(f-input));
   }
} sections;

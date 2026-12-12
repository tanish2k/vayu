// Isolate the real-time cavities. No losses, terminations or extra
// slide lengths. Drive from each side separately and then together.
#include <cstdio>
#include <cmath>
#include <algorithm>
#include <cstdlib>
#include <cstdint>
#define SOTTO_RETURN_LEAD
#define SOTTO_DRILLED
#include "Pipe.h"
using namespace sotto;

int main(int argc,char **argv){
   std::FILE *file=argc>1?std::fopen(argv[1],"wb"):nullptr;
   if(argc>1&&!file)return 2;
   double balance=0.,maximum=0,residual=0.;
   uint32_t seed=93751;
   auto noise=[&](){seed=1664525u*seed+1013904223u;return double(seed)/2147483648.-1.;};
   for(int j=0;j<9;j++){
      for(int side=0;side<3;side++){
         Cavity model;
         model.set(j);
         double error=0.;
         for(int n=0;n<(side==2?160000:32768);n++){
            const double a=side==2?noise():double(side==0&&n==0);
            const double b=side==2?noise():double(side==1&&n==0);
            const double before=model.energy();
            const double returned=sq(model.left)+sq(model.right);
            model.tick(a,b);
            const double after=model.energy();
            if(!std::isfinite(after))return 3;
            const double diff=before+sq(a)+sq(b)-after-returned;
            balance=std::max(balance,std::abs(diff));
            error+=diff;
            if(file&&side<2){
                // One row per sample. Match the observation timing of
                // the pressure windows and the worklet.
                double data[14]={model.state[0],model.state[1]};
                for(int k=0;k<12;k++)data[2+k]=model.field(k);
                if(fwrite(data,sizeof(data),1,file)!=1)return 4;
            }
         }
         maximum=std::max(maximum,std::abs(error));
         if(side<2)residual=std::max(residual,model.energy());
      }
   }
   if(file)std::fclose(file);
   std::printf("9 cavities. Max sample imbalance %.4g, cumulative %.4g, tail energy %.4g\n",balance,maximum,residual);
   return !(balance<1.e-11&&maximum<1.e-8&&residual<1.e-16);
}

// Integrate the revolved meridian in the local frame of the bell.
// Colour is a scale for acoustic energy, not an estimate of visibility.
varying vec3 point,eye;
uniform mat4 projectionMatrix,modelViewMatrix;
uniform sampler2D sound;
uniform vec4 dims; // stations in, stations out, radial intervals, mm to inlet
uniform vec4 shape; // longitudinal bias, radial bias, bound, outer section
uniform vec2 pixel;
uniform float strength,slow,probe,slice;
float sat(float x){return clamp(x,0.,1.);}
float inverseGrid(float u,float b){
   float a=1.+b;
   return 2.*u/(a+sqrt(max(0.,a*a-4.*b*u)));
}
float indexAt(float z){
   float i=z>0.?dims.x+.5*dims.y*(sqrt(1.+8.*z/shape.w)-1.):dims.x*inverseGrid(1.-z/dims.w,shape.x);
   return (i+.5)*pixel.x;
}
float envelope(float x){
   return texture2D(sound,vec2(x,1.-.5*pixel.y)).g;
}
float radius(float x){
   return texture2D(sound,vec2(x,1.-.5*pixel.y)).r;
}
bool trim(vec3 p,vec3 d,float r,inout float a,inout float b){
   float A=max(.0000001,dot(d.yz,d.yz));
   float B=dot(p.yz,d.yz);
   float C=dot(p.yz,p.yz)-r*r;
   float D=B*B-A*C;
   if(D<0.)return false;
   float v=sqrt(D);
   a=max(a,(-B-v)/A);
   b=min(b,(-B+v)/A);
   return b>a;
}
void main(){
   vec3 d=normalize(eye-point);
   float dx=d.x>=0.?max(.0000001,d.x):min(-.0000001,d.x);
   float end=shape.w*(.14+.86*max(probe,slow));
   float u=(dims.w-point.x)/dx,v=(end-point.x)/dx;
   float a=max(0.,min(u,v)),b=min(length(eye-point),max(u,v));
   // Tighten a conservative bound on the ray with the widest disk
   // between its two endpoints. The measured flare is monotonic.
   if(b<=a||!trim(point,d,shape.z,a,b))discard;
   for(int k=0;k<3;k++){
      float z=point.x+d.x*(d.x<0.?a:b);
      float R=radius(indexAt(z));
      if(!trim(point,d,R+.02,a,b))discard;
   }
   // Protect the rolled bead. Near the rim, a grazing ray can see
   // the opening through the floating-point bounding volume twice.
   float disk=-point.x/dx;
   if(slice<.96&&disk>a-16.&&disk<b+16.){
      float at=disk;
      float radiusWire=radius(indexAt(0.))+.14;
      for(int k=0;k<3;k++){
          vec3 q=point+at*d;
          float r=length(q.yz);
          float slope=dot(q.yz,d.yz)/max(.0001,r);
          at-=clamp((q.x*d.x+(r-radiusWire)*slope)/max(.000001,d.x*d.x+slope*slope),-12.,12.);
      }
      vec3 nearWire=point+at*d;
      float distance2=dot(vec2(nearWire.x,length(nearWire.yz)-radiusWire),vec2(nearWire.x,length(nearWire.yz)-radiusWire));
      if(distance2<1.37)a=max(a,at+sqrt(1.37-distance2));
   }
   if(b<=a)discard;
   const int steps=36;
   float ds=(b-a)/float(steps);
   vec3 color=vec3(0.);
   float alpha=0.;
   float last=0.;
   for(int j=0;j<steps;j++){
       vec3 pos=point+d*(a+ds*(float(j)+.5));
       if(pos.z>88.*(1.-slice))continue;
       float z=pos.x;
       float x=indexAt(z);
       float R=max(1.,radius(x));
       float r=length(pos.yz);
       float h=r/R;
       if(h>=1.)continue;
       last=a+ds*(float(j)+.5);
       float y=inverseGrid(h,shape.y);
       vec4 m=texture2D(sound,vec2(x,(.5+y*dims.z)*pixel.y));
       // RGB channels have units of pressure, the latter two scaled
       // by rho*c. A small exposure stabilizes high acoustic frequencies.
       float energy=mix(m.w,length(m.xyz),slow);
       float gain=energy/(energy+39.);
       float core=exp2(-h*h*38.);
       float heart=exp2(-h*h*125.);
       float skin=1.-smoothstep(.82,1.,h);
       float power=1.-exp2(-energy*.004);
       float rim=1.-smoothstep(0.,end,z);
       float light=(.71+.29*power)*gain;
       float tau=(.142+.63*core+1.64*heart)*light*skin;
       float thin=smoothstep(-61.,-19.,z);
       float phase=.5+.5*m.x/(abs(m.x)+.15*energy+2.);
       vec3 hue=mix(vec3(.004,.171,.597),vec3(.006,.719,.602),phase);
       vec3 col=mix(vec3(.0002,.251,.281),hue,slow);
       col+=vec3(.0001,.397,.443)*(core+.74*heart)*(.82+.4*power);
       float through=abs(m.y)/(energy+1.);
       float sideways=abs(m.z)/(energy+1.);
       col+=slow*vec3(.038,.107,.113)*min(1.,through+sideways);
       tau+=slice*.42*light;
       float extinction=tau*ds/R;
       extinction*=1.-.29*thin;
       extinction*=.63+.52*strength;
       extinction*=smoothstep(dims.w,dims.w+74.,z)*rim;
       extinction*=mix(1.,mix(.006,.9,max(probe,slow)),smoothstep(-9.,1.,z));
       // Exact emission and attenuation for one piecewise constant
       // segment. Travel from the rear face towards the listener.
       float t=1.-exp(-extinction);
       color=mix(color,col,t);
       alpha=mix(alpha,1.,t);
   }
   if(alpha<.001)discard;
   // Depth-test the nearest portion of this ray against the braces,
   // slide and lip wire. Only the thin spun wall becomes translucent.
   float lo=last,hi=min(last+2.*ds+22.,length(eye-point));
   for(int k=0;k<8;k++){
      float t=(lo+hi)*.5;
      vec3 q=point+t*d;
      float R=envelope(indexAt(min(end,q.x)));
      if(q.x>end||q.x<dims.w||dot(q.yz,q.yz)>R*R)hi=t;
      else lo=t;
   }
   vec4 clip=projectionMatrix*modelViewMatrix*vec4(point+hi*d,1.);
   gl_FragDepth=sat(.5+.5*clip.z/clip.w);
   gl_FragColor=vec4(color/alpha,sat(strength)*alpha);
}

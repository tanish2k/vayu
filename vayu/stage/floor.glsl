varying vec4 layer;
varying vec3 P,N,V;
uniform vec3 bulb,vault,rug;
uniform sampler2D walnut,wool,boards,joints,plaster;
uniform float floorY;
float footprint(vec2 p,vec2 a){
   vec2 x=p/a;
   return exp(-dot(x,x));
}
float chairShadow(vec2 p){
   vec2 s=mat2(.694658,.71934,-.71934,.694658)*p;
   float value=(1.-.96*footprint(s-vec2(0.,81.),vec2(407.,363.)));
   value*=1.-.68*footprint(s,vec2(520.,571.));
   float foot=0.;
   for(int i=0;i<2;i++){
     vec2 a=i==0?vec2(-176.,595.):vec2(176.,618.);
     vec2 e=s-a;
     e.x-=.193*(i==0?-1.:1.)*e.y;
     foot+=footprint(e-vec2(0.,65.),vec2(94.,216.))+.58*footprint(e-vec2(0.,144.),vec2(48.,77.));
     foot+=footprint(e,vec2(52.,74.));
     foot+=footprint(vec2(abs(s.x)-281.,s.y-(i==0?335.:-202.)),vec2(43.,36.));
   }
   value*=1.-.985*min(1.,foot);
   value*=1.-.32*footprint(p-vec2(-331.,203.),vec2(632.,363.));
   return max(value,.009);
}
float shine(vec3 light,vec3 r,float width){
   vec3 a=normalize(light-P);
   vec2 d=vec2(dot(a,normalize(vec3(r.z,0.,-r.x))),a.y-r.y);
   return footprint(d,vec2(width,width*5.9))*smoothstep(.35,.97,dot(a,r));
}
vec3 beam(vec3 light,vec3 r,vec3 tint,float w){
   float v=shine(light,r,w);
   return tint*(v*.28+shine(light,r,w*.31)*.47+shine(light,r,w*2.12)*.12);
}
float medallion(vec2 uv,float n){
   float r=length(uv);
   float a=atan(uv.y,uv.x);
   float t=cos(n*a+.64*cos(r*4.));
   float f=cos(18.8*r-2.11*t-.7*cos(2.*n*a));
   float inner=smoothstep(.3,.92,cos(33.*r-1.62*t+1.143*cos(3.*n*a+2.*r)));
   return (.61+.39*inner)*(.28+.72*smoothstep(.24,.73,f));
}
vec3 carpet(vec2 x,vec3 pile,float noise){
   float d=length(x);
   vec2 u=x/1329.;
   float a=atan(x.y,x.x);
   float r=d/1329.;
   float fleck=pile.r*1.44+.31*noise;
   r+=.015*(fleck-.51);
   float p=medallion(u*1.7,10.);
   float inner=medallion(u*2.15,19.);
   float q=sin(26.*a+8.4*r);
   float border=smoothstep(.64,.87,r)*smoothstep(.994,.918,r);
   float edge=smoothstep(.929,.944,r)+smoothstep(.89,.872,r)*smoothstep(.812,.854,r);
   float line=smoothstep(.22,.95,cos(137.*r+1.31*q));
   float weave=mix(.32*p+.42*inner,p*inner*(1.-edge)+.48*line+.2*edge,border);
   weave+=.2*smoothstep(.81,1.,cos(a*56.+2.8*r))*(1.-edge);
   weave+=.114*line;
   vec3 base=mix(vec3(.037,.031,.026),vec3(.305,.206,.161),clamp(weave-.2+.31*fleck,0.,1.));
   return base*(.26+1.17*fleck);
}
void main(){
   vec2 p=P.xz;
   vec3 view=normalize(V-P);
   vec2 toBulb=p-bulb.xz;
   vec2 uv=p/4263.+.11;
   vec3 timber=texture(boards,uv).rgb;
   vec2 nor=texture(joints,uv).rg-.5;
   vec3 pile=texture(wool,p/880.).rgb;
   vec3 wear=texture(plaster,p/1290.).rgb;
   float noise=mix(.48,hash31(vec3(floor(p*.14),1.)),.19+.8*smoothstep(.5,3.,18./max(.001,fwidth(p.y))));
   float v=smoothstep(-2273.,-386.,p.x)*smoothstep(4368.,3124.,p.x);
   float light=footprint(p-vec2(321.,211.),vec2(1442.,1048.));
   float amber=footprint(toBulb,vec2(757.,824.));
   float arch=footprint(p-vault.xz,vec2(1022.,2138.));
   vec3 color=vec3(.01,.006,.005);
   vec3 tint=vec3(1.,.46,.158);
   if(layer.x<.5){
      float grain=.52+.68*timber.r+.55*wear.r;
      float dist=length(V-P);
      vec3 n=normalize(vec3(nor.x*.68,1.,nor.y*.51));
      vec3 r=reflect(-view,n);
      vec3 base=timber*vec3(.762,.682,.68);
      float swing=smoothstep(-1802.,2521.,P.z);
      vec3 fill=vec3(.052,.043,.037)+warm*(.28*light+.064*v*grain+.054*arch+.41*amber);
      vec3 gloss=beam(bulb,r,vec3(.96,.331,.078),.064);
      gloss+=beam(vec3(2800.,1420.,-4011.),r,tint*.77,.047);
      gloss+=beam(vec3(-660.,1100.,-2826.),r,tint*.22,.035);
      gloss+=beam(vec3(1140.,1688.,-1618.),r,tint*.235,.083);
      gloss+=beam(vec3(5111.,895.,-2867.),r,tint*.27,.073);
      float fresnel=pow(1.-sat(dot(n,view)),4.);
      color=base*fill+gloss*(.43+.64*fresnel)*grain*grain*(.33+.68*v);
      color*=.72+.28*grain;
      float dl=length(toBulb);
      float shadow=1.-.965*footprint(toBulb,vec2(166.,174.));
      shadow*=1.-.84*footprint(toBulb-vec2(0.,220.),vec2(83.,360.));
      float gap=length(p-rug.xz)-1328.;
      shadow*=.18+.82*smoothstep(-8.,79.,gap);
      float shade=smoothstep(-4118.,-3780.,p.y)*smoothstep(-2471.,-2290.,p.x);
      color*=shadow*(.14+.86*shade);
      color*=1.-.73*smoothstep(2428.,5954.,p.y);
   }else{
      vec3 base=carpet(p-rug.xz,pile,noise);
      vec3 direct=sun*(.04+.12*light)+warm*(.212*light+.112*amber);
      color=base*direct;
      color+=tint*(.002+.011*noise);
      color*=.27+.73*max(0.,N.y);
      color*=(.63+.71*noise)*(.37+.52*wear.r+.36*pile.r);
   }
   color*=chairShadow(p);
   color+=vec3(.0024,.0018,.0014);
   gl_FragColor=vec4(color,1.);
}

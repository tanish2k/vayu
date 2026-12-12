// Surround, luminous apertures and long ceiling strips in radiance units.
// All vectors use room coordinates. Blur is a cone in radians.
const vec3 warm = vec3(1.,.525,.22);
const vec3 sun = vec3(1.,.74,.49);
const vec3 candle = vec3(1.,.285,.055);
float sq(float a){return a*a;}
float sat(float a){return clamp(a,0.,1.);}
float bellCurve(float x,float s){
  float u=x*x/max(s*s,.0000001);
  return 1./(1.+u+u*u*.55);
}
float aperture(vec3 r,vec3 normal,vec3 u,vec2 s,float blur){
  float rz=dot(r,normal);
  vec2 v=abs(vec2(dot(r,u),dot(r,cross(normal,u))))/max(.01,rz);
  vec2 t=1.-smoothstep(s-vec2(blur),s+vec2(blur),v);
  return t.x*t.y*smoothstep(0.,.15,rz)*min(1.,s.y/max(.0001,blur));
}
float boxLight(vec3 r,vec3 d,vec2 size,float roll,float spread){
  vec3 n=normalize(d);
  vec3 a=normalize(vec3(n.z,0.,-n.x));
  return aperture(r,n,normalize(a+cross(n,a)*roll),size,spread);
}
vec3 studio(vec3 p,vec3 r,float blur){
  vec3 t=(p-vec3(150.,641.,0.))*.00039;
  float v=r.y;
  float band=.5+.5*sin(r.x*6.+r.z*2.4+t.y);
  vec3 z=warm*(.008+(.025+.013*band)*smoothstep(.1,.83,v));
  z+=candle*(.018+.17*bellCurve(v+.31-.07*r.x,.19))*(.5+band*.7);
  z+=vec3(.083,.041,.023)*bellCurve(v+.69,.105);
  z+=vec3(.026,.023,.024)*bellCurve(v-.21,.44);
  // The large overhead bounce, a film light to the left, the small bulb
  // on its stand, and two cutters against the warm rear wall.
  z+=sun*4.7*boxLight(r,vec3(.05,1.,.29)-t,vec2(1.28,.117),-.015,blur+.095);
  z+=sun*1.65*boxLight(r,vec3(.08,.61,.92)-t,vec2(.83,.195),.06,blur+.13);
  z+=vec3(1.,.89,.82)*10.1*boxLight(r,vec3(-.13,.52,.88)-t,vec2(1.84,.024),.041,blur);
  z+=vec3(1.,.91,.85)*2.8*boxLight(r,vec3(-1.,.75,.54)-t,vec2(.22,.38),-.32,blur+.046);
  z+=warm*4.1*boxLight(r,vec3(.82,.82,-.74)-t,vec2(.52,.21),-.18,blur+.07);
  z+=vec3(1.,.82,.56)*24.*boxLight(r,vec3(.87,.84,-.69)-t,vec2(.38,.037),-.19,blur);
  z+=candle*6.8*boxLight(r,vec3(-1.,-.13,-.46)-t,vec2(.116,.68),0.,blur+.06);
  z+=sun*21.*boxLight(r,vec3(-1.,-.13,-.46)-t,vec2(.018,.54),0.,blur);
  z+=warm*6.2*boxLight(r,vec3(-.29,.61,-.92)-t,vec2(1.19,.067),.08,blur+.02);
  z+=warm*1.54*boxLight(r,vec3(-.28,-.46,-.93)-t,vec2(1.9,.025),-.035,blur);
  z+=warm*1.1*boxLight(r,vec3(.45,-.29,.94)-t,vec2(.88,.025),.012,blur);
  z+=sun*4.1*boxLight(r,vec3(.96,.18,.75)-t,vec2(.054,.58),-.035,blur);
  z+=candle*1.9*boxLight(r,vec3(.94,-.75,-.57)-t,vec2(.13,.55),.28,blur+.02);
  z+=candle*.29*bellCurve(v,-.15)*smoothstep(.2,.9,-r.x)*(.54+.46*cos(57.*atan(r.z,r.x)));
  return z;
}
float hash31(vec3 v){
  v=fract(v*.1031);
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
vec3 fresnel(vec3 f0,float dotNV){return f0+(1.-f0)*pow(1.-sat(dotNV),5.);}
float glare(vec3 r,vec3 p,float spread){
  float t=1.-dot(r,normalize(p));
  return 1./sq(1.+max(t,0.)/spread);
}

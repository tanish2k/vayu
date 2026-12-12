import {ShaderMaterial,FrontSide,DoubleSide} from 'three'
import lighting from './reflections.glsl'

const vertexShader=`
attribute vec4 coat;
varying vec3 P,N,local;
varying vec4 info;
void main(){
  P=(modelMatrix*vec4(position,1.)).xyz;
  N=normalize((vec4(normalMatrix*normal,0.)*viewMatrix).xyz);
  local=position;
  info=coat;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`

const fragmentShader=lighting+`
varying vec3 P,N,local;
varying vec4 info;
uniform float openShell,section;
uniform int shell;
void main(){
  float kind=info.x;
  if(kind>9.5){
     if(section<.998||local.x>120.)discard;
     float line=sin(local.x*53.+local.y*.7)*.5+.5;
     float grind=sin(local.x*11.81+local.y*.72)*.5+.5;
     float light=.36+.086*line+.105*grind;
     float dotgrain=.64+.17*sq(sin(local.x*1.12))+.19*sq(cos(local.y*.97+local.x*.172));
     vec3 gold=vec3(.96,.408,.092);
     gl_FragColor=vec4(gold*(.48+2.18*sq(cos(.26*local.x+local.y*.085)))*light*dotgrain,1.);
     return;
  }
  if(section>0.&&local.x<120.&&local.z>max(.0001,12.4*(1.-section))&&abs(local.y)<14.)discard;
  vec3 n=normalize(N);
  vec3 v=normalize(cameraPosition-P);
  if(!gl_FrontFacing)n=-n;
  float nv=sat(dot(n,v));
  float shaft=step(1.5,kind)*step(kind,2.5);
  float pearl=step(2.5,kind)*step(kind,3.5);
  float dark=step(3.5,kind)*step(kind,4.5);
  float cut=step(4.5,kind)*step(kind,5.5);
  float bell=step(5.5,kind)*step(kind,6.5);
  float inner=step(6.5,kind)*step(kind,7.5);
  float tone=step(7.5,kind)*step(kind,8.5);
  float wire=step(8.5,kind);
  vec3 gold=vec3(.93,.503,.19);
  if(kind<.5)gold=vec3(.94,.417,.104);
  gold=mix(gold,vec3(.79,.77,.719),shaft);
  gold=mix(gold,vec3(.12,.063,.032),dark);
  gold=mix(gold,vec3(.17,.125,.087),cut);
  gold=mix(gold,vec3(.887,.325,.095),tone);
  // Thin clear lacquer, brushed nickel on the moving ports, and shell inlay.
  float roughness=.008+.073*shaft+.034*cut+.042*dark;
  float fade=1.-smoothstep(.07,.47,fwidth(info.z));
  float brushing=fade*(sin(info.z*68.)+.8*sin(info.z*102.+sin(info.z*5.)));
  float ripple=sin(info.y*389.56)*.00036;
  n=normalize(n+vec3(ripple+.00052*brushing,(.00044+.004*shaft)*brushing,ripple));
  vec3 r=reflect(-v,n);
  float footprint=min(1.2,.52*max(length(dFdx(r)),length(dFdy(r))));
  vec3 env=studio(P,r,roughness+min(.21,footprint));
  env*=.64/(1.+footprint*.44);
  // Narrow apertures on the lacquer. Integrate over the projected
  // footprint so highlights on the leadpipe survive camera motion.
  float streak=boxLight(r,vec3(.15,.88,.92)-.000288*P,vec2(1.5,.074),-.065,.02+.6*footprint);
  float strip=boxLight(r,vec3(-.44,.19,.87)-.00029*P,vec2(1.78,.026),.031,.033+footprint);
  float bronze=boxLight(r,vec3(.19,-.56,1.)-.00026*P,vec2(1.62,.094),.033,.072+footprint);
  env+=warm*.52*bronze+sun*strip*1.93;
  env*=mix(.77,1.,sin(local.x*.036+local.y*.027));
  vec3 f=fresnel(gold,nv);
  float lacquer=.045+.72*pow(1.-nv,5.);
  f=mix(f,vec3(1.),lacquer*.62);
  float edge=pow(1.-nv,3.);
  vec3 col=env*f*vec3(1.,.857,.726);
  col+=vec3(1.,.869,.739)*streak*(.76+.62*bell+.28*pearl);
  col+=sun*.103*edge*(.5+sat(n.y));
  col+=gold*(.032+.155*edge)*warm;
  col+=sun*f*glare(r,vec3(.62,.88,-.42)-P*.00021,.00055)*23.;
  col+=warm*f*glare(r,vec3(-.6,.6,.61),.00045)*6.;
  if(inner>.5){
     float d=clamp((local.x-439.)/98.,0.,1.);
     float a=atan(r.z,r.y);
     vec3 reflected=studio(P,normalize(r+vec3(.46,.22,-.35)),.053);
     col=(.24*col+gold*reflected*.19+gold*candle*(.039+sq(sin(2.*a))*.185))*(.11+.957*d);
     col+=.74*warm*bellCurve(local.x-543.,1.9)*(.18+.87*sat(-n.y));
  }
  if(pearl>.5){
    float p=.5+.5*sin(local.x*.9+sin(local.z*1.4)+local.z*.5+sin(local.x*.4));
    col=mix(vec3(.81,.58,.42),vec3(1.,.91,.79),p)*(.32+1.22*max(dot(n,normalize(vec3(-.15,1.,.26))),0.))+.15*env;
  }
  float alpha=1.;
  if(shaft>.5){
    float shadow=smoothstep(4.,9.6,info.w);
    col=col*.58*(.11+.89*shadow)+vec3(.17,.14,.123)*(.15+.85*shadow)*(.965+.04*brushing);
  }
  if(wire>.5){
     col=vec3(1.,.846,.72)*(.19+.61*sat(dot(n,normalize(vec3(.62,.85,.54))))+.29*edge)+env*.31;
  }
  if(shell==1){
    float bevel=smoothstep(.18,.67,nv);
    alpha=1.-openShell*bevel*.96;
    col+=warm*edge*.8*openShell;
  }
  gl_FragColor=vec4(col,alpha);
  #include <colorspace_fragment>
}`
export function alloy(shell=false){
 return new ShaderMaterial({vertexShader,fragmentShader,uniforms:{section:{value:0},openShell:{value:0},shell:{value:shell?1:0}},transparent:shell,depthWrite:!shell,side:FrontSide})
}

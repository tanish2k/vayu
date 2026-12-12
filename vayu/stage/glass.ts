import {ShaderMaterial,BackSide,FrontSide,Vector3} from 'three'
import type {Lens} from './optics'
import lighting from './reflections.glsl'
import type {State} from './state'
import {V} from './space'

const vertexShader=`
attribute vec3 rest;
attribute vec3 mask;
varying vec3 P,N,bone,parts;
void main(){
  P=(modelMatrix*vec4(position,1.)).xyz;
  N=normalize((vec4(normalMatrix*normal,0.)*viewMatrix).xyz);
  bone=rest;parts=mask;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`

const body=lighting+`
varying vec3 P,N,bone,parts;
uniform mat4 projectionMatrix;
uniform sampler2D plate,depths;
uniform float pressure,breath,clarity,grip,nearClip,farClip,hover;
uniform vec3 target,baseTint;
uniform vec2 size;

vec3 jitter(vec3 x){
  vec3 p=fract(x*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yxz+33.33);
  return fract((p.xxy+p.yxx)*p.zyx);
}
// A volume carried in the undeformed body. The narrow joins suggest
// stress in the glass and stay attached to the changing muscle contour.
vec2 threads(vec3 p){
  vec3 a=floor(p),b=fract(p);
  vec3 d=vec3(10.);
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
    vec3 j=vec3(float(x),float(y),float(z));
    vec3 r=j+.11+.78*jitter(a+j)-b;
    float q=dot(r,r);
    d=vec3(min(q,d.x),min(max(q,d.x),d.y),min(max(q,d.y),d.z));
  }
  vec3 f=sqrt(d);
  return f.yz-f.xx;
}
float linearZ(float z){
 return nearClip*farClip/(farClip-z*(farClip-nearClip));
}
void main(){
  vec2 uv=gl_FragCoord.xy/size;
  float plateZ=texture2D(depths,uv).x;
  if(plateZ<gl_FragCoord.z-.000001)discard;
  vec3 view=normalize(cameraPosition-P),n=normalize(N);
  float nv=clamp(dot(n,view),0.,1.);
  float rim=pow(1.-nv,3.);
  vec3 R=reflect(-view,n);
  vec3 coord=bone;
  float hand=smoothstep(.12,.9,parts.z);
  float head=smoothstep(616.,738.,bone.y);
  float arm=smoothstep(.08,.77,parts.x+parts.y);
  float chest=(1.-arm)*(1.-head)*smoothstep(280.,387.,bone.y);
  float face=head*smoothstep(80.,133.,bone.z);
  float throat=(1.-smoothstep(30.,93.,abs(bone.x)))*smoothstep(540.,610.,bone.y)*(1.-smoothstep(722.,761.,bone.y));
  float lip=1.-smoothstep(9.,28.,length(bone-vec3(0.,739.5,157.)));
  float foot=min(.18,.44*max(length(dFdx(R)),length(dFdy(R))));
  vec3 env=studio(P,R,.016+foot+.018*face);
  vec3 f=fresnel(vec3(.048),nv);
  float cosKey=sat(dot(n,normalize(vec3(.8,1.,-.37))));
  float back=sat(dot(n,normalize(vec3(-1.,.53,-.23))));
  float glancing=dot(n,normalize(vec3(.6,1.,.38)));
  float inner=pow(1.-glancing*glancing,4.);
  vec3 key=normalize(vec3(755.,1540.,-527.)-P);
  float highlight=glare(R,key,.00047);
  float rear=glare(R,vec3(-1.,.22,-.67)-P*.00023,.00072);
  float iris=smoothstep(.15,1.,.2+.57*cosKey+.5*back);
  float roll=pow(nv,.59);
  vec3 spec=env*f*vec3(1.,.735,.63)*(.095+.14*iris+.2*rim);
  spec*=1.-chest*.53;
  spec*=.74+.26*pow(.5+.5*sin(dot(R,vec3(14.,7.,13.))+.21*P.x),2.);
  vec3 narrow=normalize(vec3(.58,1.,.82)-P*.00051);
  spec+=sun*glare(R,narrow,.00028+foot*.01)*mix(7.,.5,smoothstep(.01,.12,foot));
  spec+=sun*glare(R,normalize(vec3(-1.,.51,.42)-P*.00032),.00039)*4.1;
  spec+=sun*highlight*5.6+warm*rear*4.2;
  spec+=warm*(.51*rim+.026*inner)*(.05+.75*iris);
  // Refract the room and the internal figure by a short optical path.
  float dz=linearZ(plateZ)-linearZ(gl_FragCoord.z);
  vec3 trans=refract(-view,n,1./1.474);
  vec2 tangent=(viewMatrix*vec4(trans+view,0.)).xy;
  float radius=mix(43.,8.,hand);
  float amount=projectionMatrix[1][1]*radius*.37*gl_FragCoord.w;
  vec2 offset=tangent*amount*vec2(size.y/size.x,1.)*clamp(dz/42.,0.,1.);
  float readout=clamp(clarity*(chest*.71+throat*.82+lip*.82),0.,1.);
  vec2 sampleAt=clamp(uv+offset*(1.-readout),vec2(.001),vec2(.999));
  float occult=step(gl_FragCoord.z,texture2D(depths,sampleAt).x);
  vec3 under=texture2D(plate,mix(uv,sampleAt,occult)).rgb;
  vec3 direct=texture2D(plate,uv).rgb;
  float hot=smoothstep(.118,.49,max(direct.r,direct.g));
  float power=max(chest*.88,max(lip*.92,throat*.94));
  under=mix(under,direct,max(hot*.86,power));
  vec3 depth=vec3(.175,.129,.117)+hand*.22+arm*.047;
  depth=mix(depth,vec3(.85,.91,.91),readout);
  depth=mix(depth,vec3(.72,.72,.69),hot*(1.-face*.53));
  depth=mix(depth,vec3(.104,.080,.063),hand*.94);
  float thin=smoothstep(0.,1.,roll);
  float matter=smoothstep(.025,.87,nv);
  depth*=1.-arm*mix(.42,.67,matter)*(.88-hand*.55);
  // The lung is behind two walls of the arm and the front of the
  // ribcage. Attenuate the internal light over that longer path.
  float behind=smoothstep(75.,161.,dz);
  float crossed=(1.-hand)*arm*behind;
  depth*=1.-crossed*.86;
  under/=vec3(1.)+.92*under*arm*(1.-.74*hand);
  vec3 transmitted=under*depth*(.35+.65*thin);
  // Warm reflections seen through the rear surface.
  vec3 body=baseTint*(.62+.82*iris+.34*glancing);
  vec3 haze=warm*(.012*back+.024*iris+.025*rim+.004*inner);
  haze+=vec3(.005,.004,.004)*sat(.5+glancing);
  float keySide=sat(dot(n,normalize(vec3(.85,.51,.32))));
  haze+=vec3(.064,.042,.032)*face*keySide*keySide;
  haze+=vec3(.024,.009,.005)*arm*keySide;
  vec3 organ=vec3(35.,480.,40.)-P;
  float amber=sat(dot(n,normalize(organ))*.67+.61)*exp(-dot(organ,organ)/99000.);
  haze+=vec3(.196,.056,.011)*amber*arm*(.35+.65*breath);
  haze+=vec3(.127,.052,.018)*hand*sat(.47-n.y);
  vec3 light=body+transmitted+haze;
  vec3 g=coord/27.;
  g.y+=.24*cos(.082*coord.x-.03*coord.z);
  g.y*=.83;
  g+=.2*sin(.064*coord.yzx+.017*coord.zxy)+.084*cos(.138*coord.zxy);
  vec2 cells=threads(g);
  float pixel=max(.001,fwidth(cells.x)*.72);
  float lace=bellCurve(cells.x,.014+pixel)*.014/(.014+pixel);
  float node=bellCurve(cells.y,.04+pixel)*.04/(.04+pixel);
  float sparsity=smoothstep(-.4,.87,sin(.038*coord.y+.054*coord.z)*cos(.062*coord.x)+.4*iris);
  float shine=(lace*.142+node*node*3.95)*sparsity;
  float strand=(.7+.48*iris+pressure*.45)*(1.-face*.88)*(1.1-.39*hand);
  light+=vec3(1.,.29,.05)*strand*(shine*(.28+iris*.83)+lace*.007);
  light+=sun*node*node*shine*.72;
  light+=vec3(.98,.12,.022)*(.064+.042*pressure)*lip;
  vec3 color=spec+light*(1.-f.r*.75);
  color+=vec3(.012,.69,.76)*hover*exp(-dot(P-target,P-target)/19000.)*(rim*.55+.033);
  gl_FragColor=vec4(color,1.);
}`
export function glass(lens:Lens){
 return new ShaderMaterial({vertexShader,fragmentShader:body,side:FrontSide,
   uniforms:{
    plate:{value:lens.base.texture},depths:{value:lens.base.depthTexture},size:{value:lens.size},
    pressure:{value:0},breath:{value:.66},clarity:{value:.8},grip:{value:0},nearClip:{value:5},farClip:{value:16000},
    hover:{value:0},target:{value:V()},baseTint:{value:V(.011,.007,.005)}
   }})
}

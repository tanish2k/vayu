import {ShaderMaterial,DoubleSide,Group} from 'three'
import type {Stock} from './pattern'
import {chair} from './seat'
import {clothes} from './tailor'
import radiance from './reflections.glsl'
const vertexShader=`
attribute vec4 coat;
varying vec4 surf;
varying vec3 P,N,local,L;
void main(){
  local=position;
  L=normal;
  N=normalize((vec4(normalMatrix*normal,0.)*viewMatrix).xyz);
  P=(modelMatrix*vec4(position,1.)).xyz;
  surf=coat;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`
const fragmentShader=radiance+`
varying vec4 surf;
varying vec3 P,N,local,L;
uniform sampler2D leather,grain,wool,walnut;
uniform mat4 modelMatrix;
vec3 blend(sampler2D m,vec3 p,vec3 w){
 return w.x*texture(m,p.zy).rgb+w.y*texture(m,p.xz).rgb+w.z*texture(m,p.xy).rgb;
}
vec3 normalMap(vec3 p,vec3 w){
  vec2 x=texture(grain,p.zy).rg-.5;
  vec2 y=texture(grain,p.xz).rg-.5;
  vec2 z=texture(grain,p.xy).rg-.5;
  return w.x*vec3(0.,x.y,x.x)+w.y*vec3(y.x,0.,y.y)+w.z*vec3(z.x,z.y,0.);
}
float coat(vec3 r,vec3 d,float a){
  return sq(a)/(3.14159*sq(1.-max(0.,dot(r,d))*(1.-sq(a))));
}
void main(){
  vec3 n=normalize(N),view=normalize(cameraPosition-P);
  float id=surf.x;
  vec3 w=pow(abs(L),vec3(7.));
  w/=max(.0001,w.x+w.y+w.z);
  vec3 color=vec3(.02,.015,.012);float rough=.55;float spec=.13;
  float ao=1.;
  if(id<2.5){
    vec3 p=local/363.;
    vec3 m=blend(leather,p,w);
    color=m*vec3(.84,.89,1.01);
    vec3 normal=normalMap(p,w);
    float height=smoothstep(-150.,252.,P.y);
    float patina=.5+.5*sin(local.x*.037+cos(local.y*.008)*3.+local.z*.018);
    n=normalize(n+mat3(modelMatrix)*normal*.942);
    rough=.26+.12*patina;
    spec=.46+.25*height;
    if(id<.5){
       ao=surf.w;
       ao*=.38+.62*smoothstep(30.,125.,P.y+133.);
       float well=exp(-sq(local.x/185.)-sq((local.y-91.)/192.)-sq((local.z-19.)/242.));
       ao*=1.-.82*well;
       float cushion=exp(-sq((abs(local.x)-111.)/105.)-sq((local.y-41.)/103.)-sq((local.z-198.)/261.));
       float lap=exp(-sq(local.x/252.)-sq((local.y+12.)/134.)-sq((local.z-214.)/225.));
       float lower=exp(-sq((local.y-90.)/316.)-sq(local.z/225.));
       ao*=(1.-.961*cushion)*(1.-.69*lap)*mix(1.,.7,lower);
       ao*=.22+.78*smoothstep(252.,294.,abs(local.x)+321.*smoothstep(-41.,74.,local.z)+127.*smoothstep(150.,350.,local.y));
    }else if(id<1.5){
       spec=.44;color*=.55;
    }else{
       color=vec3(.19,.113,.063);
       rough=.6;spec=.12;
    }
  }else if(id<3.5){
    color=blend(walnut,local.yzx/663.,w)*vec3(.46,.204,.091);rough=.29;spec=.23;
  }else if(id<4.5){
    vec3 r=reflect(-view,n);
    vec3 z=studio(P,r,.096)*vec3(.28,.127,.046);
    gl_FragColor=vec4(z+vec3(.03,.014,.004),1.);
    return;
  }else if(id<6.5){
    vec3 yarn=blend(wool,local/322.,w);
    color=yarn*vec3(.146,.118,.104)*mix(1.,.62,step(5.5,id));
    rough=.72;spec=.19;
    // Cast the belt shadow only over the waist, not the raised thigh.
    float waist=1.-smoothstep(133.,207.,local.z);
    float strap=smoothstep(193.,223.,local.y)*(1.-smoothstep(249.,270.,local.y));
    ao*=1.-.83*waist*strap;
    ao*=1.-.55*exp(-sq((local.y-89.)/125.)-sq(local.z/185.));
    ao*=.4+.6*smoothstep(75.,140.,local.y+max(0.,local.z-256.));
    ao*=.3+.7*smoothstep(12.,72.,abs(local.x));
    ao*=.32+.68*smoothstep(-380.,-170.,local.y);
  }else if(id<8.5){
    color=vec3(.033,.020,.016);rough=.245;spec=.54;
    n=normalize(n+mat3(modelMatrix)*normalMap(local/188.,w)*.24);
    if(id<7.5){color*=.65;rough=.36;}
  }else{
    color=vec3(.013,.009,.008);spec=.12;
  }
  float nv=sat(dot(n,view));
  vec3 r=reflect(-view,n);
  vec3 key=normalize(vec3(834.,1810.,-150.)-P);
  vec3 main=normalize(vec3(-772.,897.,-454.)-P);
  vec3 bounce=normalize(vec3(704.,670.,962.)-P);
  vec3 scatter=normalize(vec3(99.,1020.,100.)-P);
  float l1=sat(dot(n,key)),l2=sat(dot(n,main)),l3=sat(dot(n,bounce));
  float fade=smoothstep(-422.,143.,P.y);
  float fall=.55+.45*fade;
  vec3 light=vec3(.079,.066,.061)+sun*.21*l3;
  light+=warm*(1.06*l1+.32*sat(n.y))+candle*1.54*l2;
  float shadow=exp(-sq(P.x/335.)-sq(P.z/350.));
  float occlusion=.19+.81*sq(smoothstep(-435.,-310.,P.y));
  ao*=occlusion*(1.-.38*shadow);
  vec3 rgb=light*color*fall;
  vec3 glossy=warm*coat(r,key,rough)*l1*1.08+candle*coat(r,main,rough*.9)*l2*1.54+sun*coat(r,bounce,rough)*l3*.28;
  float f=pow(1.-nv,4.);
  vec3 refl=studio(P,r,.17+rough*.35);
  if(id<4.||id>6.5)rgb+=spec*(glossy*(.18+.44*f)+refl*(.024+.082*f));
  else rgb+=spec*sun*(.22*f+.024)*(.19+.7*l1+.4*l3);
  gl_FragColor=vec4(rgb*ao,1.);
}`
export function salon(stock:Stock){
 const m=new ShaderMaterial({vertexShader,fragmentShader,uniforms:stock,side:DoubleSide})
 const seat=chair(m),trousers=clothes(m)
 const group=new Group()
 group.add(seat,trousers)
 return group
}

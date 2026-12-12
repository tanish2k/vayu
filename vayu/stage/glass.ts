import house from './house.glsl'
import stress from './stress.glsl'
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

const body=lighting+house+stress+`
varying vec3 P,N,bone,parts;
uniform mat4 projectionMatrix;
uniform sampler2D plate,depths,reverse;
uniform float pressure,breath,clarity,grip,nearClip,farClip,hover,reveal,section,nasal,larynx;
uniform vec3 target,baseTint,folds;
uniform vec2 size;

float linearZ(float z){
 return nearClip*farClip/(farClip-z*(farClip-nearClip));
}
void main(){
  vec2 uv=gl_FragCoord.xy/size;
  float retraction=0.;
  if(section>.0001&&bone.y>620.&&parts.x+parts.y<.17){
    // The thin glass surrounding the cavity stays visible to frame
    // the section, especially when the view includes the whole head.
    vec2 d=vec2((bone.y-742.)/39.,(bone.z-113.)/87.);
    float mask=1.-smoothstep(.86,1.66,length(d));
    mask=max(mask,1.-smoothstep(.68,1.81,length((bone.yz-vec2(688.,64.))/vec2(62.,42.))));
    float nasalView=1.-smoothstep(.86,1.79,length((bone.yz-vec2(788.,93.))/vec2(55.,133.)));
    retraction=max(mask,nasalView*nasal)*section;
    if(retraction>.997&&length(bone.yz-vec2(739.4,152.))<22.)discard;
  }
  if(larynx>.002){
     vec3 ray=normalize(cameraPosition-P);
     vec3 rel=P-folds;
     float sightline=length(rel-ray*dot(ray,rel));
     float area=1.-smoothstep(19.5,39.,sightline);
     retraction=max(retraction,area*larynx);
     if(retraction>.996)discard;
  }
  float plateZ=texture2D(depths,uv).x;
  if(plateZ<gl_FragCoord.z-.000001)discard;
  vec3 view=normalize(cameraPosition-P),n=normalize(N);
  float nv=clamp(dot(n,view),0.,1.);
  float rim=pow(1.-nv,3.);
  float contour=pow(1.-nv,6.);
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
  env+=hallAt(P,R,.011+.6*foot)*1.8;
  vec3 f=fresnel(vec3(.048),nv);
  float cosKey=sat(dot(n,normalize(vec3(.8,1.,-.37))));
  float back=sat(dot(n,normalize(vec3(-1.,.53,-.23))));
  float glancing=dot(n,normalize(vec3(.6,1.,.38)));
  float inner=pow(sat(1.-glancing*glancing),4.);
  vec3 key=normalize(vec3(755.,1540.,-527.)-P);
  float highlight=glare(R,key,.00047);
  float rear=glare(R,vec3(-1.,.22,-.67)-P*.00023,.00072);
  float iris=smoothstep(.15,1.,.2+.57*cosKey+.5*back);
  float roll=pow(nv,.59);
  vec3 spec=env*f*vec3(1.,.812,.71)*(.105+.187*iris+.224*rim);
  // The narrow ceiling strip picks up the brow, fingers and
  // longitudinal tendons even in the absence of a front light.
  float strip=boxLight(R,vec3(.68,.72,.3)-P*.000147,vec2(.87,.018),-.69,.026+foot*.41);
  spec+=strip*sun*(.045+.43*arm+.22*head)*(.52+iris);
  float aperture1=boxLight(R,vec3(.16,.84,.69)-P*.00036,vec2(.67,.019),-.35,.026+foot*.77);
  float aperture2=boxLight(R,vec3(-.64,.36,.94)-P*.00024,vec2(.375,.021),.49,.01+foot);
  float aperture3=boxLight(R,vec3(-.65,.36,-.36)-P*.00026,vec2(.076,.61),-.18,.04+foot);
  float rolloff=1./(1.+foot*1.7);
  spec+=sun*(aperture1*.226+aperture2*.103+aperture3*.137)*(.27+.68*iris+.085*rim)*rolloff;
  spec+=warm*rim*(.163+.32*iris)*(.42+.58*glare(R,vec3(.37,-.35,-.66),.014));
  spec*=(1.-chest*.69)*(1.-face*.14);
  spec*=.77+.23*pow(clamp(.5+.5*sin(dot(R,vec3(14.,7.,13.))+.21*P.x),0.,1.),2.);
  vec3 narrow=normalize(vec3(.58,1.,.82)-P*.00051);
  spec+=sun*glare(R,narrow,.00028+foot*.01)*mix(7.,.5,smoothstep(.01,.12,foot));
  spec+=sun*glare(R,normalize(vec3(-1.,.51,.42)-P*.00032),.00039)*4.1;
  spec+=sun*highlight*5.6+warm*rear*4.2;
  // Two small kickers outline fine curvature on a rotating finger.
  vec3 card=vec3(.52,.396,1.)-P*.00024;
  float tight=glare(R,card,.00063+.013*foot);
  float wide=glare(R,vec3(-.8,.89,.2),.00198+.004*foot);
  spec+=sun*(tight*1.66+wide*.93)*(.12+.6*face+1.03*hand+.25*arm)*rolloff;
  spec+=warm*rim*(.11*arm+.53*hand+.18*face);
  spec+=warm*(.37*rim+.017*inner)*(.05+.75*iris);
  // Refract the room and the internal figure by a short optical path.
  float dz=linearZ(plateZ)-linearZ(gl_FragCoord.z);
  vec3 trans=refract(-view,n,1./1.474);
  vec2 tangent=(viewMatrix*vec4(trans+view,0.)).xy;
  vec4 first=texture2D(reverse,uv);
  float thickness=clamp(first.w-1./gl_FragCoord.w,0.,220.);
  float radius=min(mix(72.,9.,hand),thickness*.73+2.);
  vec2 backUV=uv+tangent*projectionMatrix[1][1]*gl_FragCoord.w*thickness*.456*vec2(size.y/size.x,1.);
  vec4 second=texture2D(reverse,backUV);
  float contact=smoothstep(.42,.78,length(second.xyz))*(1.-smoothstep(42.,98.,abs(second.w-first.w)));
  vec4 exitWall=mix(first,second,contact);
  vec3 backN=exitWall.xyz/max(.001,length(exitWall.xyz));
  float vr=sat(dot(trans,backN));
  float opacity=smoothstep(0.,6.,thickness)*smoothstep(.2,.7,length(backN))*smoothstep(1.,44.,dz);
  float critical=1.-2.172676*(1.-vr*vr);
  vec3 internal=reflect(trans,-backN);
  vec3 bounce=studio(P,internal,.064+.102*foot);
  float stable=1.-smoothstep(.127,.97,fwidth(critical));
  float lightLine=bellCurve(critical,.096)*stable;
  float bounceF=.13+.87*(1.-smoothstep(-.12,.29,critical));
  vec3 internalGlow=vec3(1.,.283,.086)*(.147*lightLine+.011*bounceF)*(.37+.59*iris);
  internalGlow+=warm*bounce*(.008+.038*bounceF);
  internalGlow+=sun*glare(internal,key,.0026)*.23;
  internalGlow*=mix(.63,1.,stable)*(1.-.67*face-.38*hand)*opacity*(.81+.27*back+.16*hand)*(.54+.46*rim)*(1.-.36*chest);
  vec3 beam=refract(trans,-backN,1.474);
  tangent+=.167*(viewMatrix*vec4(beam+view,0.)).xy*smoothstep(.01,.37,critical)*opacity;
  float amount=projectionMatrix[1][1]*radius*.37*gl_FragCoord.w;
  vec2 offset=tangent*amount*vec2(size.y/size.x,1.)*clamp(dz/42.,0.,1.);
  float readout=clamp(clarity*(chest*.71+throat*.82+lip*.82),0.,1.);
  vec2 sampleAt=clamp(uv+offset*(1.-readout),vec2(.001),vec2(.999));
  float occult=step(gl_FragCoord.z,texture2D(depths,sampleAt).x);
  vec3 under=texture2D(plate,mix(uv,sampleAt,occult)).rgb;
  vec4 incident=texture2D(plate,uv);
  vec3 direct=incident.rgb;
  float overLung=smoothstep(1.,27.,-incident.a-1./gl_FragCoord.w);
  // Compress practical lights beyond the player. The closest reflected
  // interfaces and illuminated organs remain in their own exposure range.
  float distant=smoothstep(270.,624.,dz)*smoothstep(658.,727.,bone.y)*(1.-arm);
  direct/=1.+7.8*distant*max(0.,direct.r-.28);
  under/=1.+7.8*distant*max(0.,under.r-.28);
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
  float teal=smoothstep(.015,.149,direct.g-direct.r);
  depth=mix(depth,vec3(.8,1.45,1.5),teal*max(head,throat)*.92);
  vec3 transmitted=under*depth*(.35+.65*thin);
  transmitted*=1.-.6*chest*(1.-smoothstep(.27,.83,direct.g+direct.r));
  transmitted+=direct*crossed*teal*.31;
  // Warm reflections seen through the rear surface.
  vec3 body=baseTint*(.56+.66*iris+.29*glancing);
  vec3 haze=warm*(.009*back+.02*iris+.022*rim+.004*inner);
  haze+=vec3(.002,.002,.002)*sat(.5+glancing);
  float keySide=sat(dot(n,normalize(vec3(.85,.51,.32))));
  haze+=vec3(.064,.044,.036)*face*keySide*keySide*.83;
  haze+=vec3(.023,.012,.009)*arm*keySide;
  haze+=vec3(.071,.032,.02)*hand*(.15+.85*sat(dot(n,normalize(vec3(.2,.85,.65)))));
  haze*=.88-.19*chest;
  vec3 organ=vec3(35.,480.,40.)-P;
  float amber=sat(dot(n,normalize(organ))*.67+.61)*exp(-dot(organ,organ)/99000.);
  haze+=vec3(.087,.027,.008)*amber*arm*(.35+.65*breath);
  haze+=vec3(.046,.025,.018)*hand*sat(.47-n.y);
  vec3 light=body+transmitted+haze+internalGlow;
  vec3 g=coord/(20.+2.*arm-6.33*hand);
  g.y+=.24*cos(.082*coord.x-.03*coord.z);
  g.y*=.83;
  g+=.163*sin(.046*coord.yzx+.025*coord.zxy)+.087*cos(.105*coord.zxy);
  g+=.054*sin(.17*coord.zxy-.134*coord.yzx);
  vec2 cells=threads(g);
  float pixel=max(.001,fwidth(cells.x)*.72);
  float lace=bellCurve(cells.x,.014+pixel)*.014/(.014+pixel);
  float node=bellCurve(cells.y,.04+pixel)*.04/(.04+pixel);
  float sparsity=smoothstep(-.4,.87,sin(.038*coord.y+.054*coord.z)*cos(.062*coord.x)+.4*iris);
  float shine=(lace*.094+node*node*1.73)*(.122+.878*sparsity);
  float strand=(.76+.48*iris+pressure*.35)*(1.-face*.84)*(.91-.21*hand);
  light+=vec3(1.,.262,.048)*strand*(shine*(.28+iris*.83)+lace*.007);
  light+=sun*node*node*shine*.72;
  // Softer caustic lines carried by the far wall.
  vec3 shifted=g+normalize(N)*.21+vec3(.38,.513,.07);
  float arcs=threads(shifted).x;
  float ray=bellCurve(arcs,.022+pixel)*(.022/(.022+pixel));
  light+=vec3(1.,.39,.096)*strand*.054*ray*(.29+.71*iris)*opacity;
  light+=vec3(.285,.176,.112)*contour*(.18+iris+.45*back);
  light+=vec3(.98,.12,.022)*(.064+.042*pressure)*lip;
  vec3 color=spec+light*(1.-f.r*.75);
  // Keep the near glass surface continuous across the lung silhouette.
  // The exit buffer gives the path length through the arm. The negative
  // plate depth is the entry surface of the lung in millimetres.
  float sleeve=sat(1.54*(parts.x+parts.y))*(1.-hand);
  float edge=smoothstep(.02,.85,nv);
  float through=sleeve*overLung;
  vec3 film=vec3(.017,.009,.006)*(.22+.8*edge);
  vec3 line=vec3(1.,.48,.32)*(.125*rim+.133*contour);
  vec3 faceLight=spec+(light-transmitted)*(1.-f.r*.75);
  vec3 coat=sleeve*(film+line*(1.-.75*reveal));
  color+=coat;
  if(overLung>.001){
     float gap=max(0.,-incident.a-1./gl_FragCoord.w-41.);
     float gauze=mix(.49,.89,exp(-.0048*gap));
     float path=min(thickness,154.)*sleeve;
     vec3 attenuation=vec3(.90,.91,.92)*gauze*exp(-.0058*path);
     attenuation*=mix(.12,1.,edge)*(1.-.46*f)*mix(1.,.72,sleeve);
     vec3 transmission=mix(attenuation,vec3(.81,.84,.90),reveal*.88);
     // Scatter a little light under the forward arm without disturbing
     // the contour, reflected light or motion of the arm itself.
     vec3 source=direct;
     if(sleeve>.05){
        vec2 width=vec2(size.y/size.x,1.)*projectionMatrix[1][1]*gl_FragCoord.w;
        vec2 dx=width*vec2(.413,.218),dy=width*vec2(-.218,.413);
        vec3 glow=.25*(texture2D(plate,uv+dx).rgb+texture2D(plate,uv-dx).rgb
                         +texture2D(plate,uv+dy).rgb+texture2D(plate,uv-dy).rgb);
        source=mix(source,glow,sleeve*.34*(1.-.85*reveal)*smoothstep(0.,59.,path));
     }
     vec3 surface=faceLight*mix(1.,.28,reveal);
     float chestWindow=(.24+.59*reveal)*chest*overLung;
     color=mix(color,coat+surface+source*transmission,sat(through+chestWindow));
  }
  color+=vec3(.012,.69,.76)*hover*exp(-dot(P-target,P-target)/19000.)*(rim*.55+.033);
  if(retraction>.001){
     float interior=1.-smoothstep(.11,.37,nv);
     float inLip=1.-smoothstep(23.,43.,length(bone.yz-vec2(739.4,152.)));
     float edge=interior*(1.-inLip);
     vec3 centre=texture2D(plate,uv).rgb+(spec*.036+body*.17)*(1.-inLip);
     color=mix(color,centre,retraction*(1.-edge*.83));
  }
  float behindDepth=abs(incident.a)>16.?abs(incident.a):0.;
  float focusOnSurface=max(max(retraction,reveal*overLung),step(16.,incident.a)*readout);
  gl_FragColor=vec4(color,focusOnSurface>.42?behindDepth:1./gl_FragCoord.w);
}`
export function glass(lens:Lens){
 return new ShaderMaterial({vertexShader,fragmentShader:body,side:FrontSide,
   uniforms:{house:{value:null},centre:{value:new Vector3()},
    reverse:{value:lens.exit.texture},plate:{value:lens.base.texture},depths:{value:lens.base.depthTexture},size:{value:lens.size},
    section:{value:0},nasal:{value:0},larynx:{value:0},folds:{value:V()},pressure:{value:0},breath:{value:.66},clarity:{value:.8},grip:{value:0},nearClip:{value:5},farClip:{value:16000},
    reveal:{value:0},hover:{value:0},target:{value:V()},baseTint:{value:V(.008,.005,.004)}
   }})
}

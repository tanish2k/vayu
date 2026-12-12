import {Mesh,Group,Vector3,ShaderMaterial,AdditiveBlending,Scene,Texture,FrontSide,BufferAttribute,DynamicDrawUsage,CustomBlending,OneFactor,ZeroFactor,ConstantAlphaFactor} from 'three'
import {enclose} from './moving'
import stress from './stress.glsl'
import lighting from './reflections.glsl'
import {V,Y,mix} from './space'
import {Forms,curve,contents} from './forms'
import {Diaphragm} from './diaphragm'
import {AirField,flowShader} from './airfield'
import type {State} from './state'
import {thoracicMotion,excursion,type PulmonaryShape,type Motion} from '../../engine/pulmonary'

type P=Vector3
export const fork=V(0,552,29)
import lobes from '../art/lobes.gz'
import {bytesOf} from '../../engine/bytes'

// The two envelopes and the signed distances to the interlobar
// fissures come from vayu/tools/pleura.py. Adapted from Wasserthal,
// TotalSegmentator v3.0.0, doi:10.5281/zenodo.22688904 (CC BY 4.0).
function membrane(side:number,o:Forms,data:ArrayBuffer,offset:number){
   const [n,m]=new Uint32Array(data,offset,2)
   const vertices=new Int16Array(data,offset+8,n*5)
   const faces=new Uint16Array(data,offset+8+vertices.byteLength,m*3)
   const start=o.count
   for(let i=0;i<vertices.length;i+=5){
      const p=V(vertices[i]/32,vertices[i+1]/32,vertices[i+2]/32)
      o.vertex(p,Y,side,vertices[i+3]/32,vertices[i+4]/32,1)
   }
   for(const face of faces)o.I.push(start+face)
   return offset+8+vertices.byteLength+faces.byteLength
}
import {bronchialStation} from '../../engine/airway'
import {conductingTree} from '../../engine/biology'
export type Reach={line:P[],level:number,parent?:Reach,side:number,lobe:number,index:number}
function trace(paths:Reach[]){
 const goal=V(-88,428,51)
 const tip=paths.filter(p=>p.level===9).sort((a,b)=>a.line.at(-1)!.distanceTo(goal)-b.line.at(-1)!.distanceTo(goal))[0]
 const list:Reach[]=[]
 for(let p:Reach|undefined=tip;p;p=p.parent)list[p.level]=p
 return list
}

// Hilar take-offs and the spatial divisions of each lobe are fitted in
// pleura.py. Authoring the centre lines offline also keeps the preloader
// from having to fit thousands of volume partitions on the main thread.
function bronchus(o:Forms,side:number,paths:Reach[],data:ArrayBuffer,offset:number){
 const a=new Int16Array(data,offset,2047*8)
 const links:Reach[]=[]
 for(let i=1;i<=2047;i++){
   const k=(i-1)*8
   const lobe=a[k],level=a[k+1]
   const parent=links[i>>1]
   const from=parent?.line.at(-1)??fork
   const via=V(a[k+2]/32,a[k+3]/32,a[k+4]/32)
   const end=V(a[k+5]/32,a[k+6]/32,a[k+7]/32)
   const line=curve([from,via,end],level<4?16:level<6?9:level<10?5:3)
   const p={line,level,parent,side,lobe,index:i}
   paths.push(p)
   links[i]=p
   // Two finer divisions depict one terminal region. Both inherit
   // its single distal sensor. They do not add acoustic branches.
   const [distal,proximal,,radius]=conductingTree[Math.min(level,9)]
   const n=level<4?22:level<7?10:level<10?7:5,first=o.count
   const rad=line.map((_,j)=>radius*(level>9?level===10?.75:.557:1)*mix(1.065,level===11?.097:.904,j/(line.length-1)))
   o.tube(line,rad,distal,n)
   for(let j=first;j<o.count;j++){
      const u=Math.floor((j-first)/n)/(line.length-1)
      o.C[4*j]=mix(proximal,distal,u)
      o.C[4*j+1]=level+u*.99
      o.C[4*j+3]=lobe<0?0:lobe+(side<0?1:4)
   }
 }
 return offset+a.byteLength
}
const vert=flowShader+`
attribute vec4 coat,slopes;
uniform vec3 cage;
uniform float shell;
varying vec3 P,N,local;
varying vec4 info,values;
void main(){
  local=position;
  info=coat;
  values=interpolateFlow(max(0.,coat.x));
  vec3 pos=local;
  if(shell<.5){
     pos.x*=cage.x;
     pos.z=29.+(pos.z-29.)*cage.z;
     pos.y-=slopes.w*cage.y;
  }
  P=(modelMatrix*vec4(pos,1.)).xyz;
  // Analytic inverse transpose of the local deformation.
  vec3 n=normal;
  n.y/=max(.001,1.-slopes.y*cage.y);
  n.xz=(n.xz+n.y*slopes.xz*cage.y)/cage.xz;
  N=normalize((vec4(normalMatrix*n,0.)*viewMatrix).xyz);
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`
const layer=`
uniform sampler2D entrance;
uniform float lobar[6];
float selected(float code){
    return lobar[int(clamp(floor(code+.5),0.,5.))];
}
float depthHere(){
   float d=texelFetch(entrance,ivec2(gl_FragCoord.xy),0).r;
   return d>0.?max(0.,1./gl_FragCoord.w-d):0.;
}`
const branch=flowShader+layer+`
uniform float intensity;
varying vec3 P,N,local;
varying vec4 info,values;
void main(){
   float facing=sat(dot(normalize(N),normalize(cameraPosition-P)));
   float d=info.x;
   float g=info.y;
   float limb=smoothstep(1.41,3.8,g);
   float tip=smoothstep(5.5,11.45,g);
   float center=pow(facing,8.35);
   float rim=pow(1.-facing,3.);
   float stream=sat(abs(values.y)*2.41);
   float pressure=sat(abs(values.x)*.00024);
   float wave=mix(sat(values.w*2.26),stream,slow);
   float pulse=.5+.5*cos(info.z*.29+drift*14.2+g*1.7);
   // Attenuation follows the moving entry surface from this camera.
   float mm=depthHere();
   float depth=exp(-.0109*mm);
   float basal=1.-smoothstep(396.,484.,local.y);
   float average=mix(.28+.72*depth,.092+1.12*depth,limb)+.338*basal;
   float deep=(.024+1.27*exp(-mm*.016))*(1.-.56*tip)+.07*basal;
   float shade=mix(average,deep,.37*(.25+.75*limb));
   shade*=1.+.37*(.21-.45*tip);
   vec3 gold=mix(vec3(1.,.15,.007),vec3(1.,.50,.095),center*(1.-tip*.63));
   gold.gb*=vec2(.59,.37)+depth*vec2(.60,.85);
   vec3 teal=mix(vec3(.005,.29,.34),vec3(.12,.75,.75),stream*.54);
   float carina=1.-smoothstep(1.3,2.37,g);
   vec3 tone=mix(gold,teal,carina*carina*(3.-2.*carina));
   float energy=.76+.61*lung+.38*pressure+wave*(.273+.86*pow(sat(pulse),6.));
   float strength=mix(1.46,2.57,limb)*(1.-.74*tip);
   float cartilage=.5+.5*cos(info.z*1.16);
   float lit=.027+.019*limb+.023*depth+.137*rim;
   lit+=.123*cartilage*(1.-smoothstep(1.,4.,g))*(1.-center);
   float core=center*(1.13+.96*limb);
   // Cool tints identify reversed volume velocity in phase view.
   float back=slow*sat(-values.y*3.21);
   tone=mix(tone,vec3(.057,.279,.463),back*.84);
   vec3 col=tone*(lit+.08*facing*facing+core)*strength*energy*shade;
   col+=vec3(.028,.21,.25)*carina*(.33+.67*wave)*center;
   float activeLobe=selected(info.w);
   col*=1.+activeLobe*.17;
   col+=vec3(.032,.39,.31)*activeLobe*center*shade;
   gl_FragColor=vec4(col*intensity,1.);
}`
const outer=lighting+stress+layer+`
uniform float intensity,lung,drive,breath;
varying vec3 P,N,local;
varying vec4 info,values;
void main(){
   // On a concave fold the inner layer may project over the nearer
   // outline. Only the first interface carries the reflected key.
   float path=depthHere();
   float direct=exp(-.12*max(path-1.3,0.));
   if(path>31.)discard;
   vec3 n=normalize(N),v=normalize(cameraPosition-P);
   float nv=sat(abs(dot(n,v)));
   float rim=pow(1.-nv,2.56);
   float hot=pow(1.-nv,9.);
   float mottled=.5+.22*sin(dot(local,vec3(.13,.074,.107)))+.17*sin(local.y*.16+local.z*.044)
      +.11*sin(.083*local.z-.11*local.x+.2*local.y);
   float major=info.y;
   float minor=info.x<0.?info.z:99.;
   float minorWeight=1.-smoothstep(-4.,0.,major);
   float fissure=min(abs(major),abs(minor)+28.*(1.-minorWeight));
   float w=.4+min(2.7,.52*fwidth(fissure));
   float line=bellCurve(fissure,w)*.43/w;
   float bevel=bellCurve(fissure-2.34,2.);
   vec3 cell=local*.073;
   cell+=.29*sin(1.63*cell.yzx)+.151*cos(3.63*cell.zxy)+.024*sin(10.*cell);
   vec2 gap=threads(cell);
   float px=.7*max(.005,fwidth(gap.x));
   float trace=bellCurve(gap.x,.016+px)*(.016/(.016+px));
   float star=bellCurve(gap.y,.039+px)*(.039/(.039+px));
   float live=lung*.61+drive*.22+breath*.16;
   float corona=smoothstep(-.5,.9,dot(n,normalize(vec3(.41,.74,.36))));
   float gauze=.68+.32*corona;
   float vein=trace*(.18+.56*mottled)+star*star*(.68+1.13*live);
   float tissue=(.021+.044*mottled+.027*bevel)*(1.+.72*live);
   vec3 amber=vec3(1.,.202,.023);
   const float mixAmount=.29;
   vec3 key=normalize(vec3(-.53,.75,.51));
   float cover=sat(dot(n,key)*.57+.47);
   float fill=sat(dot(n,normalize(vec3(.84,.73,.11))));
   float pooled=(.101+.12*mottled+.013*bevel)*(.85+.67*live);
   vec3 silk=vec3(1.,.275,.064)*pooled*(.255+.99*cover+.54*fill)
        +vec3(.059,.014,.012)+vec3(.37,.125,.053)*rim
        +vec3(.22,.068,.01)*vein*(.27+.41*live);
   vec3 light=mix(amber*(tissue+.244*rim+vein*(.7+.59*live))*gauze,silk,mixAmount);
   vec3 bounce=studio(P,reflect(-v,n),.087+.066*fwidth(nv));
   light+=bounce*vec3(.012,.007,.004)*(.6+4.9*rim)*(1.+.85*mixAmount);
   light+=vec3(1.,.33,.053)*hot*(1.22+1.86*mottled)*(1.-.62*mixAmount);
   light+=vec3(1.,.184,.012)*pow(1.-nv,1.46)*.218;
   light*=1.-.83*line;
   light+=vec3(1.,.251,.053)*bevel*(.043+.157*rim);
   light+=vec3(.82,.28,.105)*bellCurve(fissure-1.2,w)*.128/w*(1.-.6*mixAmount);
   float lobe=info.x>0.?(major>0.?5.:4.):major>0.?3.:minor>0.?2.:1.;
   float highlight=selected(lobe);
   light*=1.-.48*highlight;
   light+=vec3(.002,.158,.166)*highlight*(.24+trace*.6+rim*1.53+bevel*2.8);
   light*=direct*(1.+.64*(1.-smoothstep(408.,473.,local.y)));
   // Preserve the entry depth of the pleura in the spare channel.
   // The later glass pass can reveal the lung behind either arm.
   gl_FragColor=vec4(light*intensity,-1./gl_FragCoord.w);
}`
// Store the gradient of the diaphragm displacement with the geometry.
// The conducting tree is deformed on the GPU. The smaller shell is
// also used for picking, so its position is updated in world.pose.
function slopes(o:Mesh){
 const a=o.geometry.attributes.position
 const s=new BufferAttribute(new Float32Array(4*a.count),4)
 for(let i=0;i<a.count;i++){
    const x=a.getX(i),y=a.getY(i),z=a.getZ(i),eps=.05
    const dx=(excursion(x+eps,y,z)-excursion(x-eps,y,z))/(2*eps)
    const dy=(excursion(x,y+eps,z)-excursion(x,y-eps,z))/(2*eps)
    const dz=(excursion(x,y,z+eps)-excursion(x,y,z-eps))/(2*eps)
    s.setXYZW(i,dx,dy,dz,excursion(x,y,z))
 }
 o.geometry.setAttribute('slopes',s)
}
export function expand(p:Vector3,dx:number,v:Motion){
 p.x*=v.x
 p.y-=v.delta*dx
 p.z=fork.z+(p.z-fork.z)*v.z
 return p
}
export class Lungs{
 root=new Group()
 front=new Scene()
 entrance:{value:Texture|null}={value:null}
 paths:Reach[]=[]
 selected:Reach[]
 branches:Mesh
 shell:Mesh
 cage=V(1,0,1)
 intensity={value:1}
 lobar=new Float32Array(6)
 diaphragm:Diaphragm
 profile:PulmonaryShape
 motion!:Motion
 rest:BufferAttribute
 static async open(air:AirField){
   const pipe=new Blob([bytesOf(lobes)]).stream().pipeThrough(new DecompressionStream('gzip'))
   return new Lungs(air,await new Response(pipe).arrayBuffer())
 }
 private constructor(air:AirField,data:ArrayBuffer){
   const o=new Forms(),t=new Forms()
   let k=0
   for(const s of [-1,1]){
      k=membrane(s,o,data,k)
      k=bronchus(t,s,this.paths,data,k)
   }
   this.selected=trace(this.paths)
   const material=(fragmentShader:string,shell=0)=>new ShaderMaterial({vertexShader:vert,fragmentShader,
     uniforms:{...air.uniforms,lobar:{value:this.lobar},entrance:this.entrance,intensity:this.intensity,cage:{value:this.cage},shell:{value:shell}},transparent:true,depthWrite:false,side:FrontSide,blending:AdditiveBlending})
   this.branches=t.mesh(material(branch),'lungs',this.root)
   const pleura=material(outer,1)
   pleura.blending=CustomBlending
   pleura.blendSrc=OneFactor;pleura.blendDst=ConstantAlphaFactor;pleura.blendAlpha=.185
   pleura.blendSrcAlpha=OneFactor;pleura.blendDstAlpha=ZeroFactor
   this.shell=o.mesh(pleura,'lungs',this.root)
   this.branches.renderOrder=4;this.shell.renderOrder=3
   slopes(this.shell);slopes(this.branches)
   this.branches.frustumCulled=false
   const g=this.shell.geometry
   const a=g.attributes.position as BufferAttribute,u=g.attributes.slopes
   g.computeVertexNormals()
   this.rest=a.clone()
   a.setUsage(DynamicDrawUsage)
   const reference=contents(g)*.000001
   for(let i=0;i<a.count;i++)a.setY(i,a.getY(i)-u.getW(i))
   const slope=contents(g)*.000001-reference
   a.copyArray(this.rest.array)
   this.profile={reference,slope}
   this.diaphragm=new Diaphragm(g,this.root)
   // Capture a linear eye distance for each pixel of the deformed
   // pleura. This buffer is reused by the rear glass a pass later.
   const nearest=new Mesh(g,new ShaderMaterial({
      vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'void main(){gl_FragColor=vec4(1./gl_FragCoord.w,0.,0.,1.);}'
   }))
   this.front.add(nearest)
 }
 point(mm:number){
   // Each individual path terminates at the carina. Return the
   // current position on a representative right basal branch.
   const {generation,t}=bronchialStation(mm)
   const p=this.selected[generation].line
   const z=(1-t)*(p.length-1)
   const i=Math.min(p.length-2,Math.floor(z))
   const q=p[i].clone().lerp(p[i+1],z-i)
   return expand(q,excursion(q.x,q.y,q.z),this.motion)
 }
 update(s:State,dt=.016,focus=0){
   this.front.position.copy(this.root.position)
   this.front.quaternion.copy(this.root.quaternion)
   const g=this.shell.geometry
   const {position:a,slopes:u}=g.attributes
   const p=V(),rest=this.rest
   const v=this.motion=thoracicMotion(s,this.profile)
   this.cage.set(v.x,v.delta,v.z)
   this.diaphragm.update(s,v,dt,focus)
   for(let i=0;i<a.count;i++){
      p.fromBufferAttribute(rest,i)
      expand(p,u.getW(i),v)
      a.setXYZ(i,p.x,p.y,p.z)
   }
   a.needsUpdate=true
   enclose(g)
 }
}

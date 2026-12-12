import {Mesh,Group,Vector3,ShaderMaterial,AdditiveBlending,DoubleSide,FrontSide,BufferGeometry,BufferAttribute,DynamicDrawUsage,CustomBlending,OneFactor,ZeroFactor,ConstantAlphaFactor} from 'three'
import {enclose} from './moving'
import stress from './stress.glsl'
import {V,X,Y,Z,diff,mix,range,clamp,plane} from './space'
import {Forms,full,curve,contents} from './forms'
import {Diaphragm} from './diaphragm'
import {AirField,flowShader} from './airfield'
import type {State} from './state'
import {thoracicMotion,excursion,type PulmonaryShape,type Motion} from '../../engine/pulmonary'

type P=Vector3
function seeded(seed:number){
  let i=seed
  return ()=>{i=(Math.imul(i,1664525)+1013904223)>>>0;return i/4294967296}
}
const sq=(x:number)=>x*x
// The left lung has a larger recess on the cardiac side. The diaphragm
// domes medially. The upper peaks sit just behind the clavicles.
export const fork=V(0,552,29)
function shell(side:number,a:number,t:number,f=1){
  const c=Math.cos(a),s=Math.sin(a)
  const sharp=(x:number)=>Math.sign(x)*Math.abs(x)**.934
  const r=t===0||t===1?0:Math.pow(Math.sin(Math.PI*t),.374)*(1.143-.408*t)
  const u=sharp(c),v=sharp(s)
  const notch=(side>0?32:9)*Math.exp(-sq((t-.4)/.233))*sq((1-c)*.5)*range(s,-.7,.6)
  const x=64-13*t+6.6*Math.sin(2.73*t)+f*(u*56.8*r+notch)
  const z=25-26*t+12*Math.sin(t*Math.PI)+f*(v*92.6*r+1.5*r*u)
  const base=412+(side<0?5:-5)
  const apex=619+(side>0?2:-1)
  const y=mix(base,apex,t)-f*sq(1-t)*(34*c*r+53*r*r-21*s*r)
  return V(x*side,y,z)
}
function membrane(side:number,forms:Forms){
 const n=92,m=72,start=forms.count
 const face=(a:number,b:number,c:number)=>forms.I.push(a,side>0?b:c,side>0?c:b)
 // Single pole at each end. The surfaces are closed and consistently
 // wound. Use a cosine grid to resolve the reflected pleural folds.
 forms.vertex(shell(side,0,0),Y.clone().negate(),side,0,0)
 for(let j=1;j<m;j++){
   const t=.5-.5*Math.cos(Math.PI*j/m)
   for(let i=0;i<n;i++){
     const a=i*full/n
     const h=diff(shell(side,a+.001,t),shell(side,a-.001,t))
     const k=diff(shell(side,a,clamp(t+.0001)),shell(side,a,clamp(t-.0001)))
     const normal=plane(k,h).multiplyScalar(side)
     forms.vertex(shell(side,a,t),normal,side,a,t,1)
   }
   const row=forms.count-n
   if(j===1)for(let i=0;i<n;i++)face(start,row+i,row+(i+1)%n)
   else if(side===1)forms.strip(row,row-n,n)
   else forms.strip(row-n,row,n)
 }
 const last=forms.count
 forms.vertex(shell(side,0,1),Y,side,0,1)
 for(let i=0;i<n;i++)face(last,last-n+(i+1)%n,last-n+i)
}
import {bronchialStation} from '../../engine/airway'
import {conductingTree} from '../../engine/biology'
type Reach={line:P[],level:number,parent?:Reach,side:number}
function trace(paths:Reach[]){
 const goal=V(-88,428,51)
 const tip=paths.filter(p=>p.level===9).sort((a,b)=>a.line.at(-1)!.distanceTo(goal)-b.line.at(-1)!.distanceTo(goal))[0]
 const list:Reach[]=[]
 for(let p:Reach|undefined=tip;p;p=p.parent)list[p.level]=p
 return list
}

function bronchus(o:Forms,side:number,paths:Reach[]){
 const rnd=seeded(side<0?7065:132071)
 const points:P[]=[]
 while(points.length<3150){
    const a=full*rnd(),v=rnd(),f=Math.sqrt(.057+.886*rnd())
    if(rnd()>Math.pow(Math.sin(v*Math.PI),.64))continue
    const p=shell(side,a,v,f)
    if(p.y<342&&Math.abs(p.x)<91)continue
    points.push(p)
 }
 // Grow into successively smaller regions. The parent points toward
 // their centroid. Child regions divide along a major axis normal to it.
 function centroid(cloud:P[]){
   const c=V()
   for(const p of cloud)c.add(p)
   return c.multiplyScalar(1/cloud.length)
 }
 function extend(from:P,via:P,cloud:P[],level:number,prev:P,parent?:Reach){
   const delta=diff(via,from),len=delta.length(),dir=delta.normalize()
   const a=plane(dir,Math.abs(dir.y)>.85?X:Y)
   const mid=from.clone().lerp(via,.45).addScaledVector(a,(rnd()-.5)*len*.284).addScaledVector(prev,len*(level===1?.138:.201))
   const p=curve([from,mid,via],level<5?12:6)
   const current={line:p,level,side,parent}
   paths.push(current)
   const [distal,proximal,,radius]=conductingTree[level]
   const n=level<4?18:level<7?10:6
   // Analogue of the symmetric tree. Pressure is the same across
   // a generation. Each daughter takes half the parent's current.
   // Segment lengths here are spatial, not the acoustic path lengths.
   const first=o.count
   const rad=p.map((_,i)=>radius*mix(1.061,level===9?.28:.902,i/(p.length-1)))
   o.tube(p,rad,distal,n)
   for(let i=first;i<o.count;i++){
      const z=Math.floor((i-first)/n)/(p.length-1)
      const station=mix(proximal,distal,z)
      o.C[4*i]=station
      o.C[4*i+1]=level+z*.99
   }
   if(level===9)return
   const c=centroid(cloud)
   // Use the plane of the largest transverse spread, with small changes
   // of azimuth between generations.
   let v=V(rnd()-.5,rnd()-.5,rnd()-.5).normalize()
   for(let k=0;k<4;k++){
      const sum=V()
      for(const p of cloud){const u=diff(p,c);sum.addScaledVector(u,u.dot(v))}
      v=sum.addScaledVector(dir,-sum.dot(dir)*.84).normalize()
   }
   if(level===1)v.set(.13*side,1,-.24).normalize()
   if(v.lengthSq()<.5)v.copy(a)
   // Keep enough distribution points for exactly 2^level branches
   // without losing the asymmetry between left and right lobes.
   cloud.sort((a,b)=>a.dot(v)-b.dot(v))
   const keep=2**(8-level)
   const share=level===1?(side<0?.619:.607):.454+.092*rnd()
   const cut=clamp(Math.round(cloud.length*share),keep,cloud.length-keep)
   const groups=[cloud.slice(0,cut),cloud.slice(cut)]
   for(const [index,g] of groups.entries()){
      const goal=centroid(g)
      const toward=diff(goal,via)
      if(level===1){
          toward.y=index===0?-53:26
          toward.z+=4
      }
      const step=level===8?.936:level===2?.5:.416+.19*rnd()
      const reach=toward.length()
      if(reach<.0001)throw Error('Empty bronchial segment')
      const align=toward.dot(dir)/reach
      if(align<.03&&level>2)toward.addScaledVector(dir,(.03-align)*reach*.62)
      const end=via.clone().addScaledVector(toward,step)
      extend(via,end,g,level+1,dir,current)
   }
 }
 extend(fork,V(34*side,side>0?520:514,35),points,1,V(0,-1,0))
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
  values=interpolateFlow(coat.x);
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
const branch=flowShader+`
uniform float intensity;
varying vec3 P,N,local;
varying vec4 info,values;
void main(){
   float facing=sat(dot(normalize(N),normalize(cameraPosition-P)));
   float d=info.x;
   float g=info.y;
   float limb=smoothstep(1.41,3.8,g);
   float tip=smoothstep(5.1,9.6,g);
   float center=pow(facing,7.7);
   float rim=pow(1.-facing,3.);
   float stream=sat(abs(values.y)*2.41);
   float pressure=sat(abs(values.x)*.000257);
   float wave=mix(sat(values.w*2.26),stream,slow);
   float pulse=.5+.5*cos(info.z*.33+drift*13.6+g*1.7);
   float depth=smoothstep(-43.,82.,local.z);
   float shade=mix(.236,1.,depth);
   vec3 gold=mix(vec3(1.,.148,.008),vec3(1.,.36,.036),center*(1.-tip*.62));
   vec3 teal=mix(vec3(.004,.34,.37),vec3(.13,.71,.72),stream*.58);
   float carina=1.-smoothstep(1.03,2.34,g);
   vec3 tone=mix(gold,teal,carina);
   float energy=.87+.61*lung+.59*pressure+wave*(.38+1.26*pow(sat(pulse),6.));
   float strength=mix(.97,2.45,limb)*(1.-.49*tip);
   float lit=.057+.036*limb+.031*depth+.092*rim;
   float core=center*(1.06+.87*limb);
   // In phase view, cool tints identify negative volume velocities.
   float back=slow*sat(-values.y*3.21);
   tone=mix(tone,vec3(.057,.279,.463),back*.84);
   vec3 col=tone*(lit+.113*facing*facing+core)*strength*energy*shade;
   col+=vec3(.039,.133,.154)*carina*(.27+.43*wave)*center;
   gl_FragColor=vec4(col*intensity,1.);
}`
const outer=flowShader+stress+`
uniform float intensity;
varying vec3 P,N,local;
varying vec4 info,values;
void main(){
   vec3 n=normalize(N);
   float nv=sat(abs(dot(n,normalize(cameraPosition-P))));
   float rim=pow(1.-nv,3.);
   float hot=pow(1.-nv,8.);
   float mottled=.5+.25*sin(dot(local,vec3(.13,.074,.107)))+.25*sin(local.y*.16+local.z*.044);
   float v=info.z;
   float side=info.x;
   float a=abs(local.x);
   float diagonal=local.y-477.+.57*local.z+.29*(a-48.)+.74*sin(a*.1);
   float horizontal=local.y-501.+.047*local.z+.047*a;
   float oblique=exp(-abs(diagonal)*.72);
   float minor=exp(-abs(horizontal)*.81)*step(side,0.)*smoothstep(-34.,47.,local.z);
   float seam=max(oblique,minor);
   vec3 cell=local*.057;
   cell+=.28*sin(1.83*cell.yzx)+.11*cos(5.37*cell.zxy)+.05*sin(10.*cell);
   vec2 gap=threads(cell);
   float pix=.68*max(.005,fwidth(gap.x));
   float trace=(.013/(.013+pix))/(1.+pow(abs(gap.x)/(.013+pix),2.));
   float star=(.037/(.037+pix))/(1.+pow(abs(gap.y)/(.037+pix),2.));
   float live=lung*.61+drive*.22+breath*.16;
   vec3 amber=vec3(1.,.257,.044);
   float edgeVessel=trace*(.094+.274*mottled)+star*star*(.46+.68*live);
   float bloom=(.027+.041*mottled)*(1.+live);
   float warmth=.82+.18*smoothstep(-40.,55.,local.z);
   vec3 light=amber*(bloom+.18*rim+.106*seam+edgeVessel*(.82+.56*live))*warmth;
   light+=vec3(1.,.438,.091)*hot*.93;
   light+=vec3(1.,.21,.009)*pow(1.-nv,1.51)*.33;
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
 paths:Reach[]=[]
 selected:Reach[]
 branches:Mesh
 shell:Mesh
 cage=V(1,0,1)
 intensity={value:1}
 diaphragm:Diaphragm
 profile:PulmonaryShape
 motion!:Motion
 rest:BufferAttribute
 constructor(air:AirField){
   const o=new Forms(),t=new Forms()
   for(const s of [-1,1]){
      membrane(s,o);bronchus(t,s,this.paths)
   }
   this.selected=trace(this.paths)
   const material=(fragmentShader:string,shell=0)=>new ShaderMaterial({vertexShader:vert,fragmentShader,
     uniforms:{...air.uniforms,intensity:this.intensity,cage:{value:this.cage},shell:{value:shell}},transparent:true,depthWrite:false,side:FrontSide,blending:AdditiveBlending})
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
   this.rest=a.clone()
   a.setUsage(DynamicDrawUsage)
   const reference=contents(g)*.000001
   for(let i=0;i<a.count;i++)a.setY(i,a.getY(i)-u.getW(i))
   const slope=contents(g)*.000001-reference
   a.copyArray(this.rest.array)
   this.profile={reference,slope}
   this.diaphragm=new Diaphragm(g,this.root)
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

import {Mesh,Group,Vector3,ShaderMaterial,AdditiveBlending,DoubleSide,FrontSide,BufferGeometry,BufferAttribute,DynamicDrawUsage,CustomBlending,OneFactor,ZeroFactor} from 'three'
import {V,X,Y,Z,diff,mix,range,clamp,plane} from './space'
import {Forms,full,curve,contents} from './forms'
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
import {conductingTree} from '../../engine/biology'
const section=conductingTree.map(([a,b])=>(a+b)/2)
const radius=conductingTree.map(g=>g[3])

function bronchus(o:Forms,side:number){
 const rnd=seeded(side<0?7065:132071)
 const points:P[]=[]
 while(points.length<3150){
    const a=full*rnd(),v=rnd(),f=Math.sqrt(.05+.93*rnd())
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
 function extend(from:P,via:P,cloud:P[],level:number,prev:P){
   const delta=diff(via,from),len=delta.length(),dir=delta.normalize()
   const a=plane(dir,Math.abs(dir.y)>.85?X:Y)
   const mid=from.clone().lerp(via,.45).addScaledVector(a,(rnd()-.5)*len*.284).addScaledVector(prev,len*(level===1?.138:.201))
   const p=curve([from,mid,via],level<5?10:5)
   const ratio=(.88+.22*rnd())*(level<3?1:.91)
   const radii=p.map((_,i)=>{
       const u=i/(p.length-1)
       return radius[level]*mix(1.12,level===9?.115:.68,u)*ratio*(level<=2?.72:1.)
   })
   o.tube(p,radii,section[level],level<4?14:level<7?8:5)
   if(level===9||cloud.length<5)return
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
   const cut=(rnd()-.5)*Math.min(14,len*.37)
   const groups:P[][]=[[],[]]
   for(const p of cloud)groups[p.dot(v)>c.dot(v)+cut?1:0].push(p)
   for(const [index,g] of groups.entries()){
      if(g.length<2)continue
      const goal=centroid(g)
      const toward=diff(goal,via)
      if(level===1){
          toward.y=index===0?-53:26
          toward.z+=4
      }
      const step=level===8?.936:level===2?.5:.416+.19*rnd()
      const reach=toward.length()
      if(reach<1.)continue
      const align=toward.dot(dir)/reach
      if(align<.03&&level>2)toward.addScaledVector(dir,(.03-align)*reach*.62)
      const end=via.clone().addScaledVector(toward,step)
      extend(via,end,g,level+1,dir)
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
varying vec3 P,N,local;
varying vec4 info,values;
void main(){
   float facing=sat(dot(normalize(N),normalize(cameraPosition-P)));
   float d=info.x;
   float level=smoothstep(.0,13.,d);
   float power=(.031+pow(facing,5.6))*(.347+.86*level+.94*smoothstep(4.,8.,d))*(1.-.5*smoothstep(8.,12.,d));
   float v=info.z;
   float flux=sat(abs(values.y)*4.);
   float pressure=sat(abs(values.x)*.00041);
   float pulse=.5+.5*cos(v*.32+drift*15.+d);
   float passage=.5+.5*cos(d*1.75+drift*6.);
   float angle=sat(.63+local.z*.008);
   vec3 gold=mix(vec3(1.,.131,.005),vec3(1.,.502,.072),facing*facing*sqrt(level));
   vec3 tone=mix(gold,vec3(.002,.529,.628),smoothstep(9.,13.,d)*.989);
   float energy=2.76+2.61*lung+1.12*pressure+flux*(.84+2.64*pow(sat(pulse),6.));
   float leaf=smoothstep(0.,7.,d);
   vec3 col=tone*energy*(power+.036)*(1.34-.89*smoothstep(8.,12.,d))*(.22+.78*angle)*(1.-.65*slow*flux*(1.-passage));
   gl_FragColor=vec4(col,1.);
}`
const outer=flowShader+`
varying vec3 P,N,local;
varying vec4 info,values;
void main(){
   vec3 n=normalize(N);
   float nv=abs(dot(n,normalize(cameraPosition-P)));
   float rim=pow(1.-nv,3.);
   float hot=pow(1.-nv,8.);
   float mottled=.5+.25*sin(dot(local,vec3(.13,.074,.107)))+.25*sin(local.y*.16+local.z*.044);
   float u=info.y,v=info.z;
   float scar=abs(v-.42+.16*cos(u)-.21*sin(u));
   float seam=exp(-scar*88.);
   float live=lung*.61+drive*.22+breath*.16;
   vec3 amber=vec3(1.,.257,.044);
   vec3 light=amber*((.036+.094*mottled)*(1.+live)+.45*rim+.073*seam);
   light+=vec3(1.,.41,.13)*hot*.69;
   // Preserve the entry depth of the pleura in the spare channel.
   // The later glass pass can reveal the lung behind either arm.
   gl_FragColor=vec4(light,-1./gl_FragCoord.w);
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
 branches:Mesh
 shell:Mesh
 cage=V(1,0,1)
 profile:PulmonaryShape
 motion!:Motion
 rest:BufferAttribute
 constructor(air:AirField){
   const o=new Forms(),t=new Forms()
   for(const s of [-1,1]){
      membrane(s,o);bronchus(t,s)
   }
   const material=(fragmentShader:string,shell=0)=>new ShaderMaterial({vertexShader:vert,fragmentShader,
     uniforms:{...air.uniforms,cage:{value:this.cage},shell:{value:shell}},transparent:true,depthWrite:false,side:FrontSide,blending:AdditiveBlending})
   this.branches=t.mesh(material(branch),'lungs',this.root)
   const pleura=material(outer,1)
   pleura.blending=CustomBlending
   pleura.blendSrc=OneFactor;pleura.blendDst=OneFactor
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
 }
 update(s:State){
   const g=this.shell.geometry
   const {position:a,slopes:u}=g.attributes
   const p=V(),rest=this.rest
   const v=this.motion=thoracicMotion(s,this.profile)
   this.cage.set(v.x,v.delta,v.z)
   for(let i=0;i<a.count;i++){
      p.fromBufferAttribute(rest,i)
      expand(p,u.getW(i),v)
      a.setXYZ(i,p.x,p.y,p.z)
   }
   a.needsUpdate=true
   g.boundingSphere=null;g.boundingBox=null
 }
}
